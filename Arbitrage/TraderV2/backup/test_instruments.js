const UpstoxClient = require("upstox-js-sdk");

// Configuration
const API_VERSION = "2.0";
const ACCESS_TOKEN = "YOUR_ACCESS_TOKEN"; // Replace with your token

// Setup
let defaultClient = UpstoxClient.ApiClient.instance;
let OAUTH2 = defaultClient.authentications["OAUTH2"];
OAUTH2.accessToken = ACCESS_TOKEN;

// Test different instrument formats
const TEST_INSTRUMENTS = [
  "NSE_EQ|INE002A01018", // RELIANCE - Full format
  "RELIANCE-EQ", // Simple format
  "RELIANCE", // Symbol only
  "NSE_EQ|RELIANCE", // Exchange + Symbol
  "BSE_EQ|500325", // BSE format
];

async function testInstruments() {
  console.log("🧪 Testing different instrument formats...\n");
  
  if (ACCESS_TOKEN === "YOUR_ACCESS_TOKEN") {
    console.error("❌ Please set your access token first!");
    return;
  }

  for (const instrument of TEST_INSTRUMENTS) {
    console.log(`\n🔍 Testing: ${instrument}`);
    console.log("-".repeat(40));
    
    try {
      const result = await new Promise((resolve, reject) => {
        let apiInstance = new UpstoxClient.MarketQuoteApi();
        
        apiInstance.ltp(
          instrument,
          API_VERSION,
          (error, data, response) => {
            if (error) {
              reject(error);
            } else {
              resolve(data);
            }
          }
        );
      });
      
      console.log("✅ SUCCESS!");
      console.log("Response:", JSON.stringify(result, null, 2));
      
    } catch (error) {
      console.log("❌ FAILED:", error.message);
    }
  }
}

// Test API connection
async function testConnection() {
  console.log("🔌 Testing API connection...\n");
  
  try {
    let apiInstance = new UpstoxClient.UserApi();
    
    const result = await new Promise((resolve, reject) => {
      apiInstance.getProfile(
        API_VERSION,
        (error, data, response) => {
          if (error) {
            reject(error);
          } else {
            resolve(data);
          }
        }
      );
    });
    
    console.log("✅ API Connection Successful!");
    console.log("Profile:", JSON.stringify(result, null, 2));
    
  } catch (error) {
    console.log("❌ API Connection Failed:", error.message);
  }
}

// Run tests
(async () => {
  await testConnection();
  await testInstruments();
})(); 