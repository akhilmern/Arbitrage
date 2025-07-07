/**
 * 🚀 BREAKOUT SCANNER - Professional Algorithmic Trading Tool
 * 
 * This script scans FNO instruments for breakout opportunities using multiple algorithms:
 * 1. Price Breakout (above resistance/support levels)
 * 2. Volume Breakout (unusual volume spikes)
 * 3. Pattern Breakout (technical patterns)
 * 4. Momentum Breakout (RSI, MACD divergences)
 * 
 * Author: 35+ Years Algo Trading Expert
 * Version: 1.0.0
 * Date: 2025
 */

const UpstoxClient = require("upstox-js-sdk");
const fs = require('fs');
const path = require('path');

// ==================== CONFIGURATION ====================
const CONFIG = require('./config.js');
const ACCESS_TOKEN = CONFIG.ACCESS_TOKEN;
const API_VERSION = CONFIG.API_VERSION;

// ==================== UTILITY FUNCTIONS ====================

function log(level, message) {
  const levels = { DEBUG: 0, INFO: 1, WARN: 2, ERROR: 3 };
  if (levels[level] >= levels[CONFIG.LOG_LEVEL]) {
    const timestamp = new Date().toISOString();
    console.log(`[${timestamp}] ${level}: ${message}`);
  }
}

function calculateSMA(data, period) {
  if (data.length < period) return null;
  const sum = data.slice(-period).reduce((a, b) => a + b, 0);
  return sum / period;
}

function calculateEMA(data, period) {
  if (data.length < period) return null;
  const multiplier = 2 / (period + 1);
  let ema = data[0];
  for (let i = 1; i < data.length; i++) {
    ema = (data[i] * multiplier) + (ema * (1 - multiplier));
  }
  return ema;
}

function calculateRSI(prices, period = 14) {
  if (prices.length < period + 1) return null;
  
  let gains = 0, losses = 0;
  for (let i = 1; i <= period; i++) {
    const change = prices[i] - prices[i - 1];
    if (change > 0) gains += change;
    else losses -= change;
  }
  
  let avgGain = gains / period;
  let avgLoss = losses / period;
  
  for (let i = period + 1; i < prices.length; i++) {
    const change = prices[i] - prices[i - 1];
    if (change > 0) {
      avgGain = (avgGain * (period - 1) + change) / period;
      avgLoss = (avgLoss * (period - 1)) / period;
    } else {
      avgGain = (avgGain * (period - 1)) / period;
      avgLoss = (avgLoss * (period - 1) - change) / period;
    }
  }
  
  const rs = avgGain / avgLoss;
  return 100 - (100 / (1 + rs));
}

function calculateMACD(prices, fastPeriod = 12, slowPeriod = 26, signalPeriod = 9) {
  if (prices.length < slowPeriod + signalPeriod) return null;
  
  const fastEMA = calculateEMA(prices, fastPeriod);
  const slowEMA = calculateEMA(prices, slowPeriod);
  const macdLine = fastEMA - slowEMA;
  
  // Calculate signal line (EMA of MACD)
  const macdValues = [];
  for (let i = slowPeriod; i < prices.length; i++) {
    const fastEMA = calculateEMA(prices.slice(0, i + 1), fastPeriod);
    const slowEMA = calculateEMA(prices.slice(0, i + 1), slowPeriod);
    macdValues.push(fastEMA - slowEMA);
  }
  
  const signalLine = calculateEMA(macdValues, signalPeriod);
  const histogram = macdLine - signalLine;
  
  return { macd: macdLine, signal: signalLine, histogram };
}

function findSupportResistanceLevels(prices, lookbackDays) {
  if (prices.length < lookbackDays) return { support: null, resistance: null };
  
  const recentPrices = prices.slice(-lookbackDays);
  const resistance = Math.max(...recentPrices);
  const support = Math.min(...recentPrices);
  
  return { support, resistance };
}

function detectVolumeBreakout(currentVolume, avgVolume) {
  if (!avgVolume || avgVolume === 0) return false;
  return currentVolume >= avgVolume * CONFIG.VOLUME_SPIKE_THRESHOLD;
}

function detectPriceBreakout(currentPrice, resistance, support) {
  if (!resistance || !support) return { breakout: false, type: null };
  
  const resistanceBreakout = currentPrice >= resistance * (1 + CONFIG.BREAKOUT_THRESHOLD_PERCENT / 100);
  const supportBreakdown = currentPrice <= support * (1 - CONFIG.BREAKDOWN_THRESHOLD_PERCENT / 100);
  
  if (resistanceBreakout) return { breakout: true, type: 'RESISTANCE_BREAKOUT' };
  if (supportBreakdown) return { breakout: true, type: 'SUPPORT_BREAKDOWN' };
  
  return { breakout: false, type: null };
}

// Helper to calculate mean
function mean(arr) {
  if (!arr || arr.length === 0) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

// Helper function to get candle frequency description
function getCandleFrequency(interval) {
  const frequencies = {
    '1minute': '1 Minute',
    '5minute': '5 Minutes', 
    '15minute': '15 Minutes',
    '30minute': '30 Minutes',
    '1hour': '1 Hour',
    '1day': '1 Day',
    '1week': '1 Week',
    '1month': '1 Month'
  };
  return frequencies[interval] || interval;
}

// Helper function to convert Upstox interval to TradingView format
function getTradingViewInterval(interval) {
  const mapping = {
    '1minute': '1',
    '5minute': '5',
    '15minute': '15', 
    '30minute': '30',
    '1hour': '60',
    '1day': '1D',
    '1week': '1W',
    '1month': '1M'
  };
  return mapping[interval] || '1D';
}

function detectPatterns(prices, volumes) {
  const patterns = [];
  
  if (prices.length < CONFIG.MIN_PATTERN_BARS) return patterns;
  
  // Double Top Pattern
  if (prices.length >= 10) {
    const recent = prices.slice(-10);
    const peaks = [];
    for (let i = 1; i < recent.length - 1; i++) {
      if (recent[i] > recent[i-1] && recent[i] > recent[i+1]) {
        peaks.push({ index: i, price: recent[i] });
      }
    }
    
    if (peaks.length >= 2) {
      const lastTwo = peaks.slice(-2);
      const priceDiff = Math.abs(lastTwo[0].price - lastTwo[1].price) / lastTwo[0].price;
      if (priceDiff < 0.02) { // Within 2%
        patterns.push({
          type: 'DOUBLE_TOP',
          confidence: 0.8,
          resistance: Math.max(lastTwo[0].price, lastTwo[1].price)
        });
      }
    }
  }
  
  // Double Bottom Pattern
  if (prices.length >= 10) {
    const recent = prices.slice(-10);
    const troughs = [];
    for (let i = 1; i < recent.length - 1; i++) {
      if (recent[i] < recent[i-1] && recent[i] < recent[i+1]) {
        troughs.push({ index: i, price: recent[i] });
      }
    }
    
    if (troughs.length >= 2) {
      const lastTwo = troughs.slice(-2);
      const priceDiff = Math.abs(lastTwo[0].price - lastTwo[1].price) / lastTwo[0].price;
      if (priceDiff < 0.02) { // Within 2%
        patterns.push({
          type: 'DOUBLE_BOTTOM',
          confidence: 0.8,
          support: Math.min(lastTwo[0].price, lastTwo[1].price)
        });
      }
    }
  }
  
  // Ascending Triangle
  if (prices.length >= 15) {
    const recent = prices.slice(-15);
    const highs = [];
    const lows = [];
    
    for (let i = 1; i < recent.length - 1; i++) {
      if (recent[i] > recent[i-1] && recent[i] > recent[i+1]) {
        highs.push({ index: i, price: recent[i] });
      }
      if (recent[i] < recent[i-1] && recent[i] < recent[i+1]) {
        lows.push({ index: i, price: recent[i] });
      }
    }
    
    if (highs.length >= 3 && lows.length >= 3) {
      // Check if highs are flat and lows are rising
      const highPrices = highs.map(h => h.price);
      const lowPrices = lows.map(l => l.price);
      
      const highVariance = Math.max(...highPrices) - Math.min(...highPrices);
      const lowTrend = lowPrices[lowPrices.length - 1] > lowPrices[0];
      
      if (highVariance / mean(highPrices) < 0.03 && lowTrend) {
        patterns.push({
          type: 'ASCENDING_TRIANGLE',
          confidence: 0.7,
          resistance: mean(highPrices)
        });
      }
    }
  }
  
  return patterns;
}

// ==================== UPSTOX API FUNCTIONS ====================

function initializeUpstoxClient() {
  const defaultClient = UpstoxClient.ApiClient.instance;
  const OAUTH2 = defaultClient.authentications["OAUTH2"];
  OAUTH2.accessToken = ACCESS_TOKEN;
  return defaultClient;
}

async function fetchHistoricalData(symbol, days = 30, interval = 'day') {
  return new Promise((resolve, reject) => {
    const apiInstance = new UpstoxClient.HistoryApi();
    const today = new Date();
    const startDate = new Date(today.getTime() - (days * 24 * 60 * 60 * 1000));
    apiInstance.getHistoricalCandleData1(
      symbol,
      interval,
      today.toISOString().split('T')[0],
      startDate.toISOString().split('T')[0],
      API_VERSION,
      (error, data, response) => {
        if (error) {
          reject(error);
        } else {
          // data.data.candles is an array of arrays: [date, open, high, low, close, volume]
          const candles = (data && data.data && data.data.candles) ? data.data.candles : [];
          const formatted = candles.map(candle => ({
            date: candle[0],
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

async function fetchMarketQuote(symbols) {
  return new Promise((resolve, reject) => {
    const apiInstance = new UpstoxClient.MarketQuoteApi();
    const symbolString = symbols.join(',');
    
    apiInstance.getFullMarketQuote(
      symbolString,
      API_VERSION,
      (error, data, response) => {
        if (error) {
          reject(error);
        } else {
          resolve(data.data);
        }
      }
    );
  });
}

// ==================== BREAKOUT DETECTION ====================

async function analyzeInstrument(symbol, instrumentKey, interval = 'day') {
  try {
    log('DEBUG', `Analyzing ${symbol} (${instrumentKey}) with ${interval} candles`);
    
    // Fetch historical data
    const historicalData = await fetchHistoricalData(instrumentKey, 30, interval);
    if (!historicalData || historicalData.length < 20) {
      log('WARN', `Insufficient historical data for ${symbol}`);
      return null;
    }
    
    // Extract OHLCV data
    const prices = historicalData.map(candle => parseFloat(candle.close));
    const volumes = historicalData.map(candle => parseInt(candle.volume));
    const highs = historicalData.map(candle => parseFloat(candle.high));
    const lows = historicalData.map(candle => parseFloat(candle.low));
    
    const currentPrice = prices[prices.length - 1];
    const currentVolume = volumes[volumes.length - 1];
    
    // Get breakout candle details
    const breakoutCandle = historicalData[historicalData.length - 1];
    const breakoutDate = new Date(breakoutCandle.date);
    const tradingViewDate = breakoutDate.toISOString().split('T')[0]; // YYYY-MM-DD format
    const tradingViewTime = breakoutDate.toTimeString().split(' ')[0]; // HH:MM:SS format
    
    // Basic filters
    if (currentPrice < CONFIG.MIN_PRICE || currentPrice > CONFIG.MAX_PRICE) {
      log('DEBUG', `${symbol}: Price ${currentPrice} outside range`);
      return null;
    }
    
    if (currentVolume < CONFIG.MIN_LIQUIDITY_VOLUME) {
      log('DEBUG', `${symbol}: Volume ${currentVolume} below minimum`);
      return null;
    }
    
    // Calculate technical indicators
    const rsi = calculateRSI(prices, CONFIG.RSI_PERIOD);
    const macd = calculateMACD(prices, CONFIG.MACD_FAST, CONFIG.MACD_SLOW, CONFIG.MACD_SIGNAL);
    const sma20 = calculateSMA(prices, 20);
    const sma50 = calculateSMA(prices, 50);
    
    // Find support and resistance levels
    const levels = findSupportResistanceLevels(prices, CONFIG.RESISTANCE_LOOKBACK_DAYS);
    
    // Calculate average volume
    const avgVolume = calculateSMA(volumes, CONFIG.VOLUME_AVERAGE_DAYS);
    
    // Detect breakouts
    const priceBreakout = detectPriceBreakout(currentPrice, levels.resistance, levels.support);
    const volumeBreakout = detectVolumeBreakout(currentVolume, avgVolume);
    const patterns = detectPatterns(prices, volumes);
    
    // Calculate breakout score
    let breakoutScore = 0;
    let breakoutSignals = [];
    
    if (priceBreakout.breakout) {
      breakoutScore += 30;
      breakoutSignals.push({
        type: 'PRICE_BREAKOUT',
        signal: priceBreakout.type,
        strength: 30
      });
    }
    
    if (volumeBreakout) {
      breakoutScore += 25;
      breakoutSignals.push({
        type: 'VOLUME_BREAKOUT',
        signal: 'HIGH_VOLUME',
        strength: 25
      });
    }
    
    // RSI signals
    if (rsi) {
      if (rsi < CONFIG.RSI_OVERSOLD && currentPrice > sma20) {
        breakoutScore += 15;
        breakoutSignals.push({
          type: 'RSI_SIGNAL',
          signal: 'OVERSOLD_BOUNCE',
          strength: 15
        });
      } else if (rsi > CONFIG.RSI_OVERBOUGHT && currentPrice < sma20) {
        breakoutScore += 15;
        breakoutSignals.push({
          type: 'RSI_SIGNAL',
          signal: 'OVERBOUGHT_REVERSAL',
          strength: 15
        });
      }
    }
    
    // MACD signals
    if (macd) {
      if (macd.histogram > 0 && macd.macd > macd.signal) {
        breakoutScore += 10;
        breakoutSignals.push({
          type: 'MACD_SIGNAL',
          signal: 'BULLISH_CROSSOVER',
          strength: 10
        });
      } else if (macd.histogram < 0 && macd.macd < macd.signal) {
        breakoutScore += 10;
        breakoutSignals.push({
          type: 'MACD_SIGNAL',
          signal: 'BEARISH_CROSSOVER',
          strength: 10
        });
      }
    }
    
    // Moving average signals
    if (sma20 && sma50) {
      if (currentPrice > sma20 && sma20 > sma50) {
        breakoutScore += 10;
        breakoutSignals.push({
          type: 'MA_SIGNAL',
          signal: 'BULLISH_ALIGNMENT',
          strength: 10
        });
      } else if (currentPrice < sma20 && sma20 < sma50) {
        breakoutScore += 10;
        breakoutSignals.push({
          type: 'MA_SIGNAL',
          signal: 'BEARISH_ALIGNMENT',
          strength: 10
        });
      }
    }
    
    // Pattern signals
    patterns.forEach(pattern => {
      breakoutScore += pattern.confidence * 20;
      breakoutSignals.push({
        type: 'PATTERN_SIGNAL',
        signal: pattern.type,
        strength: pattern.confidence * 20,
        details: pattern
      });
    });
    
    // Only return if we have significant breakout signals
    if (breakoutScore >= 30) {
      return {
        symbol,
        instrumentKey,
        currentPrice,
        currentVolume,
        breakoutScore,
        breakoutSignals,
        technicalIndicators: {
          rsi,
          macd,
          sma20,
          sma50,
          avgVolume
        },
        levels,
        patterns,
        // Enhanced breakout information for TradingView
        breakoutDetails: {
          date: tradingViewDate,
          time: tradingViewTime,
          dateTime: breakoutDate.toISOString(),
          candleInterval: interval,
          candleFrequency: getCandleFrequency(interval),
          breakoutCandle: {
            open: breakoutCandle.open,
            high: breakoutCandle.high,
            low: breakoutCandle.low,
            close: breakoutCandle.close,
            volume: breakoutCandle.volume,
            bodySize: Math.abs(breakoutCandle.close - breakoutCandle.open),
            upperShadow: breakoutCandle.high - Math.max(breakoutCandle.open, breakoutCandle.close),
            lowerShadow: Math.min(breakoutCandle.open, breakoutCandle.close) - breakoutCandle.low,
            isBullish: breakoutCandle.close > breakoutCandle.open,
            isBearish: breakoutCandle.close < breakoutCandle.open,
            isDoji: Math.abs(breakoutCandle.close - breakoutCandle.open) < (breakoutCandle.high - breakoutCandle.low) * 0.1
          },
          tradingViewFormat: {
            date: tradingViewDate,
            time: tradingViewTime,
            interval: interval,
            symbol: symbol,
            // TradingView chart URL format
            chartUrl: `https://www.tradingview.com/chart/?symbol=NSE:${symbol}&interval=${getTradingViewInterval(interval)}`
          }
        },
        timestamp: new Date().toISOString()
      };
    }
    
    return null;
    
  } catch (error) {
    log('ERROR', `Error analyzing ${symbol}: ${error.message}`);
    return null;
  }
}

// ==================== MAIN SCANNER FUNCTION ====================

async function scanBreakouts() {
  console.log("🚀 BREAKOUT SCANNER STARTING...");
  console.log("=".repeat(80));
  console.log(`📊 Scanning FNO instruments for breakout opportunities`);
  console.log(`⚙️  Configuration: ${JSON.stringify(CONFIG, null, 2)}`);
  console.log("=".repeat(80));
  
  // Check access token
  if (ACCESS_TOKEN === "YOUR_ACCESS_TOKEN") {
    console.error("❌ ERROR: Please set your Upstox access token!");
    console.error("   Replace 'YOUR_ACCESS_TOKEN' with your actual token.");
    return;
  }
  
  try {
    // Initialize Upstox client
    initializeUpstoxClient();
    
    // Load FNO instruments
    const fnoInstrumentsPath = path.join(__dirname, 'FNO_Instruments.json');
    if (!fs.existsSync(fnoInstrumentsPath)) {
      console.error("❌ FNO_Instruments.json not found!");
      return;
    }
    
    const fnoInstruments = JSON.parse(fs.readFileSync(fnoInstrumentsPath, 'utf8'));
    console.log(`📋 Loaded ${fnoInstruments.length} FNO instruments`);
    
    // Filter instruments (take first 50 for demo, you can modify this)
    const instrumentsToScan = fnoInstruments.slice(0, 50);
    console.log(`🔍 Scanning ${instrumentsToScan.length} instruments...\n`);
    
    const results = [];
    let processed = 0;
    
    // Process instruments in batches to avoid rate limiting
    const batchSize = 5;
    for (let i = 0; i < instrumentsToScan.length; i += batchSize) {
      const batch = instrumentsToScan.slice(i, i + batchSize);
      
      const batchPromises = batch.map(async (instrument) => {
        const result = await analyzeInstrument(instrument.symbol, instrument.nseKey, CONFIG.CANDLE_INTERVAL || 'day');
        processed++;
        
        if (processed % 10 === 0) {
          console.log(`📈 Processed ${processed}/${instrumentsToScan.length} instruments...`);
        }
        
        return result;
      });
      
      const batchResults = await Promise.all(batchPromises);
      results.push(...batchResults.filter(r => r !== null));
      
      // Rate limiting delay
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
    
    // Sort results by breakout score
    results.sort((a, b) => b.breakoutScore - a.breakoutScore);
    
    // Display results
    console.log("\n" + "=".repeat(80));
    console.log("🎯 BREAKOUT OPPORTUNITIES FOUND");
    console.log("=".repeat(80));
    
    if (results.length === 0) {
      console.log("❌ No breakout opportunities found with current criteria.");
      console.log("   Try adjusting the configuration parameters.");
    } else {
      const topResults = results.slice(0, CONFIG.MAX_RESULTS);
      
      topResults.forEach((result, index) => {
        console.log(`\n${index + 1}. ${result.symbol} (Score: ${result.breakoutScore})`);
        console.log("=".repeat(80));
        console.log(`💰 Current Price: ₹${result.currentPrice}`);
        console.log(`📊 Volume: ${result.currentVolume.toLocaleString()}`);
        console.log(`📈 Breakout Score: ${result.breakoutScore}/100`);
        
        // Enhanced breakout timing information
        console.log(`\n🕐 BREAKOUT TIMING & CANDLE INFO:`);
        console.log(`   📅 Date: ${result.breakoutDetails.date}`);
        console.log(`   🕒 Time: ${result.breakoutDetails.time}`);
        console.log(`   ⏱️  Candle Frequency: ${result.breakoutDetails.candleFrequency}`);
        console.log(`   📊 Candle Interval: ${result.breakoutDetails.candleInterval}`);
        
        // Breakout candle details
        const candle = result.breakoutDetails.breakoutCandle;
        console.log(`\n🕯️  BREAKOUT CANDLE ANALYSIS:`);
        console.log(`   📈 Open: ₹${candle.open.toFixed(2)} | High: ₹${candle.high.toFixed(2)}`);
        console.log(`   📉 Low: ₹${candle.low.toFixed(2)} | Close: ₹${candle.close.toFixed(2)}`);
        console.log(`   📊 Volume: ${candle.volume.toLocaleString()}`);
        console.log(`   📏 Body Size: ₹${candle.bodySize.toFixed(2)}`);
        console.log(`   🔝 Upper Shadow: ₹${candle.upperShadow.toFixed(2)}`);
        console.log(`   🔻 Lower Shadow: ₹${candle.lowerShadow.toFixed(2)}`);
        console.log(`   🎯 Candle Type: ${candle.isBullish ? '🟢 BULLISH' : candle.isBearish ? '🔴 BEARISH' : '⚪ DOJI'}`);
        
        // Show top 5 signals by strength
        const topSignals = result.breakoutSignals
          .slice() // copy
          .sort((a, b) => b.strength - a.strength)
          .slice(0, 5);
        console.log(`\n🚀 TOP 5 BREAKOUT SIGNALS:`);
        topSignals.forEach(signal => {
          let details = '';
          if (signal.details) {
            details = ` | Details: ${JSON.stringify(signal.details)}`;
          }
          console.log(`   • ${signal.type}: ${signal.signal} (${signal.strength} pts)${details}`);
        });
        
        if (result.technicalIndicators.rsi) {
          console.log(`📊 RSI: ${result.technicalIndicators.rsi.toFixed(2)}`);
        }
        
        if (result.levels.resistance) {
          console.log(`🔺 Resistance: ₹${result.levels.resistance.toFixed(2)}`);
        }
        if (result.levels.support) {
          console.log(`🔻 Support: ₹${result.levels.support.toFixed(2)}`);
        }
        
        if (result.patterns.length > 0) {
          console.log(`📐 Patterns: ${result.patterns.map(p => p.type).join(', ')}`);
        }
        
        // TradingView integration
        console.log(`\n📈 TRADINGVIEW INTEGRATION:`);
        console.log(`   🔗 Chart URL: ${result.breakoutDetails.tradingViewFormat.chartUrl}`);
        console.log(`   📋 Symbol: ${result.breakoutDetails.tradingViewFormat.symbol}`);
        console.log(`   ⏱️  Interval: ${result.breakoutDetails.tradingViewFormat.interval}`);
        console.log(`   📅 Date: ${result.breakoutDetails.tradingViewFormat.date}`);
        console.log(`   🕒 Time: ${result.breakoutDetails.tradingViewFormat.time}`);
        
        console.log("\n" + "-".repeat(80));
      });
    }
    
    // Save results
    if (CONFIG.SAVE_RESULTS && results.length > 0) {
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const outputFile = path.join(__dirname, `breakout_results_${timestamp}.json`);
      
      const outputData = {
        timestamp: new Date().toISOString(),
        configuration: CONFIG,
        totalInstrumentsScanned: instrumentsToScan.length,
        opportunitiesFound: results.length,
        results: results.map(r => ({
          ...r,
          top5Signals: r.breakoutSignals
            .slice()
            .sort((a, b) => b.strength - a.strength)
            .slice(0, 5)
        }))
      };
      
      fs.writeFileSync(outputFile, JSON.stringify(outputData, null, 2));
      console.log(`\n💾 Results saved to: ${outputFile}`);
    }
    
    console.log("\n" + "=".repeat(80));
    console.log("✅ SCAN COMPLETE");
    console.log("=".repeat(80));
    console.log(`📊 Total instruments scanned: ${instrumentsToScan.length}`);
    console.log(`🎯 Breakout opportunities found: ${results.length}`);
    console.log(`⏰ Timestamp: ${new Date().toLocaleString()}`);
    
  } catch (error) {
    console.error("❌ Error during breakout scan:", error.message);
    console.error("   This could be due to:");
    console.error("   - Invalid access token");
    console.error("   - Market is closed");
    console.error("   - Network connectivity issues");
    console.error("   - API rate limiting");
  }
}

// ==================== REAL-TIME MONITORING ====================

async function startRealTimeMonitoring() {
  console.log("🔄 Starting real-time breakout monitoring...");
  
  // This would implement WebSocket connection for real-time monitoring
  // For now, we'll just run periodic scans
  setInterval(async () => {
    console.log("\n🔄 Running periodic breakout scan...");
    await scanBreakouts();
  }, 5 * 60 * 1000); // Every 5 minutes
}

// ==================== MAIN EXECUTION ====================

// Only run main execution if this file is executed directly
if (require.main === module) {
  (async () => {
    try {
      const args = process.argv.slice(2);
      const command = args[0] || 'scan';
      
      switch (command) {
        case 'scan':
          await scanBreakouts();
          break;
        case 'monitor':
          await startRealTimeMonitoring();
          break;
        case 'config':
          console.log("Current Configuration:");
          console.log(JSON.stringify(CONFIG, null, 2));
          break;
        default:
          console.log("Usage:");
          console.log("  node breakout_scanner.js scan     - Run one-time breakout scan");
          console.log("  node breakout_scanner.js monitor  - Start real-time monitoring");
          console.log("  node breakout_scanner.js config   - Show current configuration");
      }
    } catch (error) {
      console.error("An error occurred:", error);
    }
  })();
}

// ==================== MULTI-TIMEFRAME SCANNING ====================

async function scanBreakoutsMultiTimeframe(instruments, timeframes = ['1day', '1hour', '15minute']) {
  console.log("🚀 MULTI-TIMEFRAME BREAKOUT SCANNER STARTING...");
  console.log("=".repeat(80));
  console.log(`📊 Scanning ${instruments.length} instruments across ${timeframes.length} timeframes`);
  console.log(`⏱️  Timeframes: ${timeframes.join(', ')}`);
  console.log("=".repeat(80));
  
  const allResults = [];
  
  for (const timeframe of timeframes) {
    console.log(`\n🔄 Scanning ${timeframe} timeframe...`);
    
    // Temporarily modify config for this timeframe
    const originalInterval = CONFIG.CANDLE_INTERVAL;
    CONFIG.CANDLE_INTERVAL = timeframe;
    
    const timeframeResults = [];
    let processed = 0;
    
    // Process instruments in batches
    const batchSize = 5;
    for (let i = 0; i < instruments.length; i += batchSize) {
      const batch = instruments.slice(i, i + batchSize);
      
      const batchPromises = batch.map(async (instrument) => {
        const result = await analyzeInstrument(instrument.symbol, instrument.nseKey, timeframe);
        processed++;
        
        if (processed % 10 === 0) {
          console.log(`📈 Processed ${processed}/${instruments.length} instruments (${timeframe})...`);
        }
        
        return result;
      });
      
      const batchResults = await Promise.all(batchPromises);
      timeframeResults.push(...batchResults.filter(r => r !== null));
      
      // Rate limiting delay
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
    
    // Add timeframe info to results
    timeframeResults.forEach(result => {
      result.timeframe = timeframe;
      result.timeframeDescription = getCandleFrequency(timeframe);
    });
    
    allResults.push(...timeframeResults);
    
    // Restore original config
    CONFIG.CANDLE_INTERVAL = originalInterval;
    
    console.log(`✅ ${timeframe} scan complete: ${timeframeResults.length} opportunities found`);
  }
  
  // Sort by breakout score and timeframe priority
  allResults.sort((a, b) => {
    if (a.breakoutScore !== b.breakoutScore) {
      return b.breakoutScore - a.breakoutScore;
    }
    // Prioritize shorter timeframes for more immediate signals
    const timeframePriority = { '1minute': 1, '5minute': 2, '15minute': 3, '30minute': 4, '1hour': 5, '1day': 6 };
    return (timeframePriority[a.timeframe] || 7) - (timeframePriority[b.timeframe] || 7);
  });
  
  return allResults;
}

// ==================== MODULE EXPORTS ====================

module.exports = {
  scanBreakouts,
  scanBreakoutsMultiTimeframe,
  startRealTimeMonitoring,
  analyzeInstrument,
  CONFIG,
  // Utility functions
  calculateRSI,
  calculateMACD,
  calculateSMA,
  calculateEMA,
  detectPatterns,
  detectPriceBreakout,
  detectVolumeBreakout,
  findSupportResistanceLevels,
  getCandleFrequency,
  getTradingViewInterval
}; 