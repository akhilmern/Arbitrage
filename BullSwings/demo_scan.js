/**
 * 🎯 BULLSWINGS DEMO SCAN
 * 
 * Demonstrates the bot's scanning capabilities with simulated data
 * Shows how signals are generated and ranked
 */

const TechnicalIndicators = require('./indicators.js');
const CONFIG = require('./config.js');

/**
 * Generate realistic market data for demonstration
 */
function generateMarketData(symbol, basePrice, volatility = 0.02, trend = 0.001) {
  const candles = [];
  let price = basePrice;
  
  // Generate 100 candles (5-minute intervals)
  for (let i = 0; i < 100; i++) {
    // Add trend component
    const trendChange = trend * price;
    
    // Add random volatility
    const randomChange = (Math.random() - 0.5) * volatility * price;
    
    const newPrice = price + trendChange + randomChange;
    const volume = Math.floor(100000 + Math.random() * 200000);
    
    candles.push({
      timestamp: new Date(Date.now() - (100 - i) * 5 * 60 * 1000),
      open: price,
      high: Math.max(price, newPrice) * (1 + Math.random() * 0.01),
      low: Math.min(price, newPrice) * (1 - Math.random() * 0.01),
      close: newPrice,
      volume: volume
    });
    
    price = newPrice;
  }
  
  return candles;
}

/**
 * Create different market scenarios
 */
function createMarketScenarios() {
  const scenarios = [
    {
      symbol: 'RELIANCE',
      basePrice: 2500,
      volatility: 0.015,
      trend: 0.002, // Slight uptrend
      description: 'Strong uptrend with good volume'
    },
    {
      symbol: 'TCS',
      basePrice: 3800,
      volatility: 0.01,
      trend: -0.001, // Slight downtrend
      description: 'Consolidating with low volatility'
    },
    {
      symbol: 'INFY',
      basePrice: 1500,
      volatility: 0.025,
      trend: 0.003, // Strong uptrend
      description: 'High volatility breakout candidate'
    },
    {
      symbol: 'HDFCBANK',
      basePrice: 1600,
      volatility: 0.02,
      trend: 0.001, // Moderate uptrend
      description: 'Steady uptrend with volume'
    },
    {
      symbol: 'ITC',
      basePrice: 450,
      volatility: 0.03,
      trend: -0.002, // Downtrend
      description: 'Declining with high volatility'
    }
  ];
  
  return scenarios;
}

/**
 * Run the demo scan
 */
async function runDemoScan() {
  console.log('🎯 BULLSWINGS DEMO SCAN');
  console.log('='.repeat(60));
  console.log('📊 Simulating market scan with realistic data');
  console.log('🔍 Analyzing 5 different market scenarios');
  console.log('📈 Showing signal generation and ranking');
  console.log('='.repeat(60));
  
  const indicators = new TechnicalIndicators();
  const scenarios = createMarketScenarios();
  const scanResults = [];
  
  console.log('\n📊 Market Analysis:');
  console.log('-'.repeat(60));
  
  // Analyze each scenario
  for (const scenario of scenarios) {
    console.log(`\n🔍 Analyzing ${scenario.symbol}:`);
    console.log(`   Description: ${scenario.description}`);
    
    // Generate market data
    const candles = generateMarketData(scenario.symbol, scenario.basePrice, scenario.volatility, scenario.trend);
    
    // Calculate indicators
    const indicatorResults = indicators.calculateAllIndicators(candles);
    
    if (indicatorResults) {
      // Generate signal
      const signal = indicators.generateSignal(indicatorResults);
      
      // Calculate ranking score
      const rankingScore = indicators.calculateSignalStrength(indicatorResults);
      
      const result = {
        symbol: scenario.symbol,
        description: scenario.description,
        currentPrice: signal.currentPrice,
        signalStrength: signal.signalStrength,
        rankingScore: rankingScore,
        entryCondition: signal.entryCondition,
        supertrendFlip: signal.supertrendFlip,
        rsiValue: signal.currentRSI,
        volumeOK: signal.volumeOK,
        bullishOverride: signal.bullishOverride,
        direction: indicatorResults.direction === 1 ? 'Bullish' : 'Bearish',
        atr: indicatorResults.atr
      };
      
      scanResults.push(result);
      
      // Display analysis
      console.log(`   Current Price: ₹${signal.currentPrice.toFixed(2)}`);
      console.log(`   Direction: ${result.direction}`);
      console.log(`   RSI: ${signal.currentRSI?.toFixed(1) || 'N/A'}`);
      console.log(`   ATR: ${indicatorResults.atr?.toFixed(2) || 'N/A'}`);
      console.log(`   Signal Strength: ${signal.signalStrength.toFixed(1)}/100`);
      console.log(`   Entry Condition: ${signal.entryCondition ? '✅ YES' : '❌ NO'}`);
      console.log(`   Supertrend Flip: ${signal.supertrendFlip ? '✅ YES' : '❌ NO'}`);
      console.log(`   Volume OK: ${signal.volumeOK ? '✅ YES' : '❌ NO'}`);
      console.log(`   Bullish Override: ${signal.bullishOverride ? '✅ YES' : '❌ NO'}`);
    }
  }
  
  // Rank results
  const rankedResults = scanResults.sort((a, b) => b.rankingScore - a.rankingScore);
  
  console.log('\n' + '='.repeat(60));
  console.log('🏆 RANKED SIGNALS');
  console.log('='.repeat(60));
  
  rankedResults.forEach((result, index) => {
    const emoji = result.entryCondition ? '🚀' : '👀';
    const status = result.entryCondition ? 'ENTRY SIGNAL' : 'WATCHING';
    
    console.log(`\n${index + 1}. ${result.symbol} ${emoji} [${status}]`);
    console.log(`   Ranking Score: ${result.rankingScore.toFixed(1)}/100`);
    console.log(`   Signal Strength: ${result.signalStrength.toFixed(1)}/100`);
    console.log(`   Current Price: ₹${result.currentPrice.toFixed(2)}`);
    console.log(`   Direction: ${result.direction}`);
    console.log(`   RSI: ${result.rsiValue?.toFixed(1) || 'N/A'}`);
    console.log(`   Description: ${result.description}`);
  });
  
  // Summary
  const entrySignals = rankedResults.filter(r => r.entryCondition);
  const watchingSignals = rankedResults.filter(r => !r.entryCondition);
  
  console.log('\n' + '='.repeat(60));
  console.log('📊 SCAN SUMMARY');
  console.log('='.repeat(60));
  console.log(`🎯 Total Instruments Scanned: ${scanResults.length}`);
  console.log(`🚀 Entry Signals Found: ${entrySignals.length}`);
  console.log(`👀 Watching Signals: ${watchingSignals.length}`);
  console.log(`📈 Average Signal Strength: ${(scanResults.reduce((sum, r) => sum + r.signalStrength, 0) / scanResults.length).toFixed(1)}/100`);
  
  if (entrySignals.length > 0) {
    console.log(`\n🏆 TOP ENTRY SIGNAL: ${entrySignals[0].symbol}`);
    console.log(`   Ranking Score: ${entrySignals[0].rankingScore.toFixed(1)}/100`);
    console.log(`   Signal Strength: ${entrySignals[0].signalStrength.toFixed(1)}/100`);
    console.log(`   Current Price: ₹${entrySignals[0].currentPrice.toFixed(2)}`);
  }
  
  console.log('\n' + '='.repeat(60));
  console.log('💡 This demonstrates how the bot would scan real markets');
  console.log('📊 In production, it scans 50 FNO instruments every 5 minutes');
  console.log('🚀 Entry signals trigger automated paper trading');
  console.log('='.repeat(60));
}

// Run the demo
if (require.main === module) {
  runDemoScan().catch(error => {
    console.error('❌ Demo failed:', error.message);
    process.exit(1);
  });
}

module.exports = { runDemoScan }; 