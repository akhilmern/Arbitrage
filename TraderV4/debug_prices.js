// === Debug Price Differences ===
// This script checks what price differences exist in the market

const fs = require("fs");
const path = require("path");
var UpstoxClient = require("upstox-js-sdk");

// === CONFIGURATION ===
const API_VERSION = "2.0";
const ACCESS_TOKEN = "eyJ0eXAiOiJKV1QiLCJrZXlfaWQiOiJza192MS4wIiwiYWxnIjoiSFMyNTYifQ.eyJzdWIiOiIzUUM4REsiLCJqdGkiOiI2ODYyMDNlNjFkZDVkYzRiZGY2YzkwZjQiLCJpc011bHRpQ2xpZW50IjpmYWxzZSwiaXNQbHVzUGxhbiI6ZmFsc2UsImlhdCI6MTc1MTI1Mzk5MCwiaXNzIjoidWRhcGktZ2F0ZXdheS1zZXJ2aWNlIiwiZXhwIjoxNzUxMzIwODAwfQ.pVA9wjGbHsD6CEJL82hdMyNHA7yloJWXM08VKI1tHWc";
const ARB_THRESHOLD = 0.05; // 0.5% threshold
const FILTERED_INSTRUMENTS_FILE = "FilteredInstruments_FNO.json";

// === Upstox SDK Setup ===
let defaultClient = UpstoxClient.ApiClient.instance;
let OAUTH2 = defaultClient.authentications["OAUTH2"];
OAUTH2.accessToken = ACCESS_TOKEN;

// === Debug Functions ===
function logWithTimestamp(message) {
  const now = new Date();
  console.log(`[${now.toLocaleTimeString()}] ${message}`);
}

async function fetchLTP(instrumentKeys) {
  return new Promise((resolve, reject) => {
    let apiInstance = new UpstoxClient.MarketQuoteApi();
    const symbols = instrumentKeys.join(',');
    
    apiInstance.ltp(
      symbols,
      API_VERSION,
      (error, data, response) => {
        if (error) {
          return reject(error);
        }
        try {
          resolve(data.data);
        } catch (e) {
          reject(e);
        }
      }
    );
  });
}

function getLTPValue(data, instrumentKey, symbol) {
  if (!data || !data[instrumentKey]) return null;
  return data[instrumentKey].last_price || null;
}

async function debugPriceDifferences() {
  try {
    logWithTimestamp("🔍 Starting price difference debug...");
    
    // Read filtered instruments file
    const filteredFile = path.join(__dirname, FILTERED_INSTRUMENTS_FILE);
    if (!fs.existsSync(filteredFile)) {
      logWithTimestamp("❌ Filtered instruments file not found!");
      return;
    }
    
    const filteredData = JSON.parse(fs.readFileSync(filteredFile, "utf8"));
    logWithTimestamp(`📁 Loaded ${filteredData.length} instruments from ${FILTERED_INSTRUMENTS_FILE}`);
    
    // Take first 50 instruments for testing
    const testInstruments = filteredData.slice(0, 50);
    logWithTimestamp(`🧪 Testing first 50 instruments...`);
    
    // Prepare instrument keys
    const allInstruments = [];
    testInstruments.forEach((item) => {
      allInstruments.push(item.nseKey, item.bseKey);
    });
    
    // Fetch LTP data
    logWithTimestamp("📡 Fetching LTP data...");
    const ltpData = await fetchLTP(allInstruments);
    logWithTimestamp(`✅ Fetched LTP data for ${Object.keys(ltpData).length} instruments`);
    
    // Analyze price differences
    let priceDifferences = [];
    let totalAnalyzed = 0;
    let validPairs = 0;
    
    testInstruments.forEach((item) => {
      const nseLTP = getLTPValue(ltpData, item.nseKey, item.symbol);
      const bseLTP = getLTPValue(ltpData, item.bseKey, item.symbol);
      
      totalAnalyzed++;
      
      if (nseLTP && bseLTP) {
        validPairs++;
        const diff = Math.abs(nseLTP - bseLTP);
        const pct = diff / Math.min(nseLTP, bseLTP);
        
        priceDifferences.push({
          symbol: item.symbol,
          nseLTP: nseLTP,
          bseLTP: bseLTP,
          diff: diff,
          pct: pct,
          aboveThreshold: pct >= ARB_THRESHOLD
        });
      }
    });
    
    // Sort by percentage difference (highest first)
    priceDifferences.sort((a, b) => b.pct - a.pct);
    
    logWithTimestamp(`📊 Analysis Results:`);
    logWithTimestamp(`   Total analyzed: ${totalAnalyzed}`);
    logWithTimestamp(`   Valid pairs: ${validPairs}`);
    logWithTimestamp(`   Above ${(ARB_THRESHOLD * 100).toFixed(1)}% threshold: ${priceDifferences.filter(p => p.aboveThreshold).length}`);
    
    // Show top 10 differences
    logWithTimestamp(`\n🏆 Top 10 Price Differences:`);
    priceDifferences.slice(0, 10).forEach((item, index) => {
      const direction = item.nseLTP < item.bseLTP ? "NSE < BSE" : "BSE < NSE";
      const status = item.aboveThreshold ? "✅ ABOVE THRESHOLD" : "❌ Below threshold";
      logWithTimestamp(`   ${index + 1}. ${item.symbol}: ${(item.pct * 100).toFixed(3)}% (${direction}) - ${status}`);
      logWithTimestamp(`      NSE: ₹${item.nseLTP.toFixed(2)}, BSE: ₹${item.bseLTP.toFixed(2)}, Diff: ₹${item.diff.toFixed(2)}`);
    });
    
    // Show statistics
    const aboveThreshold = priceDifferences.filter(p => p.aboveThreshold);
    if (aboveThreshold.length > 0) {
      logWithTimestamp(`\n📈 Opportunities Found:`);
      logWithTimestamp(`   Count: ${aboveThreshold.length}`);
      logWithTimestamp(`   Average difference: ${(aboveThreshold.reduce((sum, p) => sum + p.pct, 0) / aboveThreshold.length * 100).toFixed(3)}%`);
      logWithTimestamp(`   Max difference: ${(Math.max(...aboveThreshold.map(p => p.pct)) * 100).toFixed(3)}%`);
    } else {
      logWithTimestamp(`\n❌ No opportunities above ${(ARB_THRESHOLD * 100).toFixed(1)}% threshold found!`);
      logWithTimestamp(`   This suggests either:`);
      logWithTimestamp(`   • Market is very efficient (no arbitrage gaps)`);
      logWithTimestamp(`   • Market is closed/holiday`);
      logWithTimestamp(`   • Threshold is too high`);
    }
    
  } catch (error) {
    logWithTimestamp(`❌ Error: ${error.message}`);
  }
}

// Run the debug
debugPriceDifferences(); 