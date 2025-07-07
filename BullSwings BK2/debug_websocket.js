const DataManager = require('./data_manager');
const config = require('./config');

async function debugWebSocket() {
  console.log('🔍 Debugging WebSocket Connection...\n');
  
  const dataManager = new DataManager(config);
  
  try {
    // Initialize data manager
    await dataManager.initialize();
    
    console.log('\n📊 Checking instrument data...');
    
    // Check a few specific instruments
    const testSymbols = ['SUNPHARMA', 'RELIANCE', 'TCS', 'INFY'];
    
    for (const symbol of testSymbols) {
      const instrument = dataManager.getInstrumentData(symbol);
      if (instrument) {
        const ltpInfo = dataManager.getCurrentLTP(symbol);
        console.log(`\n${symbol}:`);
        console.log(`  - LTP: ${ltpInfo?.ltp || 'N/A'}`);
        console.log(`  - Has Real-time Data: ${ltpInfo?.hasRealTimeData || false}`);
        console.log(`  - Last Update: ${ltpInfo?.timestamp || 'N/A'}`);
        console.log(`  - Candle Close: ${instrument.candles[instrument.candles.length - 1]?.close || 'N/A'}`);
        console.log(`  - Instrument Key: ${instrument.instrumentKey}`);
      } else {
        console.log(`\n${symbol}: Not found in instruments`);
      }
    }
    
    console.log('\n📡 WebSocket Status:');
    console.log(`  - Connected: ${dataManager.isConnected}`);
    console.log(`  - Total Instruments: ${dataManager.instruments.size}`);
    
    // Wait for some data
    console.log('\n⏳ Waiting for WebSocket data (30 seconds)...');
    
    let checkCount = 0;
    const checkInterval = setInterval(() => {
      checkCount++;
      
      console.log(`\n--- Check ${checkCount} ---`);
      
      for (const symbol of testSymbols) {
        const ltpInfo = dataManager.getCurrentLTP(symbol);
        if (ltpInfo?.hasRealTimeData) {
          console.log(`✅ ${symbol}: ₹${ltpInfo.ltp.toFixed(2)} (${ltpInfo.timestamp.toLocaleTimeString()})`);
        } else {
          console.log(`❌ ${symbol}: No real-time data`);
        }
      }
      
      if (checkCount >= 6) { // 30 seconds
        clearInterval(checkInterval);
        console.log('\n🔚 Debug session complete');
        process.exit(0);
      }
    }, 5000);
    
  } catch (error) {
    console.error('❌ Error in debug:', error);
    process.exit(1);
  }
}

// Run debug
debugWebSocket(); 