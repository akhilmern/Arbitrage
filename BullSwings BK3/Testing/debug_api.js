/**
 * 🔧 API DEBUG SCRIPT
 * 
 * Helps debug and fix "Bad Request" errors when fetching historical data
 * Identifies problematic instruments and provides solutions
 */

const UpstoxClient = require("upstox-js-sdk");
const fs = require('fs');
const path = require('path');
const CONFIG = require('./config.js');

class APIDebugger {
  constructor() {
    this.initializeUpstoxClient();
  }

  initializeUpstoxClient() {
    const defaultClient = UpstoxClient.ApiClient.instance;
    const OAUTH2 = defaultClient.authentications["OAUTH2"];
    OAUTH2.accessToken = CONFIG.ACCESS_TOKEN;
    this.apiClient = defaultClient;
  }

  /**
   * Test API connection with a simple instrument
   */
  async testAPIConnection() {
    console.log('🔧 Testing API Connection...');
    console.log('='.repeat(50));
    
    try {
      const apiInstance = new UpstoxClient.HistoryApi();
      const today = new Date();
      const startDate = new Date(today.getTime() - (7 * 24 * 60 * 60 * 1000)); // 7 days ago
      
      // Test with a reliable instrument (RELIANCE)
      const testInstrument = "NSE_EQ|INE002A01018";
      
      // Format dates as YYYY-MM-DD
      const toDate = today.toISOString().split('T')[0];
      const fromDate = startDate.toISOString().split('T')[0];
      
      return new Promise((resolve, reject) => {
        apiInstance.getHistoricalCandleData1(
          testInstrument,
          "1minute", // Use 1minute interval which is supported
          toDate,
          fromDate,
          CONFIG.API_VERSION,
          (error, data, response) => {
            if (error) {
              console.log('❌ API Connection Failed:');
              console.log(`   Error: ${error.message}`);
              console.log(`   Status: ${response?.status}`);
              console.log(`   Response: ${JSON.stringify(response?.body, null, 2)}`);
              reject(error);
            } else {
              console.log('✅ API Connection Successful!');
              console.log(`   Instrument: ${testInstrument}`);
              console.log(`   Candles: ${data?.data?.candles?.length || 0}`);
              console.log(`   Date Range: ${fromDate} to ${toDate}`);
              resolve(data);
            }
          }
        );
      });
    } catch (error) {
      console.error('❌ API Test failed:', error.message);
      throw error;
    }
  }

  /**
   * Load and validate FNO instruments
   */
  loadFNOInstruments() {
    try {
      const fnoPath = path.join(__dirname, '..', 'Breakout', 'FNO_Instruments.json');
      if (!fs.existsSync(fnoPath)) {
        throw new Error('FNO_Instruments.json not found');
      }

      const fnoData = JSON.parse(fs.readFileSync(fnoPath, 'utf8'));
      console.log(`📋 Loaded ${fnoData.length} FNO instruments`);
      
      // Validate instrument structure
      const validInstruments = [];
      const invalidInstruments = [];
      
      fnoData.forEach((instrument, index) => {
        if (instrument.symbol && instrument.nseKey) {
          validInstruments.push(instrument);
        } else {
          invalidInstruments.push({
            index,
            symbol: instrument.symbol || 'MISSING',
            nseKey: instrument.nseKey || 'MISSING'
          });
        }
      });
      
      console.log(`✅ Valid instruments: ${validInstruments.length}`);
      console.log(`❌ Invalid instruments: ${invalidInstruments.length}`);
      
      if (invalidInstruments.length > 0) {
        console.log('\n❌ Invalid instruments found:');
        invalidInstruments.slice(0, 5).forEach(inv => {
          console.log(`   Index ${inv.index}: Symbol="${inv.symbol}", NSEKey="${inv.nseKey}"`);
        });
      }
      
      return validInstruments;
    } catch (error) {
      console.error('❌ Error loading FNO instruments:', error.message);
      return [];
    }
  }

  /**
   * Test specific instruments for API compatibility
   */
  async testInstruments(instruments, maxTests = 10) {
    console.log(`\n🔍 Testing ${Math.min(maxTests, instruments.length)} instruments...`);
    console.log('='.repeat(50));
    
    const results = {
      success: [],
      failed: [],
      errors: {}
    };
    
    const testInstruments = instruments.slice(0, maxTests);
    
    for (const instrument of testInstruments) {
      try {
        console.log(`\n🔍 Testing ${instrument.symbol} (${instrument.nseKey})...`);
        
        const success = await this.testSingleInstrument(instrument);
        
        if (success) {
          results.success.push(instrument.symbol);
          console.log(`   ✅ ${instrument.symbol} - SUCCESS`);
        } else {
          results.failed.push(instrument.symbol);
          console.log(`   ❌ ${instrument.symbol} - FAILED`);
        }
        
        // Add delay to avoid rate limiting
        await new Promise(resolve => setTimeout(resolve, 1000));
        
      } catch (error) {
        results.failed.push(instrument.symbol);
        results.errors[instrument.symbol] = error.message;
        console.log(`   ❌ ${instrument.symbol} - ERROR: ${error.message}`);
      }
    }
    
    return results;
  }

  /**
   * Test a single instrument
   */
  async testSingleInstrument(instrument) {
    try {
      const apiInstance = new UpstoxClient.HistoryApi();
      const today = new Date();
      const startDate = new Date(today.getTime() - (3 * 24 * 60 * 60 * 1000)); // 3 days ago
      
      // Format dates as YYYY-MM-DD
      const toDate = today.toISOString().split('T')[0];
      const fromDate = startDate.toISOString().split('T')[0];
      
      return new Promise((resolve, reject) => {
        apiInstance.getHistoricalCandleData1(
          instrument.nseKey,
          "1minute", // Use 1minute interval which is supported
          toDate,
          fromDate,
          CONFIG.API_VERSION,
          (error, data, response) => {
            if (error) {
              reject(new Error(error.message));
            } else {
              const candles = data?.data?.candles || [];
              resolve(candles.length > 0);
            }
          }
        );
      });
    } catch (error) {
      throw error;
    }
  }

  /**
   * Generate working instrument list
   */
  async generateWorkingInstruments() {
    console.log('\n🛠️ Generating working instrument list...');
    console.log('='.repeat(50));
    
    const allInstruments = this.loadFNOInstruments();
    const results = await this.testInstruments(allInstruments, 20); // Test first 20
    
    const workingInstruments = allInstruments.filter(instrument => 
      results.success.includes(instrument.symbol)
    );
    
    console.log(`\n📊 Results Summary:`);
    console.log(`   Total tested: ${results.success.length + results.failed.length}`);
    console.log(`   Working: ${results.success.length}`);
    console.log(`   Failed: ${results.failed.length}`);
    
    if (results.success.length > 0) {
      console.log(`\n✅ Working instruments (first 10):`);
      results.success.slice(0, 10).forEach(symbol => {
        console.log(`   - ${symbol}`);
      });
    }
    
    if (results.failed.length > 0) {
      console.log(`\n❌ Failed instruments (first 10):`);
      results.failed.slice(0, 10).forEach(symbol => {
        console.log(`   - ${symbol} (${results.errors[symbol] || 'Unknown error'})`);
      });
    }
    
    // Save working instruments
    const workingListPath = path.join(__dirname, 'working_instruments.json');
    fs.writeFileSync(workingListPath, JSON.stringify(workingInstruments, null, 2));
    console.log(`\n💾 Working instruments saved to: ${workingListPath}`);
    
    return workingInstruments;
  }

  /**
   * Provide solutions for common issues
   */
  provideSolutions() {
    console.log('\n🔧 Common Solutions:');
    console.log('='.repeat(50));
    
    console.log('\n1. **Token Issues:**');
    console.log('   - Check if your access token is valid');
    console.log('   - Refresh token if expired');
    console.log('   - Verify token has correct permissions');
    
    console.log('\n2. **Instrument Key Issues:**');
    console.log('   - Some instruments may have invalid NSE keys');
    console.log('   - Use the working_instruments.json file');
    console.log('   - Update FNO_Instruments.json with valid keys');
    
    console.log('\n3. **Rate Limiting:**');
    console.log('   - Add delays between API calls');
    console.log('   - Reduce number of concurrent requests');
    console.log('   - Use batch processing');
    
    console.log('\n4. **Data Availability:**');
    console.log('   - Some instruments may not have 5-minute data');
    console.log('   - Try different timeframes (1minute, 15minute)');
    console.log('   - Check if instrument is actively traded');
    
    console.log('\n5. **Configuration Fixes:**');
    console.log('   - Update config.js with working instruments only');
    console.log('   - Reduce MAX_INSTRUMENTS to 20-30');
    console.log('   - Increase delays between API calls');
  }
}

/**
 * Main debug function
 */
async function main() {
  console.log('🔧 BULLSWINGS API DEBUGGER');
  console.log('='.repeat(60));
  console.log('This script helps identify and fix API issues');
  console.log('='.repeat(60));
  
  const apiDebugger = new APIDebugger();
  
  try {
    // Test basic API connection
    await apiDebugger.testAPIConnection();
    
    // Load and validate instruments
    const instruments = apiDebugger.loadFNOInstruments();
    
    if (instruments.length === 0) {
      console.log('\n❌ No valid instruments found. Please check FNO_Instruments.json');
      return;
    }
    
    // Test instruments and generate working list
    const workingInstruments = await apiDebugger.generateWorkingInstruments();
    
    // Provide solutions
    apiDebugger.provideSolutions();
    
    console.log('\n' + '='.repeat(60));
    console.log('🎯 Next Steps:');
    console.log('='.repeat(60));
    console.log('1. Use working_instruments.json in your bot');
    console.log('2. Update config.js MAX_INSTRUMENTS to 20-30');
    console.log('3. Add delays between API calls');
    console.log('4. Test with a smaller set first');
    console.log('='.repeat(60));
    
  } catch (error) {
    console.error('\n❌ Debug failed:', error.message);
    console.log('\n🔧 Try these fixes:');
    console.log('1. Check your ACCESS_TOKEN in config.js');
    console.log('2. Verify token is not expired');
    console.log('3. Check internet connection');
    console.log('4. Try again in a few minutes');
  }
}

// Run if called directly
if (require.main === module) {
  main().catch(error => {
    console.error('❌ Debug script failed:', error.message);
    process.exit(1);
  });
}

module.exports = APIDebugger; 