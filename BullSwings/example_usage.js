/**
 * 📚 BULLSWINGS BOT - EXAMPLE USAGE
 * 
 * Demonstrates different ways to use the BullSwings algo trading bot
 * Run these examples to understand how the bot works
 */

const BullSwingsBot = require('./bullswings_bot.js');
const TechnicalIndicators = require('./indicators.js');
const Scanner = require('./scanner.js');
const DataManager = require('./data_manager.js');
const TradingEngine = require('./trading_engine.js');

/**
 * Example 1: Basic Bot Usage
 */
async function exampleBasicUsage() {
  console.log('🚀 Example 1: Basic Bot Usage');
  console.log('='.repeat(50));
  
  const bot = new BullSwingsBot();
  
  try {
    // Initialize the bot
    await bot.initialize();
    
    // Run a single scan
    const signals = await bot.runSingleScan();
    console.log(`Found ${signals.length} signals`);
    
    // Display performance
    bot.tradingEngine.displayPerformance();
    
    // Stop the bot
    await bot.stop();
    
  } catch (error) {
    console.error('Error:', error.message);
  }
}

/**
 * Example 2: Custom Strategy Parameters
 */
async function exampleCustomStrategy() {
  console.log('\n🔧 Example 2: Custom Strategy Parameters');
  console.log('='.repeat(50));
  
  // Create indicators with custom parameters
  const indicators = new TechnicalIndicators();
  
  // Create sample data
  const sampleCandles = [];
  let price = 100;
  
  for (let i = 0; i < 100; i++) {
    const change = (Math.random() - 0.5) * 4; // ±2% change
    const newPrice = price * (1 + change / 100);
    const volume = Math.floor(100000 + Math.random() * 100000);
    
    sampleCandles.push({
      timestamp: new Date(Date.now() - (100 - i) * 5 * 60 * 1000),
      open: price,
      high: Math.max(price, newPrice),
      low: Math.min(price, newPrice),
      close: newPrice,
      volume: volume
    });
    
    price = newPrice;
  }
  
  // Calculate indicators
  const results = indicators.calculateAllIndicators(sampleCandles);
  
  if (results) {
    console.log('📊 Technical Analysis Results:');
    console.log(`   Current Price: ₹${results.candles[results.candles.length - 1].close.toFixed(2)}`);
    console.log(`   RSI: ${results.rsi?.toFixed(2) || 'N/A'}`);
    console.log(`   ATR: ${results.atr?.toFixed(2) || 'N/A'}`);
    console.log(`   Supertrend: ${results.supertrend?.toFixed(2) || 'N/A'}`);
    console.log(`   Direction: ${results.direction === 1 ? 'Bullish' : results.direction === -1 ? 'Bearish' : 'N/A'}`);
    console.log(`   Volume Spike: ${results.volumeSpike ? 'Yes' : 'No'}`);
    console.log(`   Bullish Candle: ${results.bullishCandle ? 'Yes' : 'No'}`);
    
    // Generate signal
    const signal = indicators.generateSignal(results);
    console.log('\n📈 Signal Analysis:');
    console.log(`   Signal Strength: ${signal.signalStrength.toFixed(1)}/100`);
    console.log(`   Entry Condition: ${signal.entryCondition ? 'YES' : 'NO'}`);
    console.log(`   Supertrend Flip: ${signal.supertrendFlip ? 'YES' : 'NO'}`);
    console.log(`   RSI OK: ${signal.rsiOK ? 'YES' : 'NO'}`);
    console.log(`   Volume OK: ${signal.volumeOK ? 'YES' : 'NO'}`);
    console.log(`   Bullish Override: ${signal.bullishOverride ? 'YES' : 'NO'}`);
  }
}

/**
 * Example 3: Trading Engine Usage
 */
async function exampleTradingEngine() {
  console.log('\n💰 Example 3: Trading Engine Usage');
  console.log('='.repeat(50));
  
  const tradingEngine = new TradingEngine();
  
  // Display initial performance
  console.log('📊 Initial Performance:');
  tradingEngine.displayPerformance();
  
  // Simulate a trade signal
  const mockSignal = {
    symbol: 'RELIANCE',
    instrumentKey: 'NSE_EQ|INE002A01018',
    currentPrice: 2500,
    signal: {
      signalStrength: 85,
      entryCondition: true,
      currentRSI: 45,
      currentATR: 25,
      supertrendFlip: true,
      rsiOK: true,
      volumeOK: true,
      bullishOverride: false
    },
    rankingScore: 88.5,
    metadata: {
      name: 'Reliance Industries',
      exchange: 'NSE',
      instrumentType: 'EQ'
    }
  };
  
  // Check if we can open a position
  const canOpen = tradingEngine.canOpenPosition(mockSignal);
  console.log(`\n🔍 Can open position for ${mockSignal.symbol}? ${canOpen.canOpen ? 'YES' : 'NO'}`);
  if (!canOpen.canOpen) {
    console.log(`   Reason: ${canOpen.reason}`);
  }
  
  // Open position if possible
  if (canOpen.canOpen) {
    const position = tradingEngine.openPosition(mockSignal);
    console.log(`\n🚀 Position opened for ${mockSignal.symbol}`);
    console.log(`   Quantity: ${position.quantity} shares`);
    console.log(`   Entry Price: ₹${position.entryPrice.toFixed(2)}`);
    console.log(`   Position Value: ₹${(position.quantity * position.entryPrice).toFixed(2)}`);
    
    // Simulate price movement
    const newPrice = position.entryPrice * 1.02; // 2% increase
    tradingEngine.updatePosition(mockSignal.symbol, newPrice);
    
    console.log(`\n📈 Price moved to ₹${newPrice.toFixed(2)}`);
    const updatedPosition = tradingEngine.getPositions()[0];
    console.log(`   P&L: ₹${updatedPosition.pnl.toFixed(2)} (${updatedPosition.pnlPercent.toFixed(2)}%)`);
    
    // Close position
    const trade = tradingEngine.closePosition(mockSignal.symbol, 'Example');
    console.log(`\n🔴 Position closed: ${trade ? 'Success' : 'Failed'}`);
  }
  
  // Display final performance
  console.log('\n📊 Final Performance:');
  tradingEngine.displayPerformance();
}

/**
 * Example 4: Scanner Usage
 */
async function exampleScanner() {
  console.log('\n🔍 Example 4: Scanner Usage');
  console.log('='.repeat(50));
  
  try {
    const dataManager = new DataManager();
    await dataManager.initialize();
    
    const scanner = new Scanner(dataManager);
    
    // Perform a scan
    console.log('🔍 Performing market scan...');
    const signals = await scanner.performScan();
    
    console.log(`\n📊 Scan Results:`);
    console.log(`   Total signals found: ${signals.length}`);
    
    if (signals.length > 0) {
      console.log('\n🏆 Top Signals:');
      signals.slice(0, 3).forEach((signal, index) => {
        console.log(`\n${index + 1}. ${signal.symbol}`);
        console.log(`   Ranking Score: ${signal.rankingScore.toFixed(1)}/100`);
        console.log(`   Signal Strength: ${signal.signal.signalStrength.toFixed(1)}/100`);
        console.log(`   Current Price: ₹${signal.currentPrice.toFixed(2)}`);
        console.log(`   Entry Condition: ${signal.signal.entryCondition ? 'YES' : 'NO'}`);
        console.log(`   RSI: ${signal.signal.currentRSI?.toFixed(1) || 'N/A'}`);
      });
    }
    
    // Display scan statistics
    const stats = scanner.getScanStats();
    console.log(`\n📈 Scan Statistics:`);
    console.log(`   Total Scanned: ${stats.totalScanned}`);
    console.log(`   Valid Signals: ${stats.validSignals}`);
    console.log(`   Last Scan: ${stats.lastScanTime?.toLocaleTimeString()}`);
    
    dataManager.shutdown();
    
  } catch (error) {
    console.error('Error in scanner example:', error.message);
  }
}

/**
 * Example 5: Continuous Trading Simulation
 */
async function exampleContinuousTrading() {
  console.log('\n🔄 Example 5: Continuous Trading Simulation');
  console.log('='.repeat(50));
  
  const bot = new BullSwingsBot();
  
  try {
    await bot.initialize();
    
    console.log('🚀 Starting continuous trading simulation...');
    console.log('⏰ Will run for 2 minutes (simulating 4 scan cycles)');
    console.log('💡 Press Ctrl+C to stop early');
    
    // Start the bot
    await bot.start();
    
    // Let it run for 2 minutes
    setTimeout(async () => {
      console.log('\n⏰ Simulation time complete, stopping bot...');
      await bot.stop();
    }, 120000); // 2 minutes
    
  } catch (error) {
    console.error('Error in continuous trading example:', error.message);
    await bot.stop();
  }
}

/**
 * Main function to run examples
 */
async function main() {
  console.log('📚 BULLSWINGS BOT - EXAMPLE USAGE');
  console.log('='.repeat(60));
  console.log('This script demonstrates different ways to use the BullSwings bot');
  console.log('Choose an example to run:');
  console.log('1. Basic Bot Usage');
  console.log('2. Custom Strategy Parameters');
  console.log('3. Trading Engine Usage');
  console.log('4. Scanner Usage');
  console.log('5. Continuous Trading Simulation');
  console.log('6. Run All Examples');
  
  // For this example, we'll run a few key examples
  console.log('\n🎯 Running key examples...\n');
  
  // Run examples 2 and 3 (they don't require API access)
  await exampleCustomStrategy();
  await exampleTradingEngine();
  
  console.log('\n✅ Examples completed!');
  console.log('\n💡 To run the full bot: node bullswings_bot.js');
  console.log('💡 To run tests: node test_bot.js');
}

// Run if called directly
if (require.main === module) {
  main().catch(error => {
    console.error('❌ Example failed:', error.message);
    process.exit(1);
  });
}

module.exports = {
  exampleBasicUsage,
  exampleCustomStrategy,
  exampleTradingEngine,
  exampleScanner,
  exampleContinuousTrading
}; 