/**
 * 🚀 DEMO BREAKOUT SCANNER - Sample Results Generator
 * 
 * This script generates sample breakout results to demonstrate the enhanced output format
 * and file generation capabilities without requiring API access.
 */

const fs = require('fs');
const path = require('path');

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

// Generate sample breakout results
function generateSampleResults() {
  const sampleInstruments = [
    {
      symbol: 'RELIANCE',
      instrumentKey: 'NSE_EQ|INE002A01018',
      currentPrice: 2515.40,
      currentVolume: 11117052,
      breakoutScore: 85,
      timeframe: '1day',
      timeframeDescription: '1 Day'
    },
    {
      symbol: 'TCS',
      instrumentKey: 'NSE_EQ|INE467B01029',
      currentPrice: 3895.75,
      currentVolume: 5234567,
      breakoutScore: 78,
      timeframe: '1hour',
      timeframeDescription: '1 Hour'
    },
    {
      symbol: 'INFY',
      instrumentKey: 'NSE_EQ|INE009A01021',
      currentPrice: 1456.80,
      currentVolume: 8765432,
      breakoutScore: 72,
      timeframe: '15minute',
      timeframeDescription: '15 Minutes'
    },
    {
      symbol: 'HDFCBANK',
      instrumentKey: 'NSE_EQ|INE040A01034',
      currentPrice: 1678.90,
      currentVolume: 6543210,
      breakoutScore: 68,
      timeframe: '1day',
      timeframeDescription: '1 Day'
    },
    {
      symbol: 'ICICIBANK',
      instrumentKey: 'NSE_EQ|INE090A01021',
      currentPrice: 987.65,
      currentVolume: 9876543,
      breakoutScore: 65,
      timeframe: '1hour',
      timeframeDescription: '1 Hour'
    }
  ];

  return sampleInstruments.map((instrument, index) => {
    const breakoutDate = new Date();
    const tradingViewDate = breakoutDate.toISOString().split('T')[0];
    const tradingViewTime = breakoutDate.toTimeString().split(' ')[0];
    
    // Generate sample candle data
    const basePrice = instrument.currentPrice;
    const open = basePrice - (Math.random() * 20);
    const high = basePrice + (Math.random() * 15);
    const low = open - (Math.random() * 10);
    const close = basePrice;
    const volume = instrument.currentVolume;
    
    const bodySize = Math.abs(close - open);
    const upperShadow = high - Math.max(open, close);
    const lowerShadow = Math.min(open, close) - low;
    const isBullish = close > open;
    const isBearish = close < open;
    const isDoji = Math.abs(close - open) < (high - low) * 0.1;

    // Generate sample breakout signals
    const breakoutSignals = [
      {
        type: 'PRICE_BREAKOUT',
        signal: 'RESISTANCE_BREAKOUT',
        strength: 30
      },
      {
        type: 'VOLUME_BREAKOUT',
        signal: 'HIGH_VOLUME',
        strength: 25
      },
      {
        type: 'RSI_SIGNAL',
        signal: 'OVERSOLD_BOUNCE',
        strength: 15
      },
      {
        type: 'MACD_SIGNAL',
        signal: 'BULLISH_CROSSOVER',
        strength: 10
      },
      {
        type: 'MA_SIGNAL',
        signal: 'BULLISH_ALIGNMENT',
        strength: 10
      }
    ];

    // Generate sample technical indicators
    const technicalIndicators = {
      rsi: 45.23 + (Math.random() * 20),
      macd: {
        macd: 12.5 + (Math.random() * 5),
        signal: 10.2 + (Math.random() * 3),
        histogram: 2.3 + (Math.random() * 2)
      },
      sma20: basePrice - (Math.random() * 50),
      sma50: basePrice - (Math.random() * 100),
      avgVolume: volume * 0.8
    };

    // Generate sample levels
    const levels = {
      resistance: basePrice + (Math.random() * 30),
      support: basePrice - (Math.random() * 30)
    };

    // Generate sample patterns
    const patterns = [
      {
        type: 'ASCENDING_TRIANGLE',
        confidence: 0.8,
        resistance: levels.resistance
      }
    ];

    return {
      symbol: instrument.symbol,
      instrumentKey: instrument.instrumentKey,
      currentPrice: instrument.currentPrice,
      currentVolume: instrument.currentVolume,
      breakoutScore: instrument.breakoutScore,
      timeframe: instrument.timeframe,
      timeframeDescription: instrument.timeframeDescription,
      breakoutSignals,
      technicalIndicators,
      levels,
      patterns,
      // Enhanced breakout information for TradingView
      breakoutDetails: {
        date: tradingViewDate,
        time: tradingViewTime,
        dateTime: breakoutDate.toISOString(),
        candleInterval: instrument.timeframe,
        candleFrequency: getCandleFrequency(instrument.timeframe),
        breakoutCandle: {
          open: open,
          high: high,
          low: low,
          close: close,
          volume: volume,
          bodySize: bodySize,
          upperShadow: upperShadow,
          lowerShadow: lowerShadow,
          isBullish: isBullish,
          isBearish: isBearish,
          isDoji: isDoji
        },
        tradingViewFormat: {
          date: tradingViewDate,
          time: tradingViewTime,
          interval: instrument.timeframe,
          symbol: instrument.symbol,
          chartUrl: `https://www.tradingview.com/chart/?symbol=NSE:${instrument.symbol}&interval=${getTradingViewInterval(instrument.timeframe)}`
        }
      },
      timestamp: new Date().toISOString()
    };
  });
}

// Display results in the same format as the main scanner
function displayResults(results) {
  console.log("\n" + "=".repeat(80));
  console.log("🎯 DEMO BREAKOUT OPPORTUNITIES FOUND");
  console.log("=".repeat(80));
  
  results.forEach((result, index) => {
    console.log(`\n${index + 1}. ${result.symbol} (Score: ${result.breakoutScore}) - ${result.timeframeDescription}`);
    console.log("=".repeat(80));
    console.log(`💰 Current Price: ₹${result.currentPrice}`);
    console.log(`📊 Volume: ${result.currentVolume.toLocaleString()}`);
    console.log(`📈 Breakout Score: ${result.breakoutScore}/100`);
    console.log(`⏱️  Timeframe: ${result.timeframeDescription} (${result.timeframe})`);
    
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
    
    // TradingView integration
    console.log(`\n📈 TRADINGVIEW INTEGRATION:`);
    console.log(`   🔗 Chart URL: ${result.breakoutDetails.tradingViewFormat.chartUrl}`);
    console.log(`   📋 Symbol: ${result.breakoutDetails.tradingViewFormat.symbol}`);
    console.log(`   ⏱️  Interval: ${result.breakoutDetails.tradingViewFormat.interval}`);
    console.log(`   📅 Date: ${result.breakoutDetails.tradingViewFormat.date}`);
    console.log(`   🕒 Time: ${result.breakoutDetails.tradingViewFormat.time}`);
    
    console.log(`\n🚀 BREAKOUT SIGNALS:`);
    result.breakoutSignals.forEach(signal => {
      console.log(`   • ${signal.type}: ${signal.signal} (${signal.strength} pts)`);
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
    
    console.log("\n" + "-".repeat(80));
  });
}

// Save results to file
function saveResults(results) {
  if (CONFIG.SAVE_RESULTS && results.length > 0) {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const outputFile = path.join(__dirname, `demo_breakout_results_${timestamp}.json`);
    
    const outputData = {
      timestamp: new Date().toISOString(),
      configuration: CONFIG,
      totalInstrumentsScanned: 5,
      opportunitiesFound: results.length,
      demoMode: true,
      results: results
    };
    
    fs.writeFileSync(outputFile, JSON.stringify(outputData, null, 2));
    console.log(`\n💾 Demo results saved to: ${outputFile}`);
    
    // Also save a CSV file for easy viewing
    const csvFile = path.join(__dirname, `demo_breakout_results_${timestamp}.csv`);
    let csvContent = 'Symbol,Score,Price,Volume,Date,Time,Timeframe,CandleType,ChartURL\n';
    
    results.forEach(result => {
      const candle = result.breakoutDetails.breakoutCandle;
      const candleType = candle.isBullish ? 'BULLISH' : candle.isBearish ? 'BEARISH' : 'DOJI';
      csvContent += `${result.symbol},${result.breakoutScore},${result.currentPrice},${result.currentVolume},${result.breakoutDetails.date},${result.breakoutDetails.time},${result.timeframeDescription},${candleType},${result.breakoutDetails.tradingViewFormat.chartUrl}\n`;
    });
    
    fs.writeFileSync(csvFile, csvContent);
    console.log(`📊 CSV results saved to: ${csvFile}`);
  }
}

// Main demo function
async function runDemo() {
  console.log("🚀 DEMO BREAKOUT SCANNER STARTING...");
  console.log("=".repeat(80));
  console.log(`📊 Generating sample breakout opportunities`);
  console.log(`⚙️  Configuration: ${JSON.stringify(CONFIG, null, 2)}`);
  console.log("=".repeat(80));
  
  try {
    // Generate sample results
    const results = generateSampleResults();
    
    // Display results
    displayResults(results);
    
    // Save results
    saveResults(results);
    
    console.log("\n" + "=".repeat(80));
    console.log("✅ DEMO SCAN COMPLETE");
    console.log("=".repeat(80));
    console.log(`📊 Total instruments scanned: 5`);
    console.log(`🎯 Breakout opportunities found: ${results.length}`);
    console.log(`⏰ Timestamp: ${new Date().toLocaleString()}`);
    console.log(`📁 Files generated: JSON and CSV formats`);
    
  } catch (error) {
    console.error("❌ Error during demo scan:", error.message);
  }
}

// Run if called directly
if (require.main === module) {
  runDemo();
}

module.exports = { runDemo, generateSampleResults }; 