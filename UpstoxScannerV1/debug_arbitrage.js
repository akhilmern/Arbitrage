const fs = require("fs");
const path = require("path");
var UpstoxClient = require("upstox-js-sdk");

// Configuration
const API_VERSION = "2.0";
const ACCESS_TOKEN = "eyJ0eXAiOiJKV1QiLCJrZXlfaWQiOiJza192MS4wIiwiYWxnIjoiSFMyNTYifQ.eyJzdWIiOiIzUUM4REsiLCJqdGkiOiI2ODVmOTMyYzk2ZDE4ODdiMjFmYzFmYzQiLCJpc011bHRpQ2xpZW50IjpmYWxzZSwiaXNQbHVzUGxhbiI6ZmFsc2UsImlhdCI6MTc1MTA5NDA2MCwiaXNzIjoidWRhcGktZ2F0ZXdheS1zZXJ2aWNlIiwiZXhwIjoxNzUxMTQ4MDAwfQ.XotKdsht-ir-3YeN8JFAqnOs3A01JmTnju74gl5zRwk";

// Setup
let defaultClient = UpstoxClient.ApiClient.instance;
let OAUTH2 = defaultClient.authentications["OAUTH2"];
OAUTH2.accessToken = ACCESS_TOKEN;

async function debugArbitrage() {
  console.log("🔍 Debug Arbitrage Scanner\n");
  
  try {
    // Read filtered instruments file
    const filteredFile = path.join(__dirname, "../examples/websocket/place_order/filtered_matching_instruments.json");
    if (!fs.existsSync(filteredFile)) {
      console.error("❌ Filtered instruments file not found!");
      return;
    }
    
    const filteredData = JSON.parse(fs.readFileSync(filteredFile, "utf8"));
    console.log(`📁 Loaded ${filteredData.length} instruments\n`);
    
    // Test with just first 2 pairs
    const testPairs = filteredData.slice(0, 2);
    console.log("🧪 Testing with first 2 pairs:");
    testPairs.forEach((pair, index) => {
      console.log(`${index + 1}. ${pair.symbol}`);
      console.log(`   NSE: ${pair.nseKey}`);
      console.log(`   BSE: ${pair.bseKey}\n`);
    });
    
    // Get all instrument keys
    const allInstruments = [];
    testPairs.forEach(pair => {
      allInstruments.push(pair.nseKey, pair.bseKey);
    });
    
    console.log("🔑 Instrument keys to test:", allInstruments);
    
    // Fetch LTP data
    const ltpData = await new Promise((resolve, reject) => {
      let apiInstance = new UpstoxClient.MarketQuoteApi();
      const symbols = allInstruments.join(',');
      
      console.log(`\n🔍 Fetching LTP for: ${symbols}`);
      
      apiInstance.ltp(
        symbols,
        API_VERSION,
        (error, data, response) => {
          if (error) {
            console.error("❌ API Error:", error);
            reject(error);
          } else {
            console.log("✅ API Response:", JSON.stringify(data, null, 2));
            resolve(data.data);
          }
        }
      );
    });
    
    console.log("\n📊 LTP Data Keys:", Object.keys(ltpData));
    console.log("📊 LTP Data:", JSON.stringify(ltpData, null, 2));
    
    // Test different ways to access data
    console.log("\n🔍 Testing data access:");
    allInstruments.forEach(key => {
      const data = ltpData[key];
      console.log(`\nKey: ${key}`);
      console.log(`Data:`, data);
      
      if (data) {
        console.log(`lastPrice: ${data.lastPrice}`);
        console.log(`last_price: ${data.last_price}`);
        console.log(`ltp: ${data.ltp}`);
        console.log(`price: ${data.price}`);
        console.log(`All properties:`, Object.keys(data));
      }
    });
    
    // Test arbitrage calculation
    console.log("\n🎯 Testing arbitrage calculation:");
    testPairs.forEach((pair, index) => {
      const nseData = ltpData[pair.nseKey];
      const bseData = ltpData[pair.bseKey];
      
      console.log(`\n${index + 1}. ${pair.symbol}`);
      
      // Try different property names
      const nseLTP = nseData?.lastPrice || nseData?.last_price || nseData?.ltp || nseData?.price;
      const bseLTP = bseData?.lastPrice || bseData?.last_price || bseData?.ltp || bseData?.price;
      
      console.log(`NSE Data:`, nseData);
      console.log(`BSE Data:`, bseData);
      console.log(`NSE LTP: ${nseLTP}`);
      console.log(`BSE LTP: ${bseLTP}`);
      
      if (nseLTP && bseLTP) {
        const diff = Math.abs(nseLTP - bseLTP);
        const pct = diff / Math.min(nseLTP, bseLTP);
        console.log(`Difference: ₹${diff.toFixed(2)} (${(pct * 100).toFixed(6)}%)`);
      } else {
        console.log("❌ Missing LTP data");
      }
    });
    
  } catch (error) {
    console.error("❌ Error:", error.message);
  }
}

debugArbitrage(); 