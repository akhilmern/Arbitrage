/**
 * 🧪 BULLSWINGS BOT TEST SCRIPT
 * 
 * Tests all components of the BullSwings algo trading bot
 * Run this before starting the main bot to ensure everything works
 */

const BullSwingsBot = require('./bullswings_bot.js');
const TechnicalIndicators = require('./indicators.js');
const CONFIG = require('./config.js');

async function testBot() {
  console.log('🧪 BULLSWINGS BOT TEST SUITE');
  console.log('='.repeat(60));
  
  try {
    // Test 1: Configuration
    console.log('\n📋 Test 1: Configuration');
    console.log('-'.repeat(40));
    console.log('✅ Configuration loaded successfully');
    console.log(`   Strategy: ATR Period = ${CONFIG.STRATEGY.ATR_PERIOD}`);
    console.log(`   Trading: Max Positions = ${CONFIG.TRADING.MAX_POSITIONS}`);
    console.log(`   Scanner: Max Instruments = ${CONFIG.SCANNER.MAX_INSTRUMENTS}`);
    
    // Test 2: Technical Indicators
    console.log('\n📊 Test 2: Technical Indicators');
    console.log('-'.repeat(40));
    
    const indicators = new TechnicalIndicators();
    
    // Create sample data
    const sampleCandles = [];
    let price = 100;
    
    for (let i = 0; i < 50; i++) {
      const change = (Math.random() - 0.5) * 2; // ±1% change
      const newPrice = price * (1 + change / 100);
      const volume = Math.floor(100000 + Math.random() * 50000);
      
      sampleCandles.push({
        timestamp: new Date(Date.now() - (50 - i) * 5 * 60 * 1000), // 5 min intervals
        open: price,
        high: Math.max(price, newPrice),
        low: Math.min(price, newPrice),
        close: newPrice,
        volume: volume
      });
      
      price = newPrice;
    }
    
    // Test indicator calculations
    const indicatorResults = indicators.calculateAllIndicators(sampleCandles);
    
    if (indicatorResults) {
      console.log('✅ Technical indicators calculated successfully');
      console.log(`   RSI: ${indicatorResults.rsi?.toFixed(2) || 'N/A'}`);
      console.log(`   ATR: ${indicatorResults.atr?.toFixed(2) || 'N/A'}`);
      console.log(`   Supertrend: ${indicatorResults.supertrend?.toFixed(2) || 'N/A'}`);
      console.log(`   Direction: ${indicatorResults.direction || 'N/A'}`);
      console.log(`   Volume Spike: ${indicatorResults.volumeSpike ? 'Yes' : 'No'}`);
      console.log(`   Bullish Candle: ${indicatorResults.bullishCandle ? 'Yes' : 'No'}`);
      
      // Test signal generation
      const signal = indicators.generateSignal(indicatorResults);
      console.log('\n📈 Signal Analysis:');
      console.log(`   Signal Strength: ${signal.signalStrength.toFixed(1)}/100`);
      console.log(`   Entry Condition: ${signal.entryCondition ? 'YES' : 'NO'}`);
      console.log(`   Supertrend Flip: ${signal.supertrendFlip ? 'YES' : 'NO'}`);
      console.log(`   RSI OK: ${signal.rsiOK ? 'YES' : 'NO'}`);
      console.log(`   Volume OK: ${signal.volumeOK ? 'YES' : 'NO'}`);
      console.log(`   Bullish Override: ${signal.bullishOverride ? 'YES' : 'NO'}`);
      
    } else {
      console.log('❌ Technical indicators calculation failed');
      return false;
    }
    
    // Test 3: Bot Initialization
    console.log('\n🤖 Test 3: Bot Initialization');
    console.log('-'.repeat(40));
    
    const bot = new BullSwingsBot();
    const initialized = await bot.initialize();
    
    if (initialized) {
      console.log('✅ Bot initialized successfully');
      
      // Test 4: Single Scan
      console.log('\n🔍 Test 4: Single Market Scan');
      console.log('-'.repeat(40));
      
      const signals = await bot.runSingleScan();
      console.log(`✅ Scan completed. Found ${signals.length} signals`);
      
      // Test 5: Performance Display
      console.log('\n💰 Test 5: Performance Display');
      console.log('-'.repeat(40));
      
      bot.tradingEngine.displayPerformance();
      
      // Test 6: Bot Status
      console.log('\n📊 Test 6: Bot Status');
      console.log('-'.repeat(40));
      
      const status = bot.getStatus();
      console.log('✅ Bot status retrieved successfully');
      console.log(`   Running: ${status.isRunning}`);
      console.log(`   Scan Count: ${status.scanCount}`);
      console.log(`   Trade Count: ${status.tradeCount}`);
      
      // Cleanup
      await bot.stop();
      
    } else {
      console.log('❌ Bot initialization failed');
      return false;
    }
    
    // Test 7: Configuration Validation
    console.log('\n⚙️ Test 7: Configuration Validation');
    console.log('-'.repeat(40));
    
    const configErrors = validateConfiguration();
    if (configErrors.length === 0) {
      console.log('✅ Configuration validation passed');
    } else {
      console.log('❌ Configuration validation failed:');
      configErrors.forEach(error => console.log(`   - ${error}`));
      return false;
    }
    
    console.log('\n' + '='.repeat(60));
    console.log('🎉 ALL TESTS PASSED! Bot is ready to run.');
    console.log('='.repeat(60));
    console.log('\n🚀 To start the bot, run: node bullswings_bot.js');
    
    return true;
    
  } catch (error) {
    console.error('\n❌ Test failed with error:', error.message);
    console.error('Stack trace:', error.stack);
    return false;
  }
}

/**
 * Validate configuration
 */
function validateConfiguration() {
  const errors = [];
  
  // Check required fields
  if (!CONFIG.ACCESS_TOKEN) {
    errors.push('ACCESS_TOKEN is required');
  }
  
  if (!CONFIG.STRATEGY.ATR_PERIOD || CONFIG.STRATEGY.ATR_PERIOD < 1) {
    errors.push('ATR_PERIOD must be at least 1');
  }
  
  if (!CONFIG.STRATEGY.SUPERTREND_FACTOR || CONFIG.STRATEGY.SUPERTREND_FACTOR <= 0) {
    errors.push('SUPERTREND_FACTOR must be positive');
  }
  
  if (!CONFIG.TRADING.INITIAL_CAPITAL || CONFIG.TRADING.INITIAL_CAPITAL <= 0) {
    errors.push('INITIAL_CAPITAL must be positive');
  }
  
  if (!CONFIG.TRADING.MAX_POSITIONS || CONFIG.TRADING.MAX_POSITIONS < 1) {
    errors.push('MAX_POSITIONS must be at least 1');
  }
  
  if (!CONFIG.SCANNER.MAX_INSTRUMENTS || CONFIG.SCANNER.MAX_INSTRUMENTS < 1) {
    errors.push('MAX_INSTRUMENTS must be at least 1');
  }
  
  return errors;
}

/**
 * Run performance test
 */
async function performanceTest() {
  console.log('\n⚡ Performance Test');
  console.log('-'.repeat(40));
  
  const indicators = new TechnicalIndicators();
  const startTime = Date.now();
  
  // Create large dataset
  const largeDataset = [];
  let price = 100;
  
  for (let i = 0; i < 1000; i++) {
    const change = (Math.random() - 0.5) * 2;
    const newPrice = price * (1 + change / 100);
    const volume = Math.floor(100000 + Math.random() * 50000);
    
    largeDataset.push({
      timestamp: new Date(Date.now() - (1000 - i) * 5 * 60 * 1000),
      open: price,
      high: Math.max(price, newPrice),
      low: Math.min(price, newPrice),
      close: newPrice,
      volume: volume
    });
    
    price = newPrice;
  }
  
  // Test calculation speed
  const calcStart = Date.now();
  const results = indicators.calculateAllIndicators(largeDataset);
  const calcTime = Date.now() - calcStart;
  
  console.log(`✅ Processed ${largeDataset.length} candles in ${calcTime}ms`);
  console.log(`   Average: ${(calcTime / largeDataset.length).toFixed(2)}ms per candle`);
  
  const totalTime = Date.now() - startTime;
  console.log(`   Total test time: ${totalTime}ms`);
}

// Run tests
async function main() {
  const success = await testBot();
  
  if (success) {
    // Run performance test
    await performanceTest();
  }
  
  process.exit(success ? 0 : 1);
}

// Run if called directly
if (require.main === module) {
  main().catch(error => {
    console.error('❌ Test suite failed:', error.message);
    process.exit(1);
  });
}

module.exports = { testBot, performanceTest }; 