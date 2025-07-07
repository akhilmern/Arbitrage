/**
 * 🚀 BREAKOUT BACKTESTING SCANNER - Historical Performance Analysis
 * 
 * This script backtests the breakout detection algorithms on historical data
 * and provides detailed predictions for Monday trading with performance metrics.
 * 
 * Features:
 * - Historical performance analysis
 * - Success rate calculation
 * - Risk-reward analysis
 * - Monday trading predictions
 * - Detailed outcome tracking
 */

const fs = require('fs');
const path = require('path');
const UpstoxClient = require("upstox-js-sdk");

// Import configuration
const CONFIG = require('./config.js');

// Helper functions from the main scanner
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

function calculateSMA(data, period) {
  if (data.length < period) return null;
  const sum = data.slice(-period).reduce((a, b) => a + b, 0);
  return sum / period;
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

function calculateEMA(data, period) {
  if (data.length < period) return null;
  const multiplier = 2 / (period + 1);
  let ema = data[0];
  for (let i = 1; i < data.length; i++) {
    ema = (data[i] * multiplier) + (ema * (1 - multiplier));
  }
  return ema;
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

function mean(arr) {
  if (!arr || arr.length === 0) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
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
      if (priceDiff < 0.02) {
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
      if (priceDiff < 0.02) {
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

// Initialize Upstox client
function initializeUpstoxClient() {
  const defaultClient = UpstoxClient.ApiClient.instance;
  const OAUTH2 = defaultClient.authentications["OAUTH2"];
  OAUTH2.accessToken = CONFIG.ACCESS_TOKEN;
  return defaultClient;
}

// Fetch historical data
async function fetchHistoricalData(symbol, days = 60, interval = 'day') {
  return new Promise((resolve, reject) => {
    const apiInstance = new UpstoxClient.HistoryApi();
    const today = new Date();
    const startDate = new Date(today.getTime() - (days * 24 * 60 * 60 * 1000));
    apiInstance.getHistoricalCandleData1(
      symbol,
      interval,
      today.toISOString().split('T')[0],
      startDate.toISOString().split('T')[0],
      CONFIG.API_VERSION,
      (error, data, response) => {
        if (error) {
          reject(error);
        } else {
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

// Backtest a single instrument
async function backtestInstrument(symbol, instrumentKey, interval = 'day') {
  try {
    console.log(`🔍 Backtesting ${symbol} (${instrumentKey}) with ${interval} candles`);
    
    // Fetch historical data (60 days for backtesting)
    const historicalData = await fetchHistoricalData(instrumentKey, 60, interval);
    if (!historicalData || historicalData.length < 30) {
      console.log(`⚠️  Insufficient historical data for ${symbol}`);
      return null;
    }
    
    const backtestResults = [];
    
    // Test each day starting from day 30 (to have enough data for indicators)
    for (let i = 30; i < historicalData.length - 1; i++) {
      const testData = historicalData.slice(0, i + 1);
      const nextDay = historicalData[i + 1];
      
      // Extract OHLCV data
      const prices = testData.map(candle => parseFloat(candle.close));
      const volumes = testData.map(candle => parseInt(candle.volume));
      const highs = testData.map(candle => parseFloat(candle.high));
      const lows = testData.map(candle => parseFloat(candle.low));
      
      const currentPrice = prices[prices.length - 1];
      const currentVolume = volumes[volumes.length - 1];
      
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
      
      // Only record if we have significant breakout signals
      if (breakoutScore >= CONFIG.MIN_BREAKOUT_SCORE) {
        const breakoutDate = new Date(testData[testData.length - 1].date);
        const nextDayDate = new Date(nextDay.date);
        
        // Calculate outcome
        const entryPrice = currentPrice;
        const exitPrice = nextDay.close;
        const priceChange = ((exitPrice - entryPrice) / entryPrice) * 100;
        
        // Determine if it was a successful trade
        const isSuccessful = priceChange > 0.5; // 0.5% profit threshold
        const isStopLoss = priceChange < -2.0; // 2% stop loss
        
        const outcome = {
          date: breakoutDate.toISOString().split('T')[0],
          entryPrice: entryPrice,
          exitPrice: exitPrice,
          priceChange: priceChange,
          isSuccessful: isSuccessful,
          isStopLoss: isStopLoss,
          nextDayHigh: nextDay.high,
          nextDayLow: nextDay.low,
          nextDayVolume: nextDay.volume
        };
        
        backtestResults.push({
          symbol,
          instrumentKey,
          date: breakoutDate.toISOString().split('T')[0],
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
          outcome,
          candleInterval: interval,
          candleFrequency: getCandleFrequency(interval)
        });
      }
    }
    
    return backtestResults;
    
  } catch (error) {
    console.error(`❌ Error backtesting ${symbol}: ${error.message}`);
    return null;
  }
}

// Generate Monday trading predictions based on backtest results
function generateMondayPredictions(backtestResults) {
  const predictions = [];
  
  // Group results by symbol
  const symbolResults = {};
  backtestResults.forEach(result => {
    if (!symbolResults[result.symbol]) {
      symbolResults[result.symbol] = [];
    }
    symbolResults[result.symbol].push(result);
  });
  
  // Analyze each symbol
  Object.keys(symbolResults).forEach(symbol => {
    const results = symbolResults[symbol];
    
    // Calculate success rate
    const successfulTrades = results.filter(r => r.outcome.isSuccessful).length;
    const totalTrades = results.length;
    const successRate = totalTrades > 0 ? (successfulTrades / totalTrades) * 100 : 0;
    
    // Calculate average returns
    const avgReturn = results.reduce((sum, r) => sum + r.outcome.priceChange, 0) / totalTrades;
    
    // Calculate risk metrics
    const profitableTrades = results.filter(r => r.outcome.priceChange > 0);
    const lossTrades = results.filter(r => r.outcome.priceChange < 0);
    
    const avgProfit = profitableTrades.length > 0 ? 
      profitableTrades.reduce((sum, r) => sum + r.outcome.priceChange, 0) / profitableTrades.length : 0;
    
    const avgLoss = lossTrades.length > 0 ? 
      lossTrades.reduce((sum, r) => sum + r.outcome.priceChange, 0) / lossTrades.length : 0;
    
    const riskRewardRatio = avgLoss !== 0 ? Math.abs(avgProfit / avgLoss) : 0;
    
    // Get latest breakout signal
    const latestResult = results[results.length - 1];
    
    // Generate prediction confidence
    let confidence = 'LOW';
    if (successRate >= 70 && riskRewardRatio >= 2) confidence = 'HIGH';
    else if (successRate >= 50 && riskRewardRatio >= 1.5) confidence = 'MEDIUM';
    
    predictions.push({
      symbol: symbol,
      instrumentKey: latestResult.instrumentKey,
      confidence: confidence,
      successRate: successRate,
      totalTrades: totalTrades,
      successfulTrades: successfulTrades,
      avgReturn: avgReturn,
      avgProfit: avgProfit,
      avgLoss: avgLoss,
      riskRewardRatio: riskRewardRatio,
      latestBreakoutScore: latestResult.breakoutScore,
      latestSignals: latestResult.breakoutSignals,
      latestDate: latestResult.date,
      candleInterval: latestResult.candleInterval,
      candleFrequency: latestResult.candleFrequency,
      recommendation: generateRecommendation(successRate, riskRewardRatio, latestResult.breakoutScore),
      tradingViewUrl: `https://www.tradingview.com/chart/?symbol=NSE:${symbol}&interval=${getTradingViewInterval(latestResult.candleInterval)}`
    });
  });
  
  // Sort by confidence and success rate
  predictions.sort((a, b) => {
    const confidenceOrder = { 'HIGH': 3, 'MEDIUM': 2, 'LOW': 1 };
    if (confidenceOrder[a.confidence] !== confidenceOrder[b.confidence]) {
      return confidenceOrder[b.confidence] - confidenceOrder[a.confidence];
    }
    return b.successRate - a.successRate;
  });
  
  return predictions;
}

// Generate trading recommendation
function generateRecommendation(successRate, riskRewardRatio, breakoutScore) {
  if (successRate >= 70 && riskRewardRatio >= 2 && breakoutScore >= 70) {
    return 'STRONG_BUY';
  } else if (successRate >= 60 && riskRewardRatio >= 1.5 && breakoutScore >= 50) {
    return 'BUY';
  } else if (successRate >= 50 && riskRewardRatio >= 1.2 && breakoutScore >= 40) {
    return 'WATCH';
  } else {
    return 'AVOID';
  }
}

// Save backtest results
function saveBacktestResults(backtestResults, predictions) {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  
  // Save detailed backtest results
  const backtestFile = path.join(__dirname, `backtest_results_${timestamp}.json`);
  const backtestData = {
    timestamp: new Date().toISOString(),
    configuration: CONFIG,
    totalTrades: backtestResults.length,
    backtestResults: backtestResults
  };
  
  fs.writeFileSync(backtestFile, JSON.stringify(backtestData, null, 2));
  console.log(`💾 Backtest results saved to: ${backtestFile}`);
  
  // Save Monday predictions
  const predictionsFile = path.join(__dirname, `monday_predictions_${timestamp}.json`);
  const predictionsData = {
    timestamp: new Date().toISOString(),
    generatedFor: 'Monday Trading',
    totalPredictions: predictions.length,
    predictions: predictions
  };
  
  fs.writeFileSync(predictionsFile, JSON.stringify(predictionsData, null, 2));
  console.log(`📊 Monday predictions saved to: ${predictionsFile}`);
  
  // Save CSV for easy viewing
  const csvFile = path.join(__dirname, `monday_predictions_${timestamp}.csv`);
  let csvContent = 'Symbol,Confidence,SuccessRate,TotalTrades,SuccessfulTrades,AvgReturn,AvgProfit,AvgLoss,RiskRewardRatio,LatestScore,Recommendation,TradingViewURL\n';
  
  predictions.forEach(pred => {
    csvContent += `${pred.symbol},${pred.confidence},${pred.successRate.toFixed(2)},${pred.totalTrades},${pred.successfulTrades},${pred.avgReturn.toFixed(2)},${pred.avgProfit.toFixed(2)},${pred.avgLoss.toFixed(2)},${pred.riskRewardRatio.toFixed(2)},${pred.latestBreakoutScore},${pred.recommendation},${pred.tradingViewUrl}\n`;
  });
  
  fs.writeFileSync(csvFile, csvContent);
  console.log(`📈 CSV predictions saved to: ${csvFile}`);
  
  return { backtestFile, predictionsFile, csvFile };
}

// Display predictions
function displayPredictions(predictions) {
  console.log("\n" + "=".repeat(100));
  console.log("🎯 MONDAY TRADING PREDICTIONS - BASED ON HISTORICAL BACKTESTING");
  console.log("=".repeat(100));
  
  if (predictions.length === 0) {
    console.log("❌ No predictions generated. Insufficient historical data or no breakout signals found.");
    return;
  }
  
  predictions.forEach((pred, index) => {
    const confidenceEmoji = pred.confidence === 'HIGH' ? '🟢' : pred.confidence === 'MEDIUM' ? '🟡' : '🔴';
    const recommendationEmoji = pred.recommendation === 'STRONG_BUY' ? '🚀' : 
                               pred.recommendation === 'BUY' ? '📈' : 
                               pred.recommendation === 'WATCH' ? '👀' : '❌';
    
    console.log(`\n${index + 1}. ${pred.symbol} ${confidenceEmoji} ${recommendationEmoji}`);
    console.log("=".repeat(80));
    console.log(`📊 Confidence: ${pred.confidence}`);
    console.log(`🎯 Recommendation: ${pred.recommendation}`);
    console.log(`📈 Success Rate: ${pred.successRate.toFixed(1)}% (${pred.successfulTrades}/${pred.totalTrades} trades)`);
    console.log(`💰 Average Return: ${pred.avgReturn.toFixed(2)}%`);
    console.log(`📈 Average Profit: ${pred.avgProfit.toFixed(2)}%`);
    console.log(`📉 Average Loss: ${pred.avgLoss.toFixed(2)}%`);
    console.log(`⚖️  Risk-Reward Ratio: ${pred.riskRewardRatio.toFixed(2)}`);
    console.log(`🎯 Latest Breakout Score: ${pred.latestBreakoutScore}/100`);
    console.log(`⏱️  Timeframe: ${pred.candleFrequency}`);
    console.log(`📅 Latest Signal Date: ${pred.latestDate}`);
    console.log(`🔗 TradingView: ${pred.tradingViewUrl}`);
    
    console.log(`\n🚀 Latest Breakout Signals:`);
    pred.latestSignals.forEach(signal => {
      console.log(`   • ${signal.type}: ${signal.signal} (${signal.strength} pts)`);
    });
    
    console.log("\n" + "-".repeat(80));
  });
  
  // Summary statistics
  const highConfidence = predictions.filter(p => p.confidence === 'HIGH').length;
  const mediumConfidence = predictions.filter(p => p.confidence === 'MEDIUM').length;
  const lowConfidence = predictions.filter(p => p.confidence === 'LOW').length;
  
  const strongBuy = predictions.filter(p => p.recommendation === 'STRONG_BUY').length;
  const buy = predictions.filter(p => p.recommendation === 'BUY').length;
  const watch = predictions.filter(p => p.recommendation === 'WATCH').length;
  const avoid = predictions.filter(p => p.recommendation === 'AVOID').length;
  
  console.log(`\n📊 SUMMARY STATISTICS:`);
  console.log(`   High Confidence: ${highConfidence}`);
  console.log(`   Medium Confidence: ${mediumConfidence}`);
  console.log(`   Low Confidence: ${lowConfidence}`);
  console.log(`   Strong Buy: ${strongBuy}`);
  console.log(`   Buy: ${buy}`);
  console.log(`   Watch: ${watch}`);
  console.log(`   Avoid: ${avoid}`);
}

// Main backtesting function
async function runBacktest() {
  console.log("🚀 BREAKOUT BACKTESTING SCANNER STARTING...");
  console.log("=".repeat(100));
  console.log(`📊 Backtesting breakout detection algorithms on historical data`);
  console.log(`📅 Generating Monday trading predictions`);
  console.log(`⚙️  Configuration: ${JSON.stringify(CONFIG, null, 2)}`);
  console.log("=".repeat(100));
  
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
    
    // Take first 20 instruments for backtesting (to avoid rate limiting)
    const instrumentsToTest = fnoInstruments.slice(0, 20);
    console.log(`🔍 Backtesting ${instrumentsToTest.length} instruments...\n`);
    
    const allBacktestResults = [];
    let processed = 0;
    
    // Process instruments in batches
    const batchSize = 3;
    for (let i = 0; i < instrumentsToTest.length; i += batchSize) {
      const batch = instrumentsToTest.slice(i, i + batchSize);
      
      const batchPromises = batch.map(async (instrument) => {
        const result = await backtestInstrument(instrument.symbol, instrument.nseKey, CONFIG.CANDLE_INTERVAL || 'day');
        processed++;
        
        if (processed % 5 === 0) {
          console.log(`📈 Processed ${processed}/${instrumentsToTest.length} instruments...`);
        }
        
        return result;
      });
      
      const batchResults = await Promise.all(batchPromises);
      batchResults.forEach(result => {
        if (result && result.length > 0) {
          allBacktestResults.push(...result);
        }
      });
      
      // Rate limiting delay
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
    
    console.log(`\n✅ Backtesting complete! Found ${allBacktestResults.length} historical breakout signals.`);
    
    // Generate Monday predictions
    console.log(`\n🔮 Generating Monday trading predictions...`);
    const predictions = generateMondayPredictions(allBacktestResults);
    
    // Display predictions
    displayPredictions(predictions);
    
    // Save results
    const files = saveBacktestResults(allBacktestResults, predictions);
    
    console.log("\n" + "=".repeat(100));
    console.log("✅ BACKTESTING COMPLETE");
    console.log("=".repeat(100));
    console.log(`📊 Total instruments tested: ${instrumentsToTest.length}`);
    console.log(`🎯 Historical breakout signals found: ${allBacktestResults.length}`);
    console.log(`🔮 Monday predictions generated: ${predictions.length}`);
    console.log(`📁 Files generated: ${Object.keys(files).length} files`);
    console.log(`⏰ Timestamp: ${new Date().toLocaleString()}`);
    
    // Trading recommendations
    const strongBuyCount = predictions.filter(p => p.recommendation === 'STRONG_BUY').length;
    const buyCount = predictions.filter(p => p.recommendation === 'BUY').length;
    
    if (strongBuyCount > 0 || buyCount > 0) {
      console.log(`\n🎯 TRADING RECOMMENDATIONS FOR MONDAY:`);
      console.log(`   🚀 Strong Buy Opportunities: ${strongBuyCount}`);
      console.log(`   📈 Buy Opportunities: ${buyCount}`);
      console.log(`   📊 Check the generated CSV file for detailed analysis`);
    } else {
      console.log(`\n⚠️  NO STRONG TRADING OPPORTUNITIES FOUND`);
      console.log(`   Consider adjusting your breakout criteria or wait for better market conditions`);
    }
    
  } catch (error) {
    console.error("❌ Error during backtesting:", error.message);
    console.error("   This could be due to:");
    console.error("   - Invalid access token");
    console.error("   - Network connectivity issues");
    console.error("   - API rate limiting");
  }
}

// Run if called directly
if (require.main === module) {
  runBacktest();
}

module.exports = { runBacktest, backtestInstrument, generateMondayPredictions }; 
