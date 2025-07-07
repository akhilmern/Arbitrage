/**
 * 🚀 SIMPLE BACKTEST RUNNER - Execute BullSwings Historical Trading Simulation
 * 
 * Uses ONLY real historical data from 5 days ago
 * No simulation, no WebSocket, no fake candles
 */

const SimpleBacktestEngine = require('./backtest_engine_simple.js');

async function main() {
  console.log('🚀 BULLSWINGS SIMPLE BACKTEST RUNNER');
  console.log('='.repeat(50));
  console.log('📊 Running historical trading simulation...');
  console.log('📅 Period: 5 days ago to present');
  console.log('💰 Mode: Pure historical data (no simulation)');
  console.log('='.repeat(50));
  
  try {
    // Create simple backtest engine
    const backtest = new SimpleBacktestEngine();
    
    // Initialize backtest
    console.log('\n🔧 Initializing backtest...');
    const initialized = await backtest.initialize();
    
    if (!initialized) {
      console.error('❌ Failed to initialize backtest');
      process.exit(1);
    }
    
    // Start backtest
    console.log('\n🚀 Starting historical backtest...');
    await backtest.start();
    
    // Get results
    const results = backtest.getResults();
    
    console.log('\n🎉 Backtest completed successfully!');
    console.log(`📊 Final P&L: ₹${results.performance.totalPnL.toFixed(2)} (${results.performance.pnlPercent.toFixed(2)}%)`);
    console.log(`📈 Win Rate: ${results.performance.winRate.toFixed(1)}%`);
    console.log(`🎯 Total Trades: ${results.performance.totalTrades}`);
    console.log(`📅 Trading Period: ${results.tradingPeriod.startDate} to ${results.tradingPeriod.endDate}`);
    
  } catch (error) {
    console.error('❌ Backtest failed:', error.message);
    process.exit(1);
  }
}

// Run backtest
main().catch(console.error); 