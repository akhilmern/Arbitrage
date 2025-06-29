// Import required modules
const fs = require("fs");
const path = require("path");
var UpstoxClient = require("upstox-js-sdk");

// === CONFIGURATION ===
const API_VERSION = "2.0";
const ACCESS_TOKEN = "eyJ0eXAiOiJKV1QiLCJrZXlfaWQiOiJza192MS4wIiwiYWxnIjoiSFMyNTYifQ.eyJzdWIiOiIzUUM4REsiLCJqdGkiOiI2ODVmOTMyYzk2ZDE4ODdiMjFmYzFmYzQiLCJpc011bHRpQ2xpZW50IjpmYWxzZSwiaXNQbHVzUGxhbiI6ZmFsc2UsImlhdCI6MTc1MTA5NDA2MCwiaXNzIjoidWRhcGktZ2F0ZXdheS1zZXJ2aWNlIiwiZXhwIjoxNzUxMTQ4MDAwfQ.XotKdsht-ir-3YeN8JFAqnOs3A01JmTnju74gl5zRwk"; // <-- Replace with your token
const ARB_THRESHOLD = 0.0000005; // 0.00005% threshold for arbitrage

// === Upstox SDK Setup ===
let defaultClient = UpstoxClient.ApiClient.instance;
let OAUTH2 = defaultClient.authentications["OAUTH2"];
OAUTH2.accessToken = ACCESS_TOKEN;

// === Helper: Fetch LTP for instruments ===
async function fetchLTP(instrumentKeys) {
  return new Promise((resolve, reject) => {
    let apiInstance = new UpstoxClient.MarketQuoteApi();
    const symbols = instrumentKeys.join(',');
    
    console.log(`🔍 Fetching LTP for ${instrumentKeys.length} instruments...`);
    
    apiInstance.ltp(
      symbols,
      API_VERSION,
      (error, data, response) => {
        if (error) {
          console.error("❌ LTP API Error:", error);
          return reject(error);
        }
        try {
          console.log("✅ LTP Response structure:", JSON.stringify(data, null, 2));
          resolve(data.data);
        } catch (e) {
          console.error("❌ LTP Parse Error:", e);
          reject(e);
        }
      }
    );
  });
}

// === Helper: Process instruments in batches ===
async function processBatch(instruments, batchSize = 100) {
  const results = {};
  
  for (let i = 0; i < instruments.length; i += batchSize) {
    const batch = instruments.slice(i, i + batchSize);
    console.log(`📦 Processing batch ${Math.floor(i/batchSize) + 1}/${Math.ceil(instruments.length/batchSize)} (${batch.length} instruments)`);
    
    try {
      const batchData = await fetchLTP(batch);
      console.log("📊 batchData", Object.keys(batchData));
      console.log("📊 Batch data keys:", Object.keys(batchData));
      console.log("📊 Sample data:", JSON.stringify(Object.values(batchData).slice(0, 2), null, 2));
      Object.assign(results, batchData);
      
      // No delay needed - API can handle requests quickly
    } catch (error) {
      console.error(`❌ Error in batch ${Math.floor(i/batchSize) + 1}:`, error.message);
    }
  }
  
  return results;
}

// === Helper: Get LTP value from data ===
function getLTPValue(data, instrumentKey, symbol) {
  if (!data) {
    return null;
  }
  
  // Try different key formats
  const possibleKeys = [
    instrumentKey, // Original key
    `${instrumentKey.split('|')[0]}:${symbol}`, // Format: "NSE_EQ:SANWARIA"
    symbol, // Just symbol
    instrumentKey.replace('|', ':') // Replace | with :
  ];
  
  for (const key of possibleKeys) {
    if (data[key] && data[key].lastPrice !== undefined) {
      return data[key].lastPrice;
    }
  }
  
  return null;
}

// === Main Arbitrage Scanner ===
async function scanArbitrage() {
  console.log("🚀 Starting Arbitrage Scanner...\n");
  
  // Check if access token is set
  if (ACCESS_TOKEN === "YOUR_ACCESS_TOKEN") {
    console.error("❌ ERROR: Please set your access token in the arbitrage_scanner.js file!");
    console.error("   Replace 'YOUR_ACCESS_TOKEN' with your actual Upstox access token.");
    return;
  }
  
  try {
    // Read filtered instruments file
    const filteredFile = path.join(__dirname, "../examples/websocket/place_order/filtered_matching_instruments.json");
    if (!fs.existsSync(filteredFile)) {
      console.error("❌ Filtered instruments file not found!");
      console.error("   Please run compare_instruments.js first to generate the file.");
      return;
    }
    
    const filteredData = JSON.parse(fs.readFileSync(filteredFile, "utf8"));
    console.log(`📁 Loaded ${filteredData.length} matching instruments from file\n`);
    
    // Show sample of filtered data
    console.log("📋 Sample filtered data:", JSON.stringify(filteredData.slice(0, 2), null, 2));
    
    // Prepare instrument keys for both NSE and BSE
    const allInstruments = [];
    
    filteredData.forEach((item, index) => {
      allInstruments.push(item.nseKey, item.bseKey);
    });
    
    console.log(`📊 Total instruments to scan: ${allInstruments.length} (${filteredData.length} pairs)`);
    console.log(`🎯 Arbitrage threshold: ${(ARB_THRESHOLD * 100).toFixed(6)}%\n`);
    
    // Show sample instrument keys
    console.log("🔑 Sample instrument keys:", allInstruments.slice(0, 4));
    
    // Fetch LTP data for all instruments
    const ltpData = await processBatch(allInstruments);
    
    console.log(`✅ Fetched data for ${Object.keys(ltpData).length} instruments\n`);
    
    // Analyze arbitrage opportunities
    let opportunities = [];
    let analyzed = 0;
    let validPairs = 0;
    
    filteredData.forEach((item) => {
      const nseLTP = getLTPValue(ltpData, item.nseKey, item.symbol);
      const bseLTP = getLTPValue(ltpData, item.bseKey, item.symbol);
      
      analyzed++;
      if (analyzed % 100 === 0) {
        console.log(`📈 Analyzed ${analyzed}/${filteredData.length} pairs...`);
      }
      
      if (nseLTP && bseLTP) {
        validPairs++;
        const diff = Math.abs(nseLTP - bseLTP);
        const pct = diff / Math.min(nseLTP, bseLTP);
        
        // Debug: Show first few pairs
        if (validPairs <= 5) {
          console.log(`🔍 Pair ${validPairs}: ${item.symbol}`);
          console.log(`   NSE: ${item.nseKey} = ₹${nseLTP}`);
          console.log(`   BSE: ${item.bseKey} = ₹${bseLTP}`);
          console.log(`   Diff: ₹${diff.toFixed(2)} (${(pct * 100).toFixed(6)}%)`);
          console.log(`   Threshold: ${(ARB_THRESHOLD * 100).toFixed(6)}%`);
          console.log(`   Above threshold: ${pct >= ARB_THRESHOLD ? 'YES' : 'NO'}\n`);
        }
        
        if (pct >= ARB_THRESHOLD) {
          const direction = nseLTP > bseLTP ? "Buy BSE, Sell NSE" : "Buy NSE, Sell BSE";
          const profit = diff;
          
          opportunities.push({
            symbol: item.symbol,
            nseKey: item.nseKey,
            bseKey: item.bseKey,
            nseLTP: nseLTP,
            bseLTP: bseLTP,
            diff: diff,
            pct: pct,
            profit: profit,
            direction: direction,
            timestamp: new Date().toISOString()
          });
        }
      }
    });
    
    console.log(`📊 Analysis complete: ${validPairs} valid pairs out of ${filteredData.length} total pairs`);
    
    // Sort opportunities by percentage difference (highest first)
    opportunities.sort((a, b) => b.pct - a.pct);
    
    // Display results
    console.log("=".repeat(100));
    console.log("🚀 ARBITRAGE OPPORTUNITIES FOUND");
    console.log("=".repeat(100));
    
    if (opportunities.length === 0) {
      console.log(`❌ No arbitrage opportunities found above ${(ARB_THRESHOLD * 100).toFixed(6)}% threshold.`);
      console.log("   Try lowering the threshold or check if market is active.");
    } else {
      console.log(`✅ Found ${opportunities.length} arbitrage opportunities:\n`);
      
      opportunities.forEach((opp, index) => {
        console.log(`${index + 1}. ${opp.symbol}`);
        console.log(`   📊 NSE: ₹${opp.nseLTP.toFixed(2)} | BSE: ₹${opp.bseLTP.toFixed(2)}`);
        console.log(`   💰 Difference: ₹${opp.diff.toFixed(2)} (${(opp.pct * 100).toFixed(6)}%)`);
        console.log(`   🎯 Action: ${opp.direction}`);
        console.log(`   📈 Potential Profit: ₹${opp.profit.toFixed(2)} per share`);
        console.log(`   🔑 NSE Key: ${opp.nseKey}`);
        console.log(`   🔑 BSE Key: ${opp.bseKey}\n`);
      });
      
      // Summary statistics
      const avgDiff = opportunities.reduce((sum, opp) => sum + opp.pct, 0) / opportunities.length;
      const totalProfit = opportunities.reduce((sum, opp) => sum + opp.profit, 0);
      
      console.log("📊 SUMMARY:");
      console.log(`   Total Opportunities: ${opportunities.length}`);
      console.log(`   Average Difference: ${(avgDiff * 100).toFixed(6)}%`);
      console.log(`   Total Potential Profit: ₹${totalProfit.toFixed(2)} per share`);
      console.log(`   Threshold Used: ${(ARB_THRESHOLD * 100).toFixed(6)}%`);
    }
    
    // Save detailed results
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const arbitrageFile = path.join(__dirname, `arbitrage_results_${timestamp}.json`);
    
    const arbitrageData = {
      timestamp: new Date().toISOString(),
      threshold: ARB_THRESHOLD,
      totalInstruments: filteredData.length,
      validPairs: validPairs,
      opportunitiesFound: opportunities.length,
      opportunities: opportunities,
      summary: {
        averageDifference: opportunities.length > 0 ? opportunities.reduce((sum, opp) => sum + opp.pct, 0) / opportunities.length : 0,
        totalProfit: opportunities.reduce((sum, opp) => sum + opp.profit, 0),
        maxDifference: opportunities.length > 0 ? Math.max(...opportunities.map(opp => opp.pct)) : 0
      }
    };
    
    fs.writeFileSync(arbitrageFile, JSON.stringify(arbitrageData, null, 2));
    
    console.log("\n" + "=".repeat(100));
    console.log("✅ ARBITRAGE SCAN COMPLETE");
    console.log("=".repeat(100));
    console.log(`💾 Detailed results saved to: ${arbitrageFile}`);
    console.log(`📊 Total pairs analyzed: ${filteredData.length}`);
    console.log(`📊 Valid pairs with data: ${validPairs}`);
    console.log(`⏰ Scan completed at: ${new Date().toLocaleString()}`);
    
    // Save top opportunities to a separate file
    if (opportunities.length > 0) {
      const topOpportunitiesFile = path.join(__dirname, `top_arbitrage_${timestamp}.json`);
      const top10 = opportunities.slice(0, 10);
      fs.writeFileSync(topOpportunitiesFile, JSON.stringify(top10, null, 2));
      console.log(`📋 Top 10 opportunities saved to: ${topOpportunitiesFile}`);
    }
    
  } catch (error) {
    console.error("❌ Error during arbitrage scan:", error.message);
    console.error("   This could be due to:");
    console.error("   - Invalid access token");
    console.error("   - Market is closed");
    console.error("   - Network connectivity issues");
    console.error("   - API rate limiting");
  }
}

// === Function to set custom threshold ===
function setThreshold(threshold) {
  if (threshold && !isNaN(threshold)) {
    ARB_THRESHOLD = parseFloat(threshold);
    console.log(`🎯 Arbitrage threshold set to: ${(ARB_THRESHOLD * 100).toFixed(6)}%`);
  }
}

// === Run ===
(async () => {
  try {
    const args = process.argv.slice(2);
    
    // Check for threshold argument
    if (args[0] && !isNaN(args[0])) {
      setThreshold(args[0]);
    }
    
    await scanArbitrage();
    
  } catch (error) {
    console.error("An error occurred:", error);
  }
})(); 