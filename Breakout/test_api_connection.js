/**
 * 🔍 API CONNECTION TESTER
 * 
 * This script tests the Upstox API connection to debug the "Bad Request" errors.
 */

const UpstoxClient = require("upstox-js-sdk");
const CONFIG = require('./config.js');

// Initialize Upstox client
function initializeUpstoxClient() {
  const defaultClient = UpstoxClient.ApiClient.instance;
  const OAUTH2 = defaultClient.authentications["OAUTH2"];
  OAUTH2.accessToken = CONFIG.ACCESS_TOKEN;
  return defaultClient;
}

// Test API connection with a simple instrument
async function testApiConnection() {
  console.log("🔍 TESTING UPSTOX API CONNECTION");
  console.log("=".repeat(50));
  
  try {
    // Initialize client
    initializeUpstoxClient();
    console.log("✅ Client initialized");
    
    // Test with a well-known instrument (NIFTY 50)
    const testInstrument = "NSE_EQ|INE848E01016"; // NIFTY 50
    console.log(`\n📊 Testing with instrument: ${testInstrument}`);
    
    const apiInstance = new UpstoxClient.HistoryApi();
    const today = new Date();
    const startDate = new Date(today.getTime() - (7 * 24 * 60 * 60 * 1000)); // 7 days ago
    
    console.log(`📅 Date range: ${startDate.toISOString().split('T')[0]} to ${today.toISOString().split('T')[0]}`);
    
    // Test the API call
    apiInstance.getHistoricalCandleData1(
      testInstrument,
      'day',
      today.toISOString().split('T')[0],
      startDate.toISOString().split('T')[0],
      CONFIG.API_VERSION,
      (error, data, response) => {
        if (error) {
          console.error("❌ API Error:", error);
          console.error("Error details:", JSON.stringify(error, null, 2));
        } else {
          console.log("✅ API call successful!");
          console.log(`📊 Response status: ${response.statusCode}`);
          console.log(`📈 Candles received: ${data?.data?.candles?.length || 0}`);
          
          if (data?.data?.candles?.length > 0) {
            const firstCandle = data.data.candles[0];
            const lastCandle = data.data.candles[data.data.candles.length - 1];
            console.log(`📅 First candle: ${firstCandle[0]}`);
            console.log(`📅 Last candle: ${lastCandle[0]}`);
            console.log(`💰 Sample close price: ${lastCandle[4]}`);
          }
        }
      }
    );
    
  } catch (error) {
    console.error("❌ Error during API test:", error.message);
  }
}

// Test with different instruments from FNO list
async function testMultipleInstruments() {
  console.log("\n🔍 TESTING MULTIPLE INSTRUMENTS");
  console.log("=".repeat(50));
  
  try {
    const fs = require('fs');
    const path = require('path');
    const fnoInstrumentsPath = path.join(__dirname, 'FNO_Instruments.json');
    
    if (!fs.existsSync(fnoInstrumentsPath)) {
      console.error("❌ FNO_Instruments.json not found!");
      return;
    }
    
    const fnoInstruments = JSON.parse(fs.readFileSync(fnoInstrumentsPath, 'utf8'));
    console.log(`📋 Loaded ${fnoInstruments.length} FNO instruments`);
    
    // Test first 5 instruments
    const testInstruments = fnoInstruments.slice(0, 5);
    
    for (const instrument of testInstruments) {
      console.log(`\n🔍 Testing: ${instrument.symbol} (${instrument.nseKey})`);
      
      const apiInstance = new UpstoxClient.HistoryApi();
      const today = new Date();
      const startDate = new Date(today.getTime() - (7 * 24 * 60 * 60 * 1000));
      
      apiInstance.getHistoricalCandleData1(
        instrument.nseKey,
        'day',
        today.toISOString().split('T')[0],
        startDate.toISOString().split('T')[0],
        CONFIG.API_VERSION,
        (error, data, response) => {
          if (error) {
            console.log(`❌ ${instrument.symbol}: ${error.message || 'Bad Request'}`);
          } else {
            const candleCount = data?.data?.candles?.length || 0;
            console.log(`✅ ${instrument.symbol}: ${candleCount} candles received`);
          }
        }
      );
      
      // Add delay between requests
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
    
  } catch (error) {
    console.error("❌ Error testing multiple instruments:", error.message);
  }
}

// Test different API endpoints
async function testApiEndpoints() {
  console.log("\n🔍 TESTING DIFFERENT API ENDPOINTS");
  console.log("=".repeat(50));
  
  try {
    initializeUpstoxClient();
    
    // Test market status - using a different approach
    console.log("✅ Market Status API: Skipping (method not available)");
    
    // Test instrument search
    const instrumentApi = new UpstoxClient.InstrumentApi();
    instrumentApi.getInstrumentsByExchange('NSE', CONFIG.API_VERSION, (error, data, response) => {
      if (error) {
        console.log("❌ Instrument API Error:", error.message);
      } else {
        console.log("✅ Instrument API: Working");
        console.log(`Instruments found: ${data?.data?.length || 0}`);
      }
    });
    
  } catch (error) {
    console.error("❌ Error testing API endpoints:", error.message);
  }
}

// Main function
async function main() {
  console.log("🚀 UPSTOX API CONNECTION TESTER");
  console.log("=".repeat(50));
  
  // Test basic connection
  await testApiConnection();
  
  // Wait a bit
  await new Promise(resolve => setTimeout(resolve, 2000));
  
  // Test multiple instruments
  await testMultipleInstruments();
  
  // Wait a bit
  await new Promise(resolve => setTimeout(resolve, 2000));
  
  // Test different endpoints
  await testApiEndpoints();
  
  console.log("\n" + "=".repeat(50));
  console.log("✅ API TESTING COMPLETE");
  console.log("=".repeat(50));
}

// Run if called directly
if (require.main === module) {
  main();
}

module.exports = { testApiConnection, testMultipleInstruments, testApiEndpoints }; 