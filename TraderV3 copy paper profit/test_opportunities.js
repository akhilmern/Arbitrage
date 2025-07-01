// === Test Opportunity Detection ===
// This shows why no opportunities are found even with 0.5% threshold

const fs = require("fs");
const path = require("path");
var UpstoxClient = require("upstox-js-sdk");

const API_VERSION = "2.0";
const ACCESS_TOKEN = "eyJ0eXAiOiJKV1QiLCJrZXlfaWQiOiJza192MS4wIiwiYWxnIjoiSFMyNTYifQ.eyJzdWIiOiIzUUM4REsiLCJqdGkiOiI2ODYyMDNlNjFkZDVkYzRiZGY2YzkwZjQiLCJpc011bHRpQ2xpZW50IjpmYWxzZSwiaXNQbHVzUGxhbiI6ZmFsc2UsImlhdCI6MTc1MTI1Mzk5MCwiaXNzIjoidWRhcGktZ2F0ZXdheS1zZXJ2aWNlIiwiZXhwIjoxNzUxMzIwODAwfQ.pVA9wjGbHsD6CEJL82hdMyNHA7yloJWXM08VKI1tHWc";

// === Upstox SDK Setup ===
let defaultClient = UpstoxClient.ApiClient.instance;
let OAUTH2 = defaultClient.authentications["OAUTH2"];
OAUTH2.accessToken = ACCESS_TOKEN;

async function testOpportunities() {
  try {
    console.log("🔍 Testing opportunity detection...");
    
    // Test with a few instruments that might have differences
    const testInstruments = [
      "NSE_EQ|INE848E01016", // RELIANCE
      "BSE_EQ|INE002A01018", // RELIANCE
      "NSE_EQ|INE009A01021", // TCS
      "BSE_EQ|INE467B01029", // TCS
      "NSE_EQ|INE238A01034", // INFY
      "BSE_EQ|INE009A01021"  // INFY
    ];
    
    let apiInstance = new UpstoxClient.MarketQuoteApi();
    const symbols = testInstruments.join(',');
    
    console.log("📡 Fetching market data...");
    
    apiInstance.ltp(
      symbols,
      API_VERSION,
      (error, data, response) => {
        if (error) {
          console.error("❌ API Error:", error);
          return;
        }
        
        console.log("✅ Data received!");
        
        // Analyze the data
        const pairs = [
          { symbol: "RELIANCE", nseKey: "NSE_EQ|INE848E01016", bseKey: "BSE_EQ|INE002A01018" },
          { symbol: "TCS", nseKey: "NSE_EQ|INE009A01021", bseKey: "BSE_EQ|INE467B01029" },
          { symbol: "INFY", nseKey: "NSE_EQ|INE238A01034", bseKey: "BSE_EQ|INE009A01021" }
        ];
        
        console.log("\n📊 Analysis Results:");
        
        pairs.forEach(pair => {
          const nseData = data.data[pair.nseKey];
          const bseData = data.data[pair.bseKey];
          
          if (nseData && bseData) {
            const nseLTP = nseData.lastPrice;
            const bseLTP = bseData.lastPrice;
            const diff = Math.abs(nseLTP - bseLTP);
            const pct = diff / Math.min(nseLTP, bseLTP);
            
            console.log(`\n${pair.symbol}:`);
            console.log(`   NSE LTP: ₹${nseLTP}`);
            console.log(`   BSE LTP: ₹${bseLTP}`);
            console.log(`   Difference: ₹${diff.toFixed(2)} (${(pct * 100).toFixed(3)}%)`);
            
            // Simulate bid/ask spread (typically 0.1-0.5% for liquid stocks)
            const nseBid = nseLTP * 0.999; // 0.1% spread
            const nseAsk = nseLTP * 1.001;
            const bseBid = bseLTP * 0.999;
            const bseAsk = bseLTP * 1.001;
            
            // Calculate actual profit using bid/ask
            let actualProfit = 0;
            if (nseLTP < bseLTP) {
              // Buy NSE, Sell BSE
              actualProfit = bseBid - nseAsk;
            } else {
              // Buy BSE, Sell NSE
              actualProfit = nseBid - bseAsk;
            }
            
            console.log(`   Bid/Ask Spread Simulation:`);
            console.log(`   NSE Bid: ₹${nseBid.toFixed(2)}, Ask: ₹${nseAsk.toFixed(2)}`);
            console.log(`   BSE Bid: ₹${bseBid.toFixed(2)}, Ask: ₹${bseAsk.toFixed(2)}`);
            console.log(`   Actual Profit: ₹${actualProfit.toFixed(2)}`);
            console.log(`   Status: ${actualProfit > 0 ? '✅ PROFITABLE' : '❌ NOT PROFITABLE'}`);
          } else {
            console.log(`\n${pair.symbol}: ❌ No data available`);
          }
        });
        
        console.log("\n💡 Key Insight:");
        console.log("   Even with 0.5% LTP difference, bid/ask spreads often eliminate profit!");
        console.log("   You need much larger differences (1-2%+) for profitable arbitrage.");
        
      }
    );
    
  } catch (error) {
    console.error("❌ Error:", error.message);
  }
}

testOpportunities(); 