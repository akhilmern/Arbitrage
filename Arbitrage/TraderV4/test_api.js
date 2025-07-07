// === Test Upstox API ===
var UpstoxClient = require("upstox-js-sdk");

const API_VERSION = "2.0";
const ACCESS_TOKEN = "eyJ0eXAiOiJKV1QiLCJrZXlfaWQiOiJza192MS4wIiwiYWxnIjoiSFMyNTYifQ.eyJzdWIiOiIzUUM4REsiLCJqdGkiOiI2ODYyMDNlNjFkZDVkYzRiZGY2YzkwZjQiLCJpc011bHRpQ2xpZW50IjpmYWxzZSwiaXNQbHVzUGxhbiI6ZmFsc2UsImlhdCI6MTc1MTI1Mzk5MCwiaXNzIjoidWRhcGktZ2F0ZXdheS1zZXJ2aWNlIiwiZXhwIjoxNzUxMzIwODAwfQ.pVA9wjGbHsD6CEJL82hdMyNHA7yloJWXM08VKI1tHWc";

// === Upstox SDK Setup ===
let defaultClient = UpstoxClient.ApiClient.instance;
let OAUTH2 = defaultClient.authentications["OAUTH2"];
OAUTH2.accessToken = ACCESS_TOKEN;

async function testAPI() {
  try {
    console.log("🔍 Testing Upstox API...");
    
    // Test with a few well-known stocks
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
    
    console.log("📡 Fetching LTP for test instruments...");
    console.log("   Instruments:", symbols);
    
    apiInstance.ltp(
      symbols,
      API_VERSION,
      (error, data, response) => {
        if (error) {
          console.error("❌ API Error:", error);
          return;
        }
        
        console.log("✅ API Response received!");
        console.log("📊 Response data:", JSON.stringify(data, null, 2));
        
        if (data && data.data) {
          console.log("\n📈 LTP Data:");
          Object.keys(data.data).forEach(key => {
            const item = data.data[key];
            console.log(`   ${key}: ₹${item.last_price || 'N/A'}`);
          });
        } else {
          console.log("❌ No data in response");
        }
      }
    );
    
  } catch (error) {
    console.error("❌ Error:", error.message);
  }
}

testAPI(); 