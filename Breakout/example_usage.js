/**
 * Example Usage of Breakout Scanner
 * 
 * This file demonstrates various ways to use the breakout scanner
 * for different trading scenarios and market conditions.
 */

const fs = require('fs');
const path = require('path');

// Import the breakout scanner
const BreakoutScanner = require('./breakout_scanner.js');

// Import configuration
const CONFIG = require('./config.js');

// Global variable to store instruments to scan
let INSTRUMENTS_TO_SCAN = [];

/**
 * Example 1: Basic Breakout Scan
 * Scans all FNO instruments for breakout opportunities
 */
async function basicBreakoutScan() {
  console.log("🔍 Example 1: Basic Breakout Scan");
  console.log("=".repeat(50));
  
  try {
    // Load FNO instruments
    const fnoInstrumentsPath = path.join(__dirname, 'FNO_Instruments.json');
    const fnoInstruments = JSON.parse(fs.readFileSync(fnoInstrumentsPath, 'utf8'));
    
    // Take first 50 instruments for demo
    const instrumentsToScan = fnoInstruments.slice(0, CONFIG.MAX_INSTRUMENTS_TO_SCAN || 50);
    
    // Run the scanner with default settings
    await customBreakoutScan(instrumentsToScan);
  } catch (error) {
    console.error("Error in basic scan:", error.message);
  }
}

/**
 * Example 2: Conservative Breakout Scan
 * Uses stricter parameters for higher quality signals
 */
async function conservativeBreakoutScan() {
  console.log("🔍 Example 2: Conservative Breakout Scan");
  console.log("=".repeat(50));
  
  try {
    // Load FNO instruments
    const fnoInstrumentsPath = path.join(__dirname, 'FNO_Instruments.json');
    const fnoInstruments = JSON.parse(fs.readFileSync(fnoInstrumentsPath, 'utf8'));
    
    // Take first 50 instruments for demo
    const instrumentsToScan = fnoInstruments.slice(0, CONFIG.MAX_INSTRUMENTS_TO_SCAN || 50);
    
    // Create a conservative configuration
    const conservativeConfig = {
      ...CONFIG,
      BREAKOUT_THRESHOLD_PERCENT: 2.0, // Higher threshold
      VOLUME_SPIKE_THRESHOLD: 3.0, // Higher volume requirement
      MIN_BREAKOUT_SCORE: 50, // Higher minimum score
      MIN_LIQUIDITY_VOLUME: 500000, // Higher liquidity requirement
      RSI_OVERBOUGHT: 75, // More conservative RSI levels
      RSI_OVERSOLD: 25
    };
    
    // Temporarily update the global CONFIG for this scan
    const originalConfig = { ...CONFIG };
    Object.assign(CONFIG, conservativeConfig);
    
    await customBreakoutScan(instrumentsToScan);
    
    // Restore original config
    Object.assign(CONFIG, originalConfig);
    
  } catch (error) {
    console.error("Error in conservative scan:", error.message);
  }
}

/**
 * Example 3: Aggressive Breakout Scan
 * Uses looser parameters to catch more opportunities
 */
async function aggressiveBreakoutScan() {
  console.log("🔍 Example 3: Aggressive Breakout Scan");
  console.log("=".repeat(50));
  
  try {
    // Load FNO instruments
    const fnoInstrumentsPath = path.join(__dirname, 'FNO_Instruments.json');
    const fnoInstruments = JSON.parse(fs.readFileSync(fnoInstrumentsPath, 'utf8'));
    
    // Take first 50 instruments for demo
    const instrumentsToScan = fnoInstruments.slice(0, CONFIG.MAX_INSTRUMENTS_TO_SCAN || 50);
    
    // Create an aggressive configuration
    const aggressiveConfig = {
      ...CONFIG,
      BREAKOUT_THRESHOLD_PERCENT: 1.0, // Lower threshold
      VOLUME_SPIKE_THRESHOLD: 1.5, // Lower volume requirement
      MIN_BREAKOUT_SCORE: 20, // Lower minimum score
      MIN_LIQUIDITY_VOLUME: 50000, // Lower liquidity requirement
      RSI_OVERBOUGHT: 65, // Less conservative RSI levels
      RSI_OVERSOLD: 35
    };
    
    // Temporarily update the global CONFIG for this scan
    const originalConfig = { ...CONFIG };
    Object.assign(CONFIG, aggressiveConfig);
    
    await customBreakoutScan(instrumentsToScan);
    
    // Restore original config
    Object.assign(CONFIG, originalConfig);
    
  } catch (error) {
    console.error("Error in aggressive scan:", error.message);
  }
}

/**
 * Custom breakout scan function that can work with filtered instruments
 */
async function customBreakoutScan(instruments) {
  console.log("🚀 CUSTOM BREAKOUT SCANNER STARTING...");
  console.log("=".repeat(80));
  console.log(`📊 Scanning ${instruments.length} instruments for breakout opportunities`);
  console.log("=".repeat(80));
  
  try {
    const results = [];
    let processed = 0;
    
    // Process instruments in batches to avoid rate limiting
    const batchSize = CONFIG.BATCH_SIZE || 5;
    for (let i = 0; i < instruments.length; i += batchSize) {
      const batch = instruments.slice(i, i + batchSize);
      
      const batchPromises = batch.map(async (instrument) => {
        const result = await BreakoutScanner.analyzeInstrument(instrument.symbol, instrument.nseKey);
        processed++;
        
        if (processed % 10 === 0) {
          console.log(`📈 Processed ${processed}/${instruments.length} instruments...`);
        }
        
        return result;
      });
      
      const batchResults = await Promise.all(batchPromises);
      results.push(...batchResults.filter(r => r !== null));
      
      // Rate limiting delay
      await new Promise(resolve => setTimeout(resolve, CONFIG.BATCH_DELAY || 1000));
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
      const topResults = results.slice(0, CONFIG.MAX_RESULTS || 20);
      
      topResults.forEach((result, index) => {
        console.log(`\n${index + 1}. ${result.symbol} (Score: ${result.breakoutScore})`);
        console.log("=".repeat(80));
        console.log(`💰 Current Price: ₹${result.currentPrice}`);
        console.log(`📊 Volume: ${result.currentVolume.toLocaleString()}`);
        console.log(`📈 Breakout Score: ${result.breakoutScore}/100`);
        
        // Enhanced breakout timing information
        if (result.breakoutDetails) {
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
        }
        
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
      });
    }
    
    console.log("\n" + "=".repeat(80));
    console.log("✅ SCAN COMPLETE");
    console.log("=".repeat(80));
    console.log(`📊 Total instruments scanned: ${instruments.length}`);
    console.log(`🎯 Breakout opportunities found: ${results.length}`);
    console.log(`⏰ Timestamp: ${new Date().toLocaleString()}`);
    
  } catch (error) {
    console.error("❌ Error during custom breakout scan:", error.message);
  }
}

/**
 * Example 4: Sector-Specific Scan
 * Focuses on specific sectors like Banking or IT
 */
async function sectorSpecificScan() {
  console.log("🔍 Example 4: Banking Sector Breakout Scan");
  console.log("=".repeat(50));
  
  try {
    // Load FNO instruments
    const fnoInstrumentsPath = path.join(__dirname, 'FNO_Instruments.json');
    const fnoInstruments = JSON.parse(fs.readFileSync(fnoInstrumentsPath, 'utf8'));
    
    // Filter for banking stocks (you would need to add sector information)
    const bankingStocks = fnoInstruments.filter(instrument => 
      ['SBIN', 'HDFCBANK', 'ICICIBANK', 'AXISBANK', 'KOTAKBANK', 'PNB', 'CANBK', 'BANKBARODA']
      .includes(instrument.symbol)
    );
    
    console.log(`📊 Scanning ${bankingStocks.length} banking stocks for breakouts...`);
    
    // Create a custom scan function for banking stocks
    await customBreakoutScan(bankingStocks);
    
  } catch (error) {
    console.error("Error in sector scan:", error.message);
  }
}

/**
 * Example 5: Real-Time Monitoring
 * Continuously monitors for breakout opportunities
 */
async function realTimeMonitoring() {
  console.log("🔍 Example 5: Real-Time Breakout Monitoring");
  console.log("=".repeat(50));
  console.log("⚠️  This will run continuously. Press Ctrl+C to stop.");
  
  try {
    // Load FNO instruments
    const fnoInstrumentsPath = path.join(__dirname, 'FNO_Instruments.json');
    const fnoInstruments = JSON.parse(fs.readFileSync(fnoInstrumentsPath, 'utf8'));
    
    // Take first 50 instruments for demo
    const instrumentsToScan = fnoInstruments.slice(0, CONFIG.MAX_INSTRUMENTS_TO_SCAN || 50);
    
    // Start real-time monitoring
    setInterval(async () => {
      console.log("\n🔄 Running periodic breakout scan...");
      await customBreakoutScan(instrumentsToScan);
    }, CONFIG.MONITORING_INTERVAL || 5 * 60 * 1000); // Every 5 minutes
    
    // Run initial scan
    await customBreakoutScan(instrumentsToScan);
    
  } catch (error) {
    console.error("Error in real-time monitoring:", error.message);
  }
}

/**
 * Example 6: Custom Pattern Detection
 * Focuses on specific technical patterns
 */
async function customPatternScan() {
  console.log("🔍 Example 6: Custom Pattern Detection");
  console.log("=".repeat(50));
  
  try {
    // Load FNO instruments
    const fnoInstrumentsPath = path.join(__dirname, 'FNO_Instruments.json');
    const fnoInstruments = JSON.parse(fs.readFileSync(fnoInstrumentsPath, 'utf8'));
    
    // Take first 50 instruments for demo
    const instrumentsToScan = fnoInstruments.slice(0, CONFIG.MAX_INSTRUMENTS_TO_SCAN || 50);
    
    // Modify configuration to focus on patterns
    const patternConfig = {
      ...CONFIG,
      SCORE_WEIGHTS: {
        PRICE_BREAKOUT: 20,
        VOLUME_BREAKOUT: 20,
        RSI_SIGNAL: 10,
        MACD_SIGNAL: 10,
        MA_SIGNAL: 10,
        PATTERN_SIGNAL: 30 // Higher weight for patterns
      },
      PATTERNS: {
        DOUBLE_TOP: { ENABLED: true },
        DOUBLE_BOTTOM: { ENABLED: true },
        ASCENDING_TRIANGLE: { ENABLED: true },
        DESCENDING_TRIANGLE: { ENABLED: true },
        FLAG_PATTERN: { ENABLED: true }
      }
    };
    
    // Temporarily update the global CONFIG for this scan
    const originalConfig = { ...CONFIG };
    Object.assign(CONFIG, patternConfig);
    
    await customBreakoutScan(instrumentsToScan);
    
    // Restore original config
    Object.assign(CONFIG, originalConfig);
    
  } catch (error) {
    console.error("Error in pattern scan:", error.message);
  }
}

/**
 * Example 7: Volume-Based Scan
 * Focuses on volume breakouts with price confirmation
 */
async function volumeBasedScan() {
  console.log("🔍 Example 7: Volume-Based Breakout Scan");
  console.log("=".repeat(50));
  
  try {
    // Load FNO instruments
    const fnoInstrumentsPath = path.join(__dirname, 'FNO_Instruments.json');
    const fnoInstruments = JSON.parse(fs.readFileSync(fnoInstrumentsPath, 'utf8'));
    
    // Take first 50 instruments for demo
    const instrumentsToScan = fnoInstruments.slice(0, CONFIG.MAX_INSTRUMENTS_TO_SCAN || 50);
    
    const volumeConfig = {
      ...CONFIG,
      SCORE_WEIGHTS: {
        PRICE_BREAKOUT: 20,
        VOLUME_BREAKOUT: 40, // Higher weight for volume
        RSI_SIGNAL: 10,
        MACD_SIGNAL: 10,
        MA_SIGNAL: 10,
        PATTERN_SIGNAL: 10
      },
      VOLUME_SPIKE_THRESHOLD: 2.5, // Higher volume requirement
      VOLUME_AVERAGE_DAYS: 15 // Longer period for volume average
    };
    
    // Temporarily update the global CONFIG for this scan
    const originalConfig = { ...CONFIG };
    Object.assign(CONFIG, volumeConfig);
    
    await customBreakoutScan(instrumentsToScan);
    
    // Restore original config
    Object.assign(CONFIG, originalConfig);
    
  } catch (error) {
    console.error("Error in volume scan:", error.message);
  }
}

/**
 * Example 8: Momentum-Based Scan
 * Focuses on RSI and MACD momentum signals
 */
async function momentumBasedScan() {
  console.log("🔍 Example 8: Momentum-Based Breakout Scan");
  console.log("=".repeat(50));
  
  try {
    // Load FNO instruments
    const fnoInstrumentsPath = path.join(__dirname, 'FNO_Instruments.json');
    const fnoInstruments = JSON.parse(fs.readFileSync(fnoInstrumentsPath, 'utf8'));
    
    // Take first 50 instruments for demo
    const instrumentsToScan = fnoInstruments.slice(0, CONFIG.MAX_INSTRUMENTS_TO_SCAN || 50);
    
    const momentumConfig = {
      ...CONFIG,
      SCORE_WEIGHTS: {
        PRICE_BREAKOUT: 20,
        VOLUME_BREAKOUT: 15,
        RSI_SIGNAL: 25, // Higher weight for RSI
        MACD_SIGNAL: 25, // Higher weight for MACD
        MA_SIGNAL: 10,
        PATTERN_SIGNAL: 5
      },
      RSI_PERIOD: 10, // Shorter RSI period for faster signals
      MACD_FAST: 8, // Faster MACD settings
      MACD_SLOW: 21,
      MACD_SIGNAL: 5
    };
    
    // Temporarily update the global CONFIG for this scan
    const originalConfig = { ...CONFIG };
    Object.assign(CONFIG, momentumConfig);
    
    await customBreakoutScan(instrumentsToScan);
    
    // Restore original config
    Object.assign(CONFIG, originalConfig);
    
  } catch (error) {
    console.error("Error in momentum scan:", error.message);
  }
}

/**
 * Example 9: High-Volatility Scan
 * Focuses on stocks with high volatility for swing trading
 */
async function highVolatilityScan() {
  console.log("🔍 Example 9: High-Volatility Breakout Scan");
  console.log("=".repeat(50));
  
  try {
    // Load FNO instruments
    const fnoInstrumentsPath = path.join(__dirname, 'FNO_Instruments.json');
    const fnoInstruments = JSON.parse(fs.readFileSync(fnoInstrumentsPath, 'utf8'));
    
    // Take first 50 instruments for demo
    const instrumentsToScan = fnoInstruments.slice(0, CONFIG.MAX_INSTRUMENTS_TO_SCAN || 50);
    
    const volatilityConfig = {
      ...CONFIG,
      MIN_VOLATILITY: 0.05, // Minimum 5% daily volatility
      MAX_VOLATILITY: 0.20, // Maximum 20% daily volatility
      BREAKOUT_THRESHOLD_PERCENT: 2.0, // Higher threshold for volatile stocks
      MIN_BREAKOUT_SCORE: 40 // Higher score requirement
    };
    
    // Temporarily update the global CONFIG for this scan
    const originalConfig = { ...CONFIG };
    Object.assign(CONFIG, volatilityConfig);
    
    await customBreakoutScan(instrumentsToScan);
    
    // Restore original config
    Object.assign(CONFIG, originalConfig);
    
  } catch (error) {
    console.error("Error in volatility scan:", error.message);
  }
}

/**
 * Example 10: Low-Volatility Scan
 * Focuses on stable stocks for conservative trading
 */
async function lowVolatilityScan() {
  console.log("🔍 Example 10: Low-Volatility Breakout Scan");
  console.log("=".repeat(50));
  
  try {
    // Load FNO instruments
    const fnoInstrumentsPath = path.join(__dirname, 'FNO_Instruments.json');
    const fnoInstruments = JSON.parse(fs.readFileSync(fnoInstrumentsPath, 'utf8'));
    
    // Take first 50 instruments for demo
    const instrumentsToScan = fnoInstruments.slice(0, CONFIG.MAX_INSTRUMENTS_TO_SCAN || 50);
    
    const lowVolatilityConfig = {
      ...CONFIG,
      MIN_VOLATILITY: 0.01, // Minimum 1% daily volatility
      MAX_VOLATILITY: 0.05, // Maximum 5% daily volatility
      BREAKOUT_THRESHOLD_PERCENT: 1.0, // Lower threshold for stable stocks
      MIN_LIQUIDITY_VOLUME: 200000, // Higher liquidity requirement
      MIN_PRICE: 100 // Higher minimum price for stable stocks
    };
    
    // Temporarily update the global CONFIG for this scan
    const originalConfig = { ...CONFIG };
    Object.assign(CONFIG, lowVolatilityConfig);
    
    await customBreakoutScan(instrumentsToScan);
    
    // Restore original config
    Object.assign(CONFIG, originalConfig);
    
  } catch (error) {
    console.error("Error in low volatility scan:", error.message);
  }
}

/**
 * Example 11: Multi-Timeframe Breakout Scan
 * Scans across multiple timeframes to find the strongest signals
 */
async function multiTimeframeScan() {
  console.log("🔍 Example 11: Multi-Timeframe Breakout Scan");
  console.log("=".repeat(50));
  
  try {
    // Load FNO instruments
    const fnoInstrumentsPath = path.join(__dirname, 'FNO_Instruments.json');
    const fnoInstruments = JSON.parse(fs.readFileSync(fnoInstrumentsPath, 'utf8'));
    
    // Take first 30 instruments for demo (multi-timeframe is more intensive)
    const instrumentsToScan = fnoInstruments.slice(0, 30);
    
    // Define timeframes to scan
    const timeframes = ['1day', '1hour', '15minute'];
    
    console.log("🚀 Starting multi-timeframe breakout scan...");
    console.log(`📊 Scanning ${instrumentsToScan.length} instruments across ${timeframes.length} timeframes`);
    console.log(`⏱️  Timeframes: ${timeframes.join(', ')}`);
    
    // Run multi-timeframe scan
    const results = await BreakoutScanner.scanBreakoutsMultiTimeframe(instrumentsToScan, timeframes);
    
    // Display results
    console.log("\n" + "=".repeat(80));
    console.log("🎯 MULTI-TIMEFRAME BREAKOUT OPPORTUNITIES FOUND");
    console.log("=".repeat(80));
    
    if (results.length === 0) {
      console.log("❌ No breakout opportunities found across all timeframes.");
    } else {
      const topResults = results.slice(0, CONFIG.MAX_RESULTS || 20);
      
      topResults.forEach((result, index) => {
        console.log(`\n${index + 1}. ${result.symbol} (Score: ${result.breakoutScore}) - ${result.timeframeDescription}`);
        console.log("=".repeat(80));
        console.log(`💰 Current Price: ₹${result.currentPrice}`);
        console.log(`📊 Volume: ${result.currentVolume.toLocaleString()}`);
        console.log(`📈 Breakout Score: ${result.breakoutScore}/100`);
        console.log(`⏱️  Timeframe: ${result.timeframeDescription} (${result.timeframe})`);
        
        // Enhanced breakout timing information
        if (result.breakoutDetails) {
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
        }
        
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
    
    console.log(`\n📊 SUMMARY:`);
    console.log(`   Total opportunities found: ${results.length}`);
    console.log(`   Timeframes scanned: ${timeframes.join(', ')}`);
    console.log(`   Instruments scanned: ${instrumentsToScan.length}`);
    
  } catch (error) {
    console.error("Error in multi-timeframe scan:", error.message);
  }
}

/**
 * Main function to run examples
 */
async function runExamples() {
  console.log("🚀 BREAKOUT SCANNER EXAMPLES");
  console.log("=".repeat(80));
  console.log("Choose an example to run:");
  console.log("1. Basic Breakout Scan");
  console.log("2. Conservative Breakout Scan");
  console.log("3. Aggressive Breakout Scan");
  console.log("4. Banking Sector Scan");
  console.log("5. Real-Time Monitoring");
  console.log("6. Custom Pattern Detection");
  console.log("7. Volume-Based Scan");
  console.log("8. Momentum-Based Scan");
  console.log("9. High-Volatility Scan");
  console.log("10. Low-Volatility Scan");
  console.log("11. Multi-Timeframe Scan (NEW!)");
  console.log("=".repeat(80));
  
  // Get command line argument
  const exampleNumber = process.argv[2] || '1';
  
  const examples = {
    '1': basicBreakoutScan,
    '2': conservativeBreakoutScan,
    '3': aggressiveBreakoutScan,
    '4': sectorSpecificScan,
    '5': realTimeMonitoring,
    '6': customPatternScan,
    '7': volumeBasedScan,
    '8': momentumBasedScan,
    '9': highVolatilityScan,
    '10': lowVolatilityScan,
    '11': multiTimeframeScan
  };
  
  const selectedExample = examples[exampleNumber];
  
  if (selectedExample) {
    await selectedExample();
  } else {
    console.log("❌ Invalid example number. Please choose 1-11.");
    console.log("Usage: node example_usage.js [1-11]");
  }
}

// Run the examples if this file is executed directly
if (require.main === module) {
  runExamples().catch(console.error);
}

module.exports = {
  basicBreakoutScan,
  conservativeBreakoutScan,
  aggressiveBreakoutScan,
  sectorSpecificScan,
  realTimeMonitoring,
  customPatternScan,
  volumeBasedScan,
  momentumBasedScan,
  highVolatilityScan,
  lowVolatilityScan,
  multiTimeframeScan
}; 