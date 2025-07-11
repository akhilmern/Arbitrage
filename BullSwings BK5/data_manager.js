/**
 * 📡 DATA MANAGER - BullSwings Algo Trading Bot
 * 
 * Handles:
 * - WebSocket connections for real-time data
 * - Historical data fetching
 * - Data caching and management
 * - Instrument data synchronization
 */

const WebSocket = require('ws');
const UpstoxClient = require("upstox-js-sdk");
const protobuf = require("protobufjs");
const axios = require("axios");
const fs = require('fs');
const path = require('path');
const CONFIG = require('./config.js');

class DataManager {
  constructor() {
    this.config = CONFIG;
    this.instruments = new Map();
    this.websocket = null;
    this.isConnected = false;
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = this.config.WEBSOCKET.MAX_RECONNECT_ATTEMPTS;
    this.reconnectInterval = this.config.WEBSOCKET.RECONNECT_INTERVAL;
    this.heartbeatInterval = null;
    this.protobufRoot = null;
    
    // Initialize Upstox client
    this.initializeUpstoxClient();
  }

  /**
   * Initialize Upstox API client
   */
  initializeUpstoxClient() {
    const defaultClient = UpstoxClient.ApiClient.instance;
    const OAUTH2 = defaultClient.authentications["OAUTH2"];
    OAUTH2.accessToken = this.config.ACCESS_TOKEN;
    this.apiClient = defaultClient;
  }

  /**
   * Initialize protobuf for V3 WebSocket feed
   */
  async initializeProtobuf() {
    try {
      const protoPath = path.join(__dirname, '..', 'examples', 'websocket', 'market_data', 'v3', 'MarketDataFeedV3.proto');
      this.protobufRoot = await protobuf.load(protoPath);
      console.log('✅ Protobuf initialization complete');
    } catch (error) {
      console.error('❌ Error initializing protobuf:', error.message);
      // Fallback to JSON parsing if protobuf fails
      this.protobufRoot = null;
    }
  }

  /**
   * Decode protobuf message
   */
  decodeProtobuf(buffer) {
    if (!this.protobufRoot) {
      return null;
    }

    try {
      const FeedResponse = this.protobufRoot.lookupType(
        "com.upstox.marketdatafeederv3udapi.rpc.proto.FeedResponse"
      );
      return FeedResponse.decode(buffer);
    } catch (error) {
      console.error('❌ Error decoding protobuf:', error.message);
      return null;
    }
  }

  /**
   * Get market data feed authorization URL
   */
  async getMarketFeedUrl() {
    try {
      const url = "https://api.upstox.com/v3/feed/market-data-feed/authorize";
      const headers = {
        'Accept': 'application/json',
        'Authorization': `Bearer ${this.config.ACCESS_TOKEN}`
      };
      const response = await axios.get(url, { headers });
      return response.data.data.authorizedRedirectUri;
    } catch (error) {
      console.error('❌ Error getting market feed URL:', error.message);
      throw error;
    }
  }

  /**
   * Load FNO instruments from file
   */
  loadFNOInstruments() {
    try {
      // Use the path from config
      const fnoPath = path.isAbsolute(this.config.INSTRUMENTS_FILE)
        ? this.config.INSTRUMENTS_FILE
        : path.resolve(__dirname, this.config.INSTRUMENTS_FILE);
      if (!fs.existsSync(fnoPath)) {
        throw new Error('FNO_Instruments.json not found at ' + fnoPath);
      }

      const fnoData = JSON.parse(fs.readFileSync(fnoPath, 'utf8'));
      const instruments = fnoData.slice(0, this.config.SCANNER.MAX_INSTRUMENTS);
      
      console.log(`📋 Loaded ${instruments.length} FNO instruments for scanning from ${fnoPath}`);
      return instruments;
    } catch (error) {
      console.error('❌ Error loading FNO instruments:', error.message);
      return [];
    }
  }

  /**
   * Initialize instrument data structures
   */
  initializeInstruments() {
    const instruments = this.loadFNOInstruments();
    
    instruments.forEach(instrument => {
      this.instruments.set(instrument.symbol, {
        symbol: instrument.symbol,
        instrumentKey: instrument.nseKey,
        candles: [],
        lastUpdate: null,
        isActive: true,
        metadata: {
          name: instrument.name || instrument.symbol,
          exchange: instrument.exchange || 'NSE',
          instrumentType: instrument.instrumentType || 'EQ'
        }
      });
    });

    console.log(`✅ Initialized ${this.instruments.size} instruments`);
    return instruments;
  }

  /**
   * Fetch historical data for an instrument
   */
  async fetchHistoricalData(symbol, days = 7) {
    const instrument = this.instruments.get(symbol);
    if (!instrument) {
      console.error(`❌ Instrument not found: ${symbol}`);
      return null;
    }

    try {
      const apiInstance = new UpstoxClient.HistoryApi();
      const today = new Date();
      const startDate = new Date(today.getTime() - (days * 24 * 60 * 60 * 1000));

      // Format dates as YYYY-MM-DD
      const toDate = today.toISOString().split('T')[0];
      const fromDate = startDate.toISOString().split('T')[0];

      return new Promise((resolve, reject) => {
        apiInstance.getHistoricalCandleData1(
          instrument.instrumentKey,
          "1minute", // Use 1minute interval which is supported
          toDate,
          fromDate,
          this.config.API_VERSION,
          (error, data, response) => {
            if (error) {
              console.error(`❌ Error fetching historical data for ${symbol}:`, error.message);
              reject(error);
            } else {
              const candles = (data && data.data && data.data.candles) ? data.data.candles : [];
              const formatted = candles.map(candle => ({
                timestamp: new Date(candle[0]),
                open: parseFloat(candle[1]),
                high: parseFloat(candle[2]),
                low: parseFloat(candle[3]),
                close: parseFloat(candle[4]),
                volume: parseInt(candle[5])
              }));

              // Update instrument data
              instrument.candles = formatted;
              instrument.lastUpdate = new Date();
              
              console.log(`📊 Loaded ${formatted.length} historical candles for ${symbol}`);
              resolve(formatted);
            }
          }
        );
      });
    } catch (error) {
      console.error(`❌ Error in fetchHistoricalData for ${symbol}:`, error.message);
      return null;
    }
  }

  /**
   * Fetch historical data for all instruments
   */
  async fetchAllHistoricalData() {
    console.log('📡 Fetching historical data for all instruments...');
    
    const instruments = Array.from(this.instruments.keys());
    const batchSize = 5; // Process in batches to avoid rate limiting
    
    for (let i = 0; i < instruments.length; i += batchSize) {
      const batch = instruments.slice(i, i + batchSize);
      
      const promises = batch.map(symbol => this.fetchHistoricalData(symbol));
      
      try {
        await Promise.all(promises);
        console.log(`✅ Processed batch ${Math.floor(i / batchSize) + 1}/${Math.ceil(instruments.length / batchSize)}`);
        
        // Add delay between batches
        if (i + batchSize < instruments.length) {
          await new Promise(resolve => setTimeout(resolve, 2000));
        }
      } catch (error) {
        console.error('❌ Error processing batch:', error.message);
      }
    }
    
    console.log('✅ Historical data fetch complete');
  }

  /**
   * Initialize WebSocket connection with V3 feed
   */
  async initializeWebSocket() {
    if (!this.config.WEBSOCKET.ENABLED) {
      console.log('⚠️ WebSocket disabled in config');
      return;
    }

    try {
      console.log('🔌 Initializing Upstox V3 WebSocket connection...');
      
      // Get instrument keys
      const instrumentKeys = Array.from(this.instruments.values()).map(inst => inst.instrumentKey);
      if (instrumentKeys.length === 0) {
        console.log('⚠️ No instruments to subscribe to WebSocket');
        return;
      }

      // Get authorized WebSocket URL
      const wsUrl = await this.getMarketFeedUrl();
      console.log('🔗 Got authorized WebSocket URL');

      // Create WebSocket connection
      this.websocket = new WebSocket(wsUrl, {
        followRedirects: true,
      });

      // WebSocket event handlers
      this.websocket.on('open', () => {
        this.isConnected = true;
        this.reconnectAttempts = 0;
        console.log('✅ WebSocket connected');

        // Send subscription message after 1 second
        setTimeout(() => {
          const subscribeMsg = {
            guid: 'BULLSWINGS-' + Date.now(),
            method: 'sub',
            data: {
              mode: 'full',
              instrumentKeys: instrumentKeys
            }
          };
          this.websocket.send(Buffer.from(JSON.stringify(subscribeMsg)));
          console.log(`📡 Subscribed to ${instrumentKeys.length} instruments`);
          this.startHeartbeat();
        }, 1000);
      });

      this.websocket.on('message', (data) => {
        try {
          // Try protobuf decoding first
          const decodedData = this.decodeProtobuf(data);
          if (decodedData && decodedData.feeds) {
            try {
              this.processProtobufData(decodedData);
            } catch (err) {
              console.error('❌ Error in processProtobufData:', err);
            }
          } else {
            try {
              const msg = JSON.parse(data);
              this.processJsonData(msg);
            } catch (err) {
              console.error('❌ Error in processJsonData:', err);
            }
          }
        } catch (err) {
          // Log the raw data for debugging
          console.debug('⚠️ Could not parse WebSocket message:', err.message);
          console.debug('Raw data length:', data.length);
          if (data.length < 1000) { // Only log small messages to avoid spam
            console.debug('Raw data preview:', data.toString('hex').substring(0, 100));
          }
        }
      });

      this.websocket.on('close', () => {
        this.isConnected = false;
        console.log('❌ WebSocket disconnected');
        if (this.reconnectAttempts < this.maxReconnectAttempts) {
          setTimeout(() => {
            this.reconnectAttempts++;
            this.initializeWebSocket();
          }, this.reconnectInterval);
        } else {
          console.log('❌ Max WebSocket reconnect attempts reached');
        }
      });

      this.websocket.on('error', (err) => {
        console.error('❌ WebSocket error:', err.message);
        this.websocket.close();
      });

    } catch (error) {
      console.error('❌ Error initializing WebSocket:', error.message);
    }
  }

  /**
   * Process protobuf market data
   */
  processProtobufData(feedResponse) {
    try {
      if (!feedResponse.feeds) return;
      let updateCount = 0;
      Object.entries(feedResponse.feeds).forEach(([instrumentKey, feed]) => {
        const symbol = this.getSymbolByInstrumentKey(instrumentKey);
        if (!symbol) return;
        const instrument = this.instruments.get(symbol);
        if (!instrument) return;
        let lastPrice = null;
        let volume = 0;
        // Extract data based on feed type
        if (feed.fullFeed) {
          if (feed.fullFeed.marketFF) {
            const marketData = feed.fullFeed.marketFF;
            lastPrice = marketData.ltpc?.ltp || null;
            volume = marketData.vtt || 0;
          } else if (feed.fullFeed.indexFF) {
            const indexData = feed.fullFeed.indexFF;
            lastPrice = indexData.ltpc?.ltp || null;
          }
        } else if (feed.ltpc) {
          lastPrice = feed.ltpc.ltp || null;
        }
        if (lastPrice !== null) {
          try {
            this.updateInstrumentPrice(symbol, lastPrice, volume);
          } catch (err) {
            console.error(`❌ Error in updateInstrumentPrice for ${symbol}:`, err);
          }
          updateCount++;
        }
      });
      // Log batch updates periodically
      if (updateCount > 0 && Math.random() < 0.1) { // Log ~10% of batches
        console.log(`📊 WebSocket batch: Updated ${updateCount} instruments`);
      }
    } catch (err) {
      console.error('❌ Error in processProtobufData:', err);
    }
  }

  /**
   * Process JSON market data (fallback)
   */
  processJsonData(msg) {
    try {
      if (msg && msg.data && msg.data.instrumentKey && msg.data.lastPrice) {
        const symbol = this.getSymbolByInstrumentKey(msg.data.instrumentKey);
        if (symbol) {
          const volume = msg.data.volumeTradedToday || 0;
          try {
            this.updateInstrumentPrice(symbol, msg.data.lastPrice, volume);
          } catch (err) {
            console.error(`❌ Error in updateInstrumentPrice for ${symbol}:`, err);
          }
        }
      }
    } catch (err) {
      console.error('❌ Error in processJsonData:', err);
    }
  }

  /**
   * Update instrument price and create/update candles
   */
  updateInstrumentPrice(symbol, lastPrice, volume) {
    try {
      const instrument = this.instruments.get(symbol);
      if (!instrument) return;
      // Update latest LTP from WebSocket
      const oldLTP = instrument.lastLTP;
      instrument.lastLTP = lastPrice;
      // Log LTP updates for debugging
      // if (oldLTP !== lastPrice) {
      //   console.log(`📡 LTP Update: ${symbol} ₹${oldLTP?.toFixed(2) || 'N/A'} → ₹${lastPrice.toFixed(2)}`);
      // }
      const now = new Date();
      const lastCandle = instrument.candles[instrument.candles.length - 1];
      if (!lastCandle || now - lastCandle.timestamp >= 60000) {
        // New candle
        instrument.candles.push({
          timestamp: new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours(), now.getMinutes(), 0, 0),
          open: lastPrice,
          high: lastPrice,
          low: lastPrice,
          close: lastPrice,
          volume: volume
        });
        if (instrument.candles.length > this.config.DATA.MAX_CANDLES) {
          instrument.candles.shift();
        }
      } else {
        // Update current candle
        lastCandle.close = lastPrice;
        if (lastPrice > lastCandle.high) lastCandle.high = lastPrice;
        if (lastPrice < lastCandle.low) lastCandle.low = lastPrice;
        lastCandle.volume = volume;
      }
      instrument.lastUpdate = now;
    } catch (err) {
      console.error(`❌ Error in updateInstrumentPrice for ${symbol}:`, err);
    }
  }

  /**
   * Check if instrument has recent real-time data
   */
  hasRecentRealTimeData(symbol, maxAgeSeconds = 30) {
    const instrument = this.instruments.get(symbol);
    if (!instrument) return false;
    
    // Check if we have LTP and it's recent
    if (!instrument.lastLTP || typeof instrument.lastLTP !== 'number') {
      return false;
    }
    
    // Check if the last update was recent
    if (!instrument.lastUpdate) {
      return false;
    }
    
    const ageSeconds = (Date.now() - instrument.lastUpdate.getTime()) / 1000;
    return ageSeconds <= maxAgeSeconds;
  }

  /**
   * Get current LTP for an instrument
   */
  getCurrentLTP(symbol) {
    const instrument = this.instruments.get(symbol);
    if (!instrument) return null;
    
    return {
      ltp: instrument.lastLTP,
      timestamp: instrument.lastUpdate,
      hasRealTimeData: this.hasRecentRealTimeData(symbol)
    };
  }

  /**
   * Helper: Get symbol by instrumentKey
   */
  getSymbolByInstrumentKey(instrumentKey) {
    for (const [symbol, instrument] of this.instruments.entries()) {
      if (instrument.instrumentKey === instrumentKey) return symbol;
    }
    return null;
  }

  /**
   * Start heartbeat for WebSocket connection
   */
  startHeartbeat() {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
    }
    
    this.heartbeatInterval = setInterval(() => {
      if (this.isConnected) {
        console.log('💓 WebSocket heartbeat...');
      }
    }, this.config.WEBSOCKET.HEARTBEAT_INTERVAL);
  }

  /**
   * Get current data for an instrument
   */
  getInstrumentData(symbol) {
    return this.instruments.get(symbol);
  }

  /**
   * Get all instrument data
   */
  getAllInstrumentData() {
    return Array.from(this.instruments.values());
  }

  /**
   * Get instruments with sufficient data
   */
  getActiveInstruments() {
    const activeInstruments = [];
    
    this.instruments.forEach((instrument, symbol) => {
      if (instrument.isActive && instrument.candles.length >= 30) {
        activeInstruments.push(instrument);
      }
    });
    
    return activeInstruments;
  }

  /**
   * Update instrument data
   */
  updateInstrumentData(symbol, newCandle) {
    const instrument = this.instruments.get(symbol);
    if (!instrument) {
      return false;
    }
    
    instrument.candles.push(newCandle);
    instrument.lastUpdate = new Date();
    
    // Maintain max candles limit
    if (instrument.candles.length > this.config.DATA.MAX_CANDLES) {
      instrument.candles.shift();
    }
    
    return true;
  }

  /**
   * Clean up old data
   */
  cleanupOldData() {
    const cutoffTime = new Date(Date.now() - this.config.DATA.CACHE_DURATION);
    let cleanedCount = 0;
    
    this.instruments.forEach(instrument => {
      const originalLength = instrument.candles.length;
      instrument.candles = instrument.candles.filter(candle => 
        candle.timestamp > cutoffTime
      );
      cleanedCount += originalLength - instrument.candles.length;
    });
    
    if (cleanedCount > 0) {
      console.log(`🧹 Cleaned up ${cleanedCount} old candles`);
    }
  }

  /**
   * Start data cleanup interval
   */
  startDataCleanup() {
    setInterval(() => {
      this.cleanupOldData();
    }, this.config.DATA.CLEANUP_INTERVAL);
  }

  /**
   * Get data summary
   */
  getDataSummary() {
    const summary = {
      totalInstruments: this.instruments.size,
      activeInstruments: 0,
      totalCandles: 0,
      lastUpdate: null,
      connectionStatus: this.isConnected ? 'Connected' : 'Disconnected'
    };
    
    this.instruments.forEach(instrument => {
      if (instrument.isActive) {
        summary.activeInstruments++;
        summary.totalCandles += instrument.candles.length;
        
        if (!summary.lastUpdate || instrument.lastUpdate > summary.lastUpdate) {
          summary.lastUpdate = instrument.lastUpdate;
        }
      }
    });
    
    return summary;
  }

  /**
   * Initialize data manager
   */
  async initialize() {
    console.log('🚀 Initializing Data Manager...');
    
    try {
      // Initialize protobuf
      await this.initializeProtobuf();
      
      // Load FNO instruments
      this.loadFNOInstruments();
      
      // Initialize instruments
      this.initializeInstruments();
      
      // Fetch historical data
      await this.fetchAllHistoricalData();
      
      // Initialize WebSocket
      await this.initializeWebSocket();
      
      // Start data cleanup
      this.startDataCleanup();
      
      console.log('✅ Data Manager initialized successfully');
      
      // Log data summary
      const summary = this.getDataSummary();
      console.log('📊 Data Summary:', summary);
      
    } catch (error) {
      console.error('❌ Error initializing Data Manager:', error.message);
      throw error;
    }
  }

  /**
   * Shutdown data manager
   */
  shutdown() {
    console.log('🛑 Shutting down Data Manager...');
    
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
    }
    
    if (this.websocket) {
      this.websocket.close();
    }
    
    this.isConnected = false;
    console.log('✅ Data Manager shutdown complete');
  }

  /**
   * Wait for WebSocket connection and real-time data
   */
  async waitForRealTimeData(timeoutSeconds = 60) {
    console.log('⏳ Waiting for WebSocket connection and real-time data...');
    
    const startTime = Date.now();
    const timeout = timeoutSeconds * 1000;
    
    while (Date.now() - startTime < timeout) {
      if (this.isConnected) {
        // Check if we have real-time data for at least some instruments
        let instrumentsWithData = 0;
        let totalInstruments = 0;
        
        this.instruments.forEach((instrument, symbol) => {
          totalInstruments++;
          if (this.hasRecentRealTimeData(symbol, 30)) {
            instrumentsWithData++;
          }
        });
        
        const dataPercentage = (instrumentsWithData / totalInstruments) * 100;
        
        if (dataPercentage >= 50) { // At least 50% of instruments have real-time data
          console.log(`✅ WebSocket connected with real-time data for ${instrumentsWithData}/${totalInstruments} instruments (${dataPercentage.toFixed(1)}%)`);
          return true;
        } else {
          console.log(`⏳ Waiting for more real-time data... ${instrumentsWithData}/${totalInstruments} instruments (${dataPercentage.toFixed(1)}%)`);
        }
      } else {
        console.log('⏳ Waiting for WebSocket connection...');
      }
      
      // Wait 2 seconds before checking again
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
    
    console.log('❌ Timeout waiting for real-time data');
    return false;
  }
}

module.exports = DataManager; 