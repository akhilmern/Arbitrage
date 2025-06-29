// Import required modules
const fs = require("fs");
const path = require("path");
const { parse } = require("csv-parse/sync");
var UpstoxClient = require("upstox-js-sdk");

// === CONFIGURATION ===
const CSV_FILE = path.join(__dirname, "NSE.csv");
const API_VERSION = "2.0";
const ACCESS_TOKEN = "eyJ0eXAiOiJKV1QiLCJrZXlfaWQiOiJza192MS4wIiwiYWxnIjoiSFMyNTYifQ.eyJzdWIiOiIzUUM4REsiLCJqdGkiOiI2ODVmOTMyYzk2ZDE4ODdiMjFmYzFmYzQiLCJpc011bHRpQ2xpZW50IjpmYWxzZSwiaXNQbHVzUGxhbiI6ZmFsc2UsImlhdCI6MTc1MTA5NDA2MCwiaXNzIjoidWRhcGktZ2F0ZXdheS1zZXJ2aWNlIiwiZXhwIjoxNzUxMTQ4MDAwfQ.XotKdsht-ir-3YeN8JFAqnOs3A01JmTnju74gl5zRwk"; // <-- Replace with your token
const ARB_THRESHOLD = 0.005; // 0.5% arbitrage threshold

// === Upstox SDK Setup ===
let defaultClient = UpstoxClient.ApiClient.instance;
let OAUTH2 = defaultClient.authentications["OAUTH2"];
OAUTH2.accessToken = ACCESS_TOKEN;

// === Helper: Fetch LTP for a given instrument key ===
async function fetchLTP(instrumentKey) {
  return new Promise((resolve, reject) => {
    let apiInstance = new UpstoxClient.MarketQuoteApi();
    console.log(`Fetching LTP for: ${instrumentKey}`);
    apiInstance.ltp(
      instrumentKey,
      API_VERSION,
      (error, data, response) => {
        if (error) {
          console.log(`Error for ${instrumentKey}:`, error.message);
          return reject(error);
        }
        try {
          console.log(`Raw response for ${instrumentKey}:`, JSON.stringify(data, null, 2));
          // Get the first key from the data object since API returns different key format
          const responseKey = Object.keys(data.data)[0];
          const ltp = data.data[responseKey]?.lastPrice;
          console.log(`Extracted LTP for ${instrumentKey}:`, ltp);
          resolve(ltp);
        } catch (e) {
          console.log(`Error parsing response for ${instrumentKey}:`, e.message);
          reject(e);
        }
      }
    );
  });
}

// === Main Script ===
async function checkNseBsePrices() {
  // 1. Read CSV
  let csvContent = fs.readFileSync(CSV_FILE, "utf8");
  let records = parse(csvContent, {
    columns: true,
    skip_empty_lines: true,
  });

  console.log("\nChecking NSE and BSE prices for arbitrage opportunities...\n");
  console.log(`Arbitrage threshold: ${(ARB_THRESHOLD * 100).toFixed(2)}%\n`);
  
  let count = 0;
  let opportunities = [];

  for (let row of records) {
    const { instrument_key, tradingsymbol } = row;
    if (!instrument_key || !instrument_key.startsWith('NSE_EQ')) continue;
    
    count++;
    // if (count >= 50) break;
    
    // Generate BSE instrument key by replacing 'NSE' with 'BSE'
    const bse_instrument_key = instrument_key.replace(/^NSE/, "BSE");
    
    try {
      // Fetch LTPs in parallel
      const [nseLTP, bseLTP] = await Promise.all([
        fetchLTP(instrument_key),
        fetchLTP(bse_instrument_key),
      ]);
      
      if (nseLTP && bseLTP) {
        // Calculate arbitrage percentage
        const diff = Math.abs(nseLTP - bseLTP);
        const pct = diff / Math.min(nseLTP, bseLTP);
        
        if (pct >= ARB_THRESHOLD) {
          const direction = nseLTP > bseLTP ? "Buy BSE, Sell NSE" : "Buy NSE, Sell BSE";
          opportunities.push({ symbol: tradingsymbol || instrument_key, nseLTP, bseLTP, diff, pct, direction });
          console.log(
            `🚀 ARBITRAGE: ${tradingsymbol || instrument_key}: NSE=${nseLTP}, BSE=${bseLTP}, Diff=${diff.toFixed(2)}, ${(pct * 100).toFixed(2)}% [${direction}]`
          );
        } else {
          console.log(
            `${tradingsymbol || instrument_key}: NSE=${nseLTP}, BSE=${bseLTP}, Diff=${diff.toFixed(2)}, ${(pct * 100).toFixed(2)}%`
          );
        }
      } else {
        console.log(`${tradingsymbol || instrument_key}: NSE LTP = ${nseLTP}, BSE LTP = ${bseLTP}`);
      }
    } catch (err) {
      console.log(`${tradingsymbol || instrument_key}: Error fetching LTPs - ${err.message}`);
    }
  }

  // === Summary ===
  console.log("\n" + "=".repeat(60));
  console.log("=== ARBITRAGE SCAN COMPLETE ===");
  if (opportunities.length === 0) {
    console.log("❌ No arbitrage opportunities found above threshold.");
  } else {
    console.log(`✅ Found ${opportunities.length} arbitrage opportunities:`);
    opportunities.forEach((opp, index) => {
      console.log(`${index + 1}. ${opp.symbol}: ${opp.name}: ${(opp.pct * 100).toFixed(2)}% - ${opp.direction}`);
    });
  }
  console.log("=".repeat(60));
}

// === Run ===
(async () => {
  try {
    await checkNseBsePrices();
  } catch (error) {
    console.error("An error occurred:", error);
  }
})(); 