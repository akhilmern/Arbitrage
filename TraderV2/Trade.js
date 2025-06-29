// Import required modules
const fs = require("fs");
const path = require("path");
var UpstoxClient = require("upstox-js-sdk");

// === CONFIGURATION ===
const API_VERSION = "2.0";
const ACCESS_TOKEN = "eyJ0eXAiOiJKV1QiLCJrZXlfaWQiOiJza192MS4wIiwiYWxnIjoiSFMyNTYifQ.eyJzdWIiOiIzUUM4REsiLCJqdGkiOiI2ODYwZDI2OTk3MDljNDM3M2MyMTVmMDIiLCJpc011bHRpQ2xpZW50IjpmYWxzZSwiaXNQbHVzUGxhbiI6ZmFsc2UsImlhdCI6MTc1MTE3NTc4NSwiaXNzIjoidWRhcGktZ2F0ZXdheS1zZXJ2aWNlIiwiZXhwIjoxNzUxMjM0NDAwfQ.Sjr4KaLkvxwc1rmohmKFW1gLT70A3I9Mq2QYWfHhIkQ";
const ARB_THRESHOLD = 0.001; // 0.1% threshold for arbitrage
const MIN_LIQUIDITY = 1000; // Further reduced minimum liquidity (shares) - 1,000 shares
const MAX_SPREAD_PCT = 1.0; // Maximum spread percentage - 1%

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
          resolve(data.data);
        } catch (e) {
          console.error("❌ LTP Parse Error:", e);
          reject(e);
        }
      }
    );
  });
}

// === Helper: Fetch full market quote (includes depth) ===
async function fetchFullMarketQuote(instrumentKeys) {
  return new Promise((resolve, reject) => {
    let apiInstance = new UpstoxClient.MarketQuoteApi();
    const symbols = instrumentKeys.join(',');
    
    console.log(`🔍 Fetching Full Market Quote for ${instrumentKeys.length} instruments...`);
    
    apiInstance.getFullMarketQuote(
      symbols,
      API_VERSION,
      (error, data, response) => {
        if (error) {
          console.error("❌ Full Quote API Error:", error);
          return reject(error);
        }
        try {
          resolve(data.data);
        } catch (e) {
          console.error("❌ Full Quote Parse Error:", e);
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
      Object.assign(results, batchData);
    } catch (error) {
      console.error(`❌ Error in batch ${Math.floor(i/batchSize) + 1}:`, error.message);
    }
  }
  
  return results;
}

// === Helper: Process full market quotes in batches ===
async function processFullQuoteBatch(instruments, batchSize = 100) {
  const results = {};
  
  for (let i = 0; i < instruments.length; i += batchSize) {
    const batch = instruments.slice(i, i + batchSize);
    console.log(`📦 Processing full quote batch ${Math.floor(i/batchSize) + 1}/${Math.ceil(instruments.length/batchSize)} (${batch.length} instruments)`);
    
    try {
      const batchData = await fetchFullMarketQuote(batch);
      Object.assign(results, batchData);
      
      // Small delay for full market quote API
      if (i + batchSize < instruments.length) {
        await new Promise(resolve => setTimeout(resolve, 500));
      }
    } catch (error) {
      console.error(`❌ Error in full quote batch ${Math.floor(i/batchSize) + 1}:`, error.message);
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

// === Helper: Get market depth from data ===
function getMarketDepth(data, instrumentKey, symbol) {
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
    if (data[key] && data[key].depth) {
      return data[key].depth;
    }
  }
  
  return null;
}

// === Helper: Format market depth ===
function formatMarketDepth(depth, maxLevels = 5) {
  if (!depth || !depth.buy || !depth.sell) {
    return null;
  }
  
  const buyOrders = depth.buy.slice(0, maxLevels);
  const sellOrders = depth.sell.slice(0, maxLevels);
  
  return {
    buy: buyOrders.map(order => ({
      price: order.price,
      quantity: order.quantity,
      orders: order.orders
    })),
    sell: sellOrders.map(order => ({
      price: order.price,
      quantity: order.quantity,
      orders: order.orders
    }))
  };
}

// === Helper: Calculate depth-based metrics ===
function calculateDepthMetrics(depth) {
  if (!depth) return null;
  
  const buyOrders = depth.buy || [];
  const sellOrders = depth.sell || [];
  
  // Calculate total quantities
  const totalBuyQty = buyOrders.reduce((sum, order) => sum + order.quantity, 0);
  const totalSellQty = sellOrders.reduce((sum, order) => sum + order.quantity, 0);
  
  // Calculate weighted average prices
  const buyValue = buyOrders.reduce((sum, order) => sum + (order.price * order.quantity), 0);
  const sellValue = sellOrders.reduce((sum, order) => sum + (order.price * order.quantity), 0);
  
  const avgBuyPrice = totalBuyQty > 0 ? buyValue / totalBuyQty : 0;
  const avgSellPrice = totalSellQty > 0 ? sellValue / totalSellQty : 0;
  
  // Calculate spread
  const spread = avgSellPrice - avgBuyPrice;
  const spreadPct = avgBuyPrice > 0 ? (spread / avgBuyPrice) * 100 : 0;
  
  // Calculate liquidity score (higher is more liquid)
  const liquidity = Math.min(totalBuyQty, totalSellQty);
  
  return {
    totalBuyQty,
    totalSellQty,
    avgBuyPrice,
    avgSellPrice,
    spread,
    spreadPct,
    liquidity,
    buyOrdersCount: buyOrders.length,
    sellOrdersCount: sellOrders.length
  };
}

// === Helper: Check if opportunity meets quality criteria ===
function meetsQualityCriteria(nseDepthMetrics, bseDepthMetrics, pct) {
  // Check if we have depth data
  if (!nseDepthMetrics || !bseDepthMetrics) {
    return false;
  }
  
  // Check minimum liquidity for both exchanges
  const nseLiquidity = nseDepthMetrics.liquidity || 0;
  const bseLiquidity = bseDepthMetrics.liquidity || 0;
  
  if (nseLiquidity < MIN_LIQUIDITY || bseLiquidity < MIN_LIQUIDITY) {
    return false;
  }
  
  // Check maximum spread for both exchanges
  const nseSpreadPct = nseDepthMetrics.spreadPct || 0;
  const bseSpreadPct = bseDepthMetrics.spreadPct || 0;
  
  if (nseSpreadPct > MAX_SPREAD_PCT || bseSpreadPct > MAX_SPREAD_PCT) {
    return false;
  }
  
  return true;
}

// === Helper: Calculate opportunity quality score ===
function calculateQualityScore(nseDepthMetrics, bseDepthMetrics, pct) {
  if (!nseDepthMetrics || !bseDepthMetrics) {
    return 0;
  }
  
  // Base score from arbitrage percentage
  let score = pct * 100;
  
  // Bonus for higher liquidity (up to 20 points)
  const avgLiquidity = (nseDepthMetrics.liquidity + bseDepthMetrics.liquidity) / 2;
  const liquidityBonus = Math.min(20, (avgLiquidity / 100000) * 20);
  score += liquidityBonus;
  
  // Bonus for lower spreads (up to 10 points)
  const avgSpreadPct = (nseDepthMetrics.spreadPct + bseDepthMetrics.spreadPct) / 2;
  const spreadBonus = Math.max(0, 10 - (avgSpreadPct * 2));
  score += spreadBonus;
  
  return score;
}

// === Main Arbitrage Scanner with Depth ===
async function scanArbitrageWithDepth() {
  console.log("🚀 Starting Arbitrage Scanner with Quality Filters...\n");
  
  // Check if access token is set
  if (ACCESS_TOKEN === "YOUR_ACCESS_TOKEN") {
    console.error("❌ ERROR: Please set your access token!");
    return;
  }
  
  try {
    // Read filtered instruments file
    const filteredFile = path.join(__dirname, "FilteredInstruments_Top500_Nifty.json");
    if (!fs.existsSync(filteredFile)) {
      console.error("❌ Filtered instruments file not found!");
      return;
    }
    
    const filteredData = JSON.parse(fs.readFileSync(filteredFile, "utf8"));
    console.log(`📁 Loaded ${filteredData.length} matching instruments from file\n`);
    
    // Prepare instrument keys for both NSE and BSE
    const allInstruments = [];
    filteredData.forEach((item) => {
      allInstruments.push(item.nseKey, item.bseKey);
    });
    
    console.log(`📊 Total instruments to scan: ${allInstruments.length} (${filteredData.length} pairs)`);
    console.log(`🎯 Arbitrage threshold: ${(ARB_THRESHOLD * 100).toFixed(3)}%`);
    console.log(`💧 Minimum liquidity: ${MIN_LIQUIDITY.toLocaleString()} shares`);
    console.log(`📈 Maximum spread: ${MAX_SPREAD_PCT.toFixed(1)}%\n`);
    
    // Fetch LTP data for all instruments
    const ltpData = await processBatch(allInstruments);
    console.log(`✅ Fetched LTP data for ${Object.keys(ltpData).length} instruments\n`);
    
    // Fetch full market quote data for instruments with arbitrage potential
    const potentialInstruments = [];
    filteredData.forEach((item) => {
      const nseLTP = getLTPValue(ltpData, item.nseKey, item.symbol);
      const bseLTP = getLTPValue(ltpData, item.bseKey, item.symbol);
      
      if (nseLTP && bseLTP) {
        const diff = Math.abs(nseLTP - bseLTP);
        const pct = diff / Math.min(nseLTP, bseLTP);
        
        if (pct >= ARB_THRESHOLD) {
          potentialInstruments.push(item.nseKey, item.bseKey);
        }
      }
    });

    console.log(`🔍 Found ${potentialInstruments.length} instruments with arbitrage potential, fetching depth data...\n`);
    
    // Fetch full market quotes for potential arbitrage instruments
    const fullQuoteData = await processFullQuoteBatch(potentialInstruments);
    console.log(`✅ Fetched depth data for ${Object.keys(fullQuoteData).length} instruments\n`);
    
    // Analyze arbitrage opportunities with quality filters
    let opportunities = [];
    let analyzed = 0;
    let validPairs = 0;
    let rejectedByLiquidity = 0;
    let rejectedBySpread = 0;
    let rejectedByNoDepth = 0;
    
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
        
        if (pct >= ARB_THRESHOLD) {
          const direction = nseLTP > bseLTP ? "Buy BSE, Sell NSE" : "Buy NSE, Sell BSE";
          const profit = diff;
          
          // Get market depth
          const nseDepth = getMarketDepth(fullQuoteData, item.nseKey, item.symbol);
          const bseDepth = getMarketDepth(fullQuoteData, item.bseKey, item.symbol);
          
          // Calculate essential depth metrics
          const nseDepthMetrics = calculateDepthMetrics(nseDepth);
          const bseDepthMetrics = calculateDepthMetrics(bseDepth);
          
          // Check quality criteria before adding to opportunities
          if (meetsQualityCriteria(nseDepthMetrics, bseDepthMetrics, pct)) {
            const qualityScore = calculateQualityScore(nseDepthMetrics, bseDepthMetrics, pct);
            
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
              nseDepthMetrics: nseDepthMetrics,
              bseDepthMetrics: bseDepthMetrics,
              qualityScore: qualityScore,
              timestamp: new Date().toISOString()
            });
          } else {
            // Track rejection reasons for debugging
            if (!nseDepthMetrics || !bseDepthMetrics) {
              rejectedByNoDepth++;
            } else {
              const nseLiquidity = nseDepthMetrics.liquidity || 0;
              const bseLiquidity = bseDepthMetrics.liquidity || 0;
              const nseSpreadPct = nseDepthMetrics.spreadPct || 0;
              const bseSpreadPct = bseDepthMetrics.spreadPct || 0;
              
              if (nseLiquidity < MIN_LIQUIDITY || bseLiquidity < MIN_LIQUIDITY) {
                rejectedByLiquidity++;
              }
              if (nseSpreadPct > MAX_SPREAD_PCT || bseSpreadPct > MAX_SPREAD_PCT) {
                rejectedBySpread++;
              }
            }
          }
        }
      }
    });
    
    console.log(`📊 Analysis complete: ${validPairs} valid pairs out of ${filteredData.length} total pairs`);
    console.log(`🔍 Quality filtering results:`);
    console.log(`   ✅ Accepted opportunities: ${opportunities.length}`);
    console.log(`   ❌ Rejected by no depth data: ${rejectedByNoDepth}`);
    console.log(`   ❌ Rejected by low liquidity: ${rejectedByLiquidity}`);
    console.log(`   ❌ Rejected by high spread: ${rejectedBySpread}\n`);
    
    // Sort opportunities by quality score (highest first)
    opportunities.sort((a, b) => b.qualityScore - a.qualityScore);
    
    // Display results
    console.log("=".repeat(100));
    console.log("🚀 HIGH-QUALITY ARBITRAGE OPPORTUNITIES");
    console.log("=".repeat(100));
    
    if (opportunities.length === 0) {
      console.log(`❌ No high-quality arbitrage opportunities found.`);
      console.log(`   Try relaxing the filters:`);
      console.log(`   - Lower minimum liquidity (currently ${MIN_LIQUIDITY.toLocaleString()} shares)`);
      console.log(`   - Increase maximum spread (currently ${MAX_SPREAD_PCT.toFixed(1)}%)`);
      console.log(`   - Lower arbitrage threshold (currently ${(ARB_THRESHOLD * 100).toFixed(3)}%)`);
    } else {
      console.log(`✅ Found ${opportunities.length} high-quality arbitrage opportunities:\n`);
      
      opportunities.forEach((opp, index) => {
        console.log(`${index + 1}. ${opp.symbol} (Quality Score: ${opp.qualityScore.toFixed(1)})`);
        console.log("─".repeat(60));
        
        // Basic arbitrage info
        console.log(`💰 ARBITRAGE OPPORTUNITY:`);
        console.log(`   📊 NSE: ₹${opp.nseLTP.toFixed(2)} | BSE: ₹${opp.bseLTP.toFixed(2)}`);
        console.log(`   💰 Difference: ₹${opp.diff.toFixed(2)} (${(opp.pct * 100).toFixed(3)}%)`);
        console.log(`   🎯 Action: ${opp.direction}`);
        console.log(`   📈 Potential Profit: ₹${opp.profit.toFixed(2)} per share`);
        
        // NSE Essential Metrics
        if (opp.nseDepthMetrics) {
          console.log(`\n📋 NSE ESSENTIAL METRICS:`);
          console.log(`   📊 Total Buy Qty: ${opp.nseDepthMetrics.totalBuyQty?.toLocaleString() || 'N/A'}`);
          console.log(`   📊 Total Sell Qty: ${opp.nseDepthMetrics.totalSellQty?.toLocaleString() || 'N/A'}`);
          console.log(`   💰 Avg Buy Price: ₹${opp.nseDepthMetrics.avgBuyPrice?.toFixed(2) || 'N/A'}`);
          console.log(`   💰 Avg Sell Price: ₹${opp.nseDepthMetrics.avgSellPrice?.toFixed(2) || 'N/A'}`);
          console.log(`   📈 Spread: ₹${opp.nseDepthMetrics.spread?.toFixed(2) || 'N/A'} (${opp.nseDepthMetrics.spreadPct?.toFixed(2) || 'N/A'}%)`);
          console.log(`   💧 Liquidity: ${opp.nseDepthMetrics.liquidity?.toLocaleString() || 'N/A'} shares`);
        }
        
        // BSE Essential Metrics
        if (opp.bseDepthMetrics) {
          console.log(`\n📋 BSE ESSENTIAL METRICS:`);
          console.log(`   📊 Total Buy Qty: ${opp.bseDepthMetrics.totalBuyQty?.toLocaleString() || 'N/A'}`);
          console.log(`   📊 Total Sell Qty: ${opp.bseDepthMetrics.totalSellQty?.toLocaleString() || 'N/A'}`);
          console.log(`   💰 Avg Buy Price: ₹${opp.bseDepthMetrics.avgBuyPrice?.toFixed(2) || 'N/A'}`);
          console.log(`   💰 Avg Sell Price: ₹${opp.bseDepthMetrics.avgSellPrice?.toFixed(2) || 'N/A'}`);
          console.log(`   📈 Spread: ₹${opp.bseDepthMetrics.spread?.toFixed(2) || 'N/A'} (${opp.bseDepthMetrics.spreadPct?.toFixed(2) || 'N/A'}%)`);
          console.log(`   💧 Liquidity: ${opp.bseDepthMetrics.liquidity?.toLocaleString() || 'N/A'} shares`);
        }
        
        console.log(`\n🔑 Instrument Keys:`);
        console.log(`   NSE: ${opp.nseKey}`);
        console.log(`   BSE: ${opp.bseKey}\n`);
      });
      
      // Summary statistics
      const avgDiff = opportunities.reduce((sum, opp) => sum + opp.pct, 0) / opportunities.length;
      const totalProfit = opportunities.reduce((sum, opp) => sum + opp.profit, 0);
      const avgQualityScore = opportunities.reduce((sum, opp) => sum + opp.qualityScore, 0) / opportunities.length;
      
      console.log("📊 SUMMARY:");
      console.log(`   Total Opportunities: ${opportunities.length}`);
      console.log(`   Average Difference: ${(avgDiff * 100).toFixed(3)}%`);
      console.log(`   Average Quality Score: ${avgQualityScore.toFixed(1)}`);
      console.log(`   Total Potential Profit: ₹${totalProfit.toFixed(2)} per share`);
      console.log(`   Filters Applied:`);
      console.log(`     - Arbitrage Threshold: ${(ARB_THRESHOLD * 100).toFixed(3)}%`);
      console.log(`     - Minimum Liquidity: ${MIN_LIQUIDITY.toLocaleString()} shares`);
      console.log(`     - Maximum Spread: ${MAX_SPREAD_PCT.toFixed(1)}%`);
    }
    
    // Save detailed results
    const now = new Date();
    const timestamp = now.toTimeString().split(' ')[0].replace(/:/g, '-'); // Format: HH-MM-SS
    const arbitrageFile = path.join(__dirname, `BestResults/arbitrage_${timestamp}.json`);
    
    const arbitrageData = {
      timestamp: now.toISOString(),
      filters: {
        arbitrageThreshold: ARB_THRESHOLD,
        minLiquidity: MIN_LIQUIDITY,
        maxSpreadPct: MAX_SPREAD_PCT
      },
      totalInstruments: filteredData.length,
      validPairs: validPairs,
      opportunitiesFound: opportunities.length,
      rejectedByNoDepth: rejectedByNoDepth,
      rejectedByLiquidity: rejectedByLiquidity,
      rejectedBySpread: rejectedBySpread,
      opportunities: opportunities,
      summary: {
        averageDifference: opportunities.length > 0 ? opportunities.reduce((sum, opp) => sum + opp.pct, 0) / opportunities.length : 0,
        averageQualityScore: opportunities.length > 0 ? opportunities.reduce((sum, opp) => sum + opp.qualityScore, 0) / opportunities.length : 0,
        totalProfit: opportunities.reduce((sum, opp) => sum + opp.profit, 0),
        maxDifference: opportunities.length > 0 ? Math.max(...opportunities.map(opp => opp.pct)) : 0
      }
    };
    
    fs.writeFileSync(arbitrageFile, JSON.stringify(arbitrageData, null, 2));
    
    console.log("\n" + "=".repeat(100));
    console.log("✅ HIGH-QUALITY ARBITRAGE SCAN COMPLETE");
    console.log("=".repeat(100));
    console.log(`💾 Detailed results saved to: ${arbitrageFile}`);
    console.log(`📊 Total pairs analyzed: ${filteredData.length}`);
    console.log(`📊 Valid pairs with data: ${validPairs}`);
    console.log(`⏰ Scan completed at: ${now.toLocaleString()}`);
    
    // Save top opportunities to a separate file
    if (opportunities.length > 0) {
      const topOpportunitiesFile = path.join(__dirname, `top_arbitrage_${timestamp}.json`);
      const top10 = opportunities.slice(0, 10);
      fs.writeFileSync(topOpportunitiesFile, JSON.stringify(top10, null, 2));
      console.log(`📋 Top 10 opportunities saved to: ${topOpportunitiesFile}`);
    }
    
  } catch (error) {
    console.error("❌ Error during arbitrage scan:", error.message);
  }
}

// === Function to set custom threshold ===
function setThreshold(threshold) {
  if (threshold && !isNaN(threshold)) {
    ARB_THRESHOLD = parseFloat(threshold);
    console.log(`🎯 Arbitrage threshold set to: ${(ARB_THRESHOLD * 100).toFixed(3)}%`);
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
    
    await scanArbitrageWithDepth();
    
  } catch (error) {
    console.error("An error occurred:", error);
  }
})();

