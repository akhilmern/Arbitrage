/**
 * 🚀 BACKTEST RUNNER - Execute BullSwings Historical Trading Simulation
 * 
 * Simple script to run backtest on historical data from 5 days ago
 * Provides realistic trading results without affecting live bot
 */

const BacktestEngine = require('./backtest_engine.js');

async function main() {
  console.log('🚀 BULLSWINGS BACKTEST RUNNER');
  console.log('='.repeat(50));
  console.log('📊 Running historical trading simulation...');
  console.log('📅 Period: 5 days ago to present');
  console.log('💰 Mode: Paper trading on real historical data');
  console.log('='.repeat(50));
  
  try {
    // Create backtest engine
    const backtest = new BacktestEngine();
    
    // Initialize backtest
    console.log('\n🔧 Initializing backtest...');
    const initialized = await backtest.initialize();
    
    if (!initialized) {
      console.error('❌ Failed to initialize backtest');
      process.exit(1);
    }
    
    // Start backtest
    console.log('\n🚀 Starting backtest simulation...');
    await backtest.start();
    
    // Get results
    const results = backtest.getResults();
    
    console.log('\n🎉 Backtest completed successfully!');
    console.log(`📊 Final P&L: ₹${results.performance.totalPnL.toFixed(2)} (${results.performance.pnlPercent.toFixed(2)}%)`);
    console.log(`📈 Win Rate: ${results.performance.winRate.toFixed(1)}%`);
    console.log(`🎯 Total Trades: ${results.performance.totalTrades}`);
    
  } catch (error) {
    console.error('❌ Backtest failed:', error.message);
    process.exit(1);
  }
}

// Run backtest
main().catch(console.error); 