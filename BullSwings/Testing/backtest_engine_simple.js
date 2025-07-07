/**
 * 📊 SIMPLE BACKTEST ENGINE - BullSwings Historical Trading Simulation
 * 
 * Uses ONLY real historical data from 5 days ago
 * No simulation, no WebSocket, no fake candles
 * Pure historical backtesting
 */

const Scanner = require('./scanner.js');
const TradingEngine = require('./trading_engine.js');
const CONFIG = require('./config.js');
const fs = require('fs');
const path = require('path');

class SimpleBacktestEngine {
  constructor() {
    this.config = CONFIG;
    this.isRunning = false;
    this.startTime = null;
    
    // Initialize components
    this.scanner = new Scanner();
    this.tradingEngine = new TradingEngine();
    
    // Backtesting specific
    this.startDate = null;
    this.endDate = null;
    this.currentDate = null;
    this.totalCandles = 0;
    this.processedCandles = 0;
    this.backtestResults = [];
    
    // Historical data storage
    this.historicalData = new Map();
    
    // Performance tracking
    this.initialCapital = this.config.TRADING.INITIAL_CAPITAL;
    this.peakCapital = this.initialCapital;
    this.maxDrawdown = 0;
    this.winRate = 0;
    this.totalTrades = 0;
    this.winningTrades = 0;
    this.losingTrades = 0;
  }

  /**
   * Load historical data directly from Upstox API
   */
  async loadHistoricalData() {
    console.log('📡 Loading historical data from Upstox API...');
    
    try {
      const UpstoxClient = require('upstox-js-sdk');
      const apiInstance = new UpstoxClient.HistoryApi();
      
      // Load FNO instruments
      const instrumentsData = JSON.parse(fs.readFileSync('FNO_Instruments.json', 'utf8'));
      const instruments = instrumentsData.slice(0, this.config.SCANNER.MAX_INSTRUMENTS);
      
      // Set date range (5 days ago to present)
      this.startDate = new Date();
      this.startDate.setDate(this.startDate.getDate() - 5);
      this.endDate = new Date();
      this.currentDate = new Date(this.startDate);
      
      console.log(`📅 Loading data from ${this.startDate.toDateString()} to ${this.endDate.toDateString()}`);
      
      // Load data for each instrument
      for (let i = 0; i < instruments.length; i++) {
        const instrument = instruments[i];
        console.log(`📊 Loading ${instrument.symbol} (${i + 1}/${instruments.length})`);
        
        try {
          const candles = await this.fetchInstrumentData(apiInstance, instrument);
          if (candles.length > 0) {
            this.historicalData.set(instrument.symbol, {
              symbol: instrument.symbol,
              instrumentKey: instrument.nseKey,
              candles: candles,
              lastUpdate: new Date()
            });
            this.totalCandles += candles.length;
          }
        } catch (error) {
          console.log(`⚠️  Skipping ${instrument.symbol}: ${error.message}`);
        }
        
        // Add delay to avoid rate limiting
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      
      console.log(`✅ Loaded ${this.historicalData.size} instruments with ${this.totalCandles} total candles`);
      return true;
      
    } catch (error) {
      console.error('❌ Error loading historical data:', error.message);
      return false;
    }
  }

  /**
   * Fetch data for a single instrument
   */
  async fetchInstrumentData(apiInstance, instrument) {
    return new Promise((resolve, reject) => {
      const toDate = this.endDate.toISOString().split('T')[0];
      const fromDate = this.startDate.toISOString().split('T')[0];
      
      apiInstance.getHistoricalCandleData1(
        instrument.nseKey,
        "1minute",
        toDate,
        fromDate,
        this.config.API_VERSION,
        (error, data, response) => {
          if (error) {
            reject(new Error(error.message));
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
            resolve(formatted);
          }
        }
      );
    });
  }

  /**
   * Initialize backtest
   */
  async initialize() {
    console.log('📊 BULLSWINGS SIMPLE BACKTEST ENGINE');
    console.log('='.repeat(60));
    console.log('📈 Strategy: Supertrend + RSI + Smart Volume + Bullish Entry');
    console.log('📅 Period: 5 days ago to present');
    console.log('💰 Mode: Pure Historical Data');
    console.log('='.repeat(60));
    
    try {
      // Load historical data
      const loaded = await this.loadHistoricalData();
      if (!loaded) {
        return false;
      }
      
      console.log(`📊 Backtest initialized with ${this.totalCandles} total candles`);
      console.log(`📅 Trading Period: ${this.startDate.toDateString()} to ${this.endDate.toDateString()}`);
      
      return true;
      
    } catch (error) {
      console.error('❌ Error initializing backtest:', error.message);
      return false;
    }
  }

  /**
   * Start backtest simulation
   */
  async start() {
    if (this.isRunning) {
      console.log('⚠️ Backtest is already running');
      return;
    }
    
    console.log('\n🚀 Starting Historical Backtest...');
    this.isRunning = true;
    this.startTime = new Date();
    
    // Process candles chronologically
    await this.processHistoricalCandles();
    
    // Generate final results
    this.generateResults();
    
    console.log('\n✅ Backtest completed!');
  }

  /**
   * Process all historical candles chronologically
   */
  async processHistoricalCandles() {
    const allCandles = [];
    
    // Collect all candles with timestamps
    this.historicalData.forEach((instrumentData, symbol) => {
      instrumentData.candles.forEach(candle => {
        allCandles.push({
          symbol: symbol,
          instrumentData: instrumentData,
          candle: candle,
          timestamp: candle.timestamp.getTime()
        });
      });
    });
    
    // Sort by timestamp
    allCandles.sort((a, b) => a.timestamp - b.timestamp);
    
    console.log(`📊 Processing ${allCandles.length} historical candles chronologically...`);
    
    // Process each candle
    for (let i = 0; i < allCandles.length; i++) {
      const candleData = allCandles[i];
      this.processedCandles++;
      
      // Update current date
      this.currentDate = new Date(candleData.timestamp);
      
      // Update instrument data with this candle
      this.updateInstrumentData(candleData.symbol, candleData.candle);
      
      // Run analysis every 5 minutes (simulate scan interval)
      if (i % 5 === 0 || i === allCandles.length - 1) {
        await this.runAnalysis();
      }
      
      // Update positions with current prices
      this.updatePositions();
      
      // Check exit conditions
      this.checkExitConditions();
      
      // Progress update
      if (i % 1000 === 0 || i === allCandles.length - 1) {
        const progress = ((i + 1) / allCandles.length * 100).toFixed(1);
        console.log(`📊 Progress: ${progress}% (${i + 1}/${allCandles.length}) - ${this.currentDate.toLocaleString()}`);
      }
    }
  }

  /**
   * Update instrument data with new candle
   */
  updateInstrumentData(symbol, newCandle) {
    const instrumentData = this.historicalData.get(symbol);
    if (!instrumentData) return;
    
    // Add candle if it's not already present
    const exists = instrumentData.candles.some(candle => 
      candle.timestamp.getTime() === newCandle.timestamp.getTime()
    );
    
    if (!exists) {
      instrumentData.candles.push(newCandle);
      // Sort by timestamp
      instrumentData.candles.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
    }
    
    // Keep only candles up to current timestamp
    instrumentData.candles = instrumentData.candles.filter(candle => 
      candle.timestamp.getTime() <= newCandle.timestamp.getTime()
    );
    
    instrumentData.lastUpdate = new Date(newCandle.timestamp);
  }

  /**
   * Run analysis and generate signals
   */
  async runAnalysis() {
    try {
      const signals = [];
      
      // Analyze each instrument
      this.historicalData.forEach((instrumentData, symbol) => {
        if (instrumentData.candles.length >= 30) { // Need enough data for indicators
          const analysis = this.scanner.analyzeInstrument(instrumentData);
          if (analysis && analysis.signal.signalStrength > 0) {
            signals.push({
              symbol: symbol,
              instrumentKey: instrumentData.instrumentKey,
              currentPrice: instrumentData.candles[instrumentData.candles.length - 1].close,
              signal: analysis,
              rankingScore: analysis.signal.signalStrength,
              metadata: {
                timestamp: this.currentDate,
                volume: instrumentData.candles[instrumentData.candles.length - 1].volume
              }
            });
          }
        }
      });
      
      // Sort by ranking score
      signals.sort((a, b) => b.rankingScore - a.rankingScore);
      
      // Process top signals
      const topSignals = signals.slice(0, 5);
      
      for (const signal of topSignals) {
        if (signal.signal.entryCondition) {
          const canOpen = this.tradingEngine.canOpenPosition(signal);
          
          if (canOpen.canOpen) {
            console.log(`🎯 [${this.currentDate.toLocaleString()}] Opening position for ${signal.symbol} (Rank: ${signal.rankingScore.toFixed(1)})`);
            this.tradingEngine.openPosition(signal, this.currentDate);
            this.totalTrades++;
          }
        }
      }
      
    } catch (error) {
      console.error('❌ Error in analysis:', error.message);
    }
  }

  /**
   * Update positions with current prices
   */
  updatePositions() {
    try {
      const positions = this.tradingEngine.getPositions();
      
      for (const position of positions) {
        const instrumentData = this.historicalData.get(position.symbol);
        
        if (instrumentData && instrumentData.candles.length > 0) {
          const currentPrice = instrumentData.candles[instrumentData.candles.length - 1].close;
          this.tradingEngine.updatePosition(position.symbol, currentPrice);
        }
      }
      
    } catch (error) {
      console.error('❌ Error updating positions:', error.message);
    }
  }

  /**
   * Check exit conditions for all positions
   */
  checkExitConditions() {
    try {
      const positions = this.tradingEngine.getPositions();
      
      for (const position of positions) {
        const shouldClose = this.tradingEngine.shouldClosePosition(position);
        
        if (shouldClose.shouldClose) {
          console.log(`🔴 [${this.currentDate.toLocaleString()}] Closing position for ${position.symbol}: ${shouldClose.reason}`);
          this.tradingEngine.closePosition(position.symbol, shouldClose.reason, this.currentDate);
          
          // Track win/loss
          if (position.pnl > 0) {
            this.winningTrades++;
          } else {
            this.losingTrades++;
          }
        }
      }
      
    } catch (error) {
      console.error('❌ Error checking exit conditions:', error.message);
    }
  }

  /**
   * Generate final backtest results
   */
  generateResults() {
    const performance = this.tradingEngine.getPerformanceSummary();
    const finalCapital = performance.currentCapital;
    const totalPnL = performance.totalPnL;
    const pnlPercent = ((totalPnL / this.initialCapital) * 100);
    
    // Calculate additional metrics
    this.winRate = this.totalTrades > 0 ? (this.winningTrades / this.totalTrades * 100) : 0;
    this.maxDrawdown = this.calculateMaxDrawdown();
    
    // Generate results object
    const results = {
      backtestRunTime: new Date().toISOString(),
      tradingPeriod: {
        start: this.startDate.toISOString(),
        end: this.endDate.toISOString(),
        startDate: this.startDate.toDateString(),
        endDate: this.endDate.toDateString(),
        duration: this.formatDuration(this.startTime, new Date())
      },
      performance: {
        initialCapital: this.initialCapital,
        finalCapital: finalCapital,
        totalPnL: totalPnL,
        pnlPercent: pnlPercent,
        maxDrawdown: this.maxDrawdown,
        winRate: this.winRate,
        totalTrades: this.totalTrades,
        winningTrades: this.winningTrades,
        losingTrades: this.losingTrades
      },
      strategy: {
        name: 'Supertrend + RSI + Volume',
        timeframe: '1minute',
        instruments: this.historicalData.size
      },
      trades: this.tradingEngine.trades
    };
    
    this.backtestResults = results;
    
    // Save results
    this.saveResults(results);
    
    // Display results
    this.displayResults(results);
  }

  /**
   * Calculate maximum drawdown
   */
  calculateMaxDrawdown() {
    let maxDrawdown = 0;
    let peak = this.initialCapital;
    
    // Track capital changes through trades
    let currentCapital = this.initialCapital;
    
    this.tradingEngine.trades.forEach(trade => {
      if (trade.type === 'BUY') {
        currentCapital -= trade.quantity * trade.price;
      } else if (trade.type === 'SELL') {
        currentCapital += trade.quantity * trade.price;
      }
      
      if (currentCapital > peak) {
        peak = currentCapital;
      }
      
      const drawdown = (peak - currentCapital) / peak * 100;
      if (drawdown > maxDrawdown) {
        maxDrawdown = drawdown;
      }
    });
    
    return maxDrawdown;
  }

  /**
   * Save backtest results
   */
  saveResults(results) {
    try {
      const resultsDir = path.join(__dirname, 'Results');
      if (!fs.existsSync(resultsDir)) {
        fs.mkdirSync(resultsDir, { recursive: true });
      }
      
      const filename = `simple_backtest_results_${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
      const filepath = path.join(resultsDir, filename);
      
      fs.writeFileSync(filepath, JSON.stringify(results, null, 2));
      console.log(`💾 Results saved to: ${filepath}`);
      
    } catch (error) {
      console.error('❌ Error saving results:', error.message);
    }
  }

  /**
   * Display backtest results
   */
  displayResults(results) {
    console.log('\n' + '='.repeat(80));
    console.log('📊 BULLSWINGS SIMPLE BACKTEST RESULTS');
    console.log('='.repeat(80));
    
    console.log(`📅 Trading Period: ${results.tradingPeriod.startDate} to ${results.tradingPeriod.endDate}`);
    console.log(`⏱️  Backtest Duration: ${results.tradingPeriod.duration}`);
    console.log(`📈 Instruments: ${results.strategy.instruments}`);
    console.log(`🎯 Strategy: ${results.strategy.name}`);
    console.log(`🕐 Backtest Run: ${new Date(results.backtestRunTime).toLocaleString()}`);
    
    console.log('\n💰 PERFORMANCE SUMMARY:');
    console.log('-'.repeat(50));
    console.log(`💰 Initial Capital: ₹${results.performance.initialCapital.toLocaleString()}`);
    console.log(`💵 Final Capital: ₹${results.performance.finalCapital.toLocaleString()}`);
    console.log(`📈 Total P&L: ₹${results.performance.totalPnL.toFixed(2)} (${results.performance.pnlPercent.toFixed(2)}%)`);
    console.log(`📉 Max Drawdown: ${results.performance.maxDrawdown.toFixed(2)}%`);
    
    console.log('\n📊 TRADING STATISTICS:');
    console.log('-'.repeat(50));
    console.log(`🎯 Total Trades: ${results.performance.totalTrades}`);
    console.log(`✅ Winning Trades: ${results.performance.winningTrades}`);
    console.log(`❌ Losing Trades: ${results.performance.losingTrades}`);
    console.log(`📊 Win Rate: ${results.performance.winRate.toFixed(1)}%`);
    
    console.log('\n' + '='.repeat(80));
  }

  /**
   * Format duration between two dates
   */
  formatDuration(start, end) {
    const duration = end - start;
    const hours = Math.floor(duration / (1000 * 60 * 60));
    const minutes = Math.floor((duration % (1000 * 60 * 60)) / (1000 * 60));
    const seconds = Math.floor((duration % (1000 * 60)) / 1000);
    
    return `${hours}h ${minutes}m ${seconds}s`;
  }

  /**
   * Get backtest results
   */
  getResults() {
    return this.backtestResults;
  }
}

module.exports = SimpleBacktestEngine; 