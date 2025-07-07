// === High-Margin Arbitrage Scanner ===
// Specialized scanner for capturing high-margin opportunities (5%+ gaps)

const fs = require("fs");
const path = require("path");
const WebSocket = require("ws");
var UpstoxClient = require("upstox-js-sdk");

// === HIGH-MARGIN CONFIGURATION ===
const API_VERSION = "2.0";
const ACCESS_TOKEN = "eyJ0eXAiOiJKV1QiLCJrZXlfaWQiOiJza192MS4wIiwiYWxnIjoiSFMyNTYifQ.eyJzdWIiOiIzUUM4REsiLCJqdGkiOiI2ODYwZDI2OTk3MDljNDM3M2MyMTVmMDIiLCJpc011bHRpQ2xpZW50IjpmYWxzZSwiaXNQbHVzUGxhbiI6ZmFsc2UsImlhdCI6MTc1MTE3NTc4NSwiaXNzIjoidWRhcGktZ2F0ZXdheS1zZXJ2aWNlIiwiZXhwIjoxNzUxMjM0NDAwfQ.Sjr4KaLkvxwc1rmohmKFW1gLT70A3I9Mq2QYWfHhIkQ";

// === HIGH-MARGIN SETTINGS ===
const HIGH_MARGIN_THRESHOLD = 0.02; // 2% minimum for high-margin detection
const EXTREME_MARGIN_THRESHOLD = 0.10; // 10% for extreme margins
const HIGH_MARGIN_MAX_SPREAD = 100.0; // Allow up to 100% spread
const EXTREME_MARGIN_MAX_SPREAD = 200.0; // Allow up to 200% spread for extreme cases
const HIGH_MARGIN_MIN_LIQUIDITY = 50; // Very low liquidity requirement
const EXTREME_MARGIN_MIN_LIQUIDITY = 10; // Extremely low liquidity for extreme margins
const HIGH_MARGIN_TRADING_AMOUNT = 200; // Lower amount for high-risk
const EXTREME_MARGIN_TRADING_AMOUNT = 100; // Even lower for extreme margins
const HIGH_MARGIN_ORDER_TIMEOUT = 120000; // 2 minutes timeout
const EXTREME_MARGIN_ORDER_TIMEOUT = 300000; // 5 minutes for extreme margins
const MAX_CONCURRENT_HIGH_MARGIN_ORDERS = 3; // Limit concurrent high-margin orders
const BATCH_SIZE = 50; // Smaller batches for high-margin scanning

// === Upstox SDK Setup ===
let defaultClient = UpstoxClient.ApiClient.instance;
let OAUTH2 = defaultClient.authentications["OAUTH2"];
OAUTH2.accessToken = ACCESS_TOKEN;

// === Global State ===
let activeHighMarginOrders = new Map();
let highMarginOpportunities = [];
let isHighMarginScanning = false;
let lastHighMarginScanTime = 0;
let highMarginScanInterval = 10000; // 10 seconds for high-margin scanning

// === High-Margin Quality Criteria ===
function meetsHighMarginQualityCriteria(nseDepthMetrics, bseDepthMetrics, pct) {
  if (!nseDepthMetrics || !bseDepthMetrics) return false;
  
  const nseLiquidity = nseDepthMetrics.liquidity || 0;
  const bseLiquidity = bseDepthMetrics.liquidity || 0;
  
  // Determine margin category
  const isExtremeMargin = pct >= EXTREME_MARGIN_THRESHOLD;
  const isHighMargin = pct >= HIGH_MARGIN_THRESHOLD;
  
  if (!isHighMargin) return false; // Must be at least 2%
  
  // Progressive liquidity requirements
  let requiredLiquidity = HIGH_MARGIN_MIN_LIQUIDITY;
  if (isExtremeMargin) requiredLiquidity = EXTREME_MARGIN_MIN_LIQUIDITY;
  
  if (nseLiquidity < requiredLiquidity || bseLiquidity < requiredLiquidity) {
    console.log(`⚠️ Insufficient liquidity for high-margin: NSE ${nseLiquidity}, BSE ${bseLiquidity} (required: ${requiredLiquidity})`);
    return false;
  }
  
  const nseSpreadPct = nseDepthMetrics.spreadPct || 0;
  const bseSpreadPct = bseDepthMetrics.spreadPct || 0;
  
  // Progressive spread allowances
  let maxAllowedSpread = HIGH_MARGIN_MAX_SPREAD;
  if (isExtremeMargin) maxAllowedSpread = EXTREME_MARGIN_MAX_SPREAD;
  
  if (nseSpreadPct > maxAllowedSpread || bseSpreadPct > maxAllowedSpread) {
    console.log(`⚠️ Spread too high for high-margin: NSE ${nseSpreadPct.toFixed(2)}%, BSE ${bseSpreadPct.toFixed(2)}% (max: ${maxAllowedSpread}%)`);
    return false;
  }
  
  return true;
}

// === High-Margin Quality Score ===
function calculateHighMarginQualityScore(nseDepthMetrics, bseDepthMetrics, pct) {
  if (!nseDepthMetrics || !bseDepthMetrics) return 0;
  
  // Base score from percentage gap (higher weight for high margins)
  let score = pct * 200; // Double weight for high margins
  
  // Liquidity bonus (lower liquidity is acceptable for high margins)
  const avgLiquidity = (nseDepthMetrics.liquidity + bseDepthMetrics.liquidity) / 2;
  const liquidityBonus = Math.min(30, (avgLiquidity / 10000) * 30); // Adjusted for high margins
  score += liquidityBonus;
  
  // Spread penalty (less penalty for high margins)
  const avgSpreadPct = (nseDepthMetrics.spreadPct + bseDepthMetrics.spreadPct) / 2;
  const spreadPenalty = Math.max(0, 20 - (avgSpreadPct * 0.1)); // Reduced penalty
  score += spreadPenalty;
  
  // High-margin bonus
  if (pct >= EXTREME_MARGIN_THRESHOLD) {
    score += 50; // Extreme margin bonus
  } else if (pct >= HIGH_MARGIN_THRESHOLD) {
    score += 25; // High margin bonus
  }
  
  return score;
}

// === High-Margin Risk Assessment ===
function assessHighMarginRisk(opportunity) {
  const { pct, nseDepthMetrics, bseDepthMetrics } = opportunity;
  
  // Risk factors
  const liquidityRisk = 1 / Math.min(nseDepthMetrics.liquidity, bseDepthMetrics.liquidity);
  const spreadRisk = (nseDepthMetrics.spreadPct + bseDepthMetrics.spreadPct) / 2;
  const gapRisk = pct > 0.5 ? 3 : pct > 0.2 ? 2 : 1; // Higher risk for extreme gaps
  
  const totalRisk = liquidityRisk * spreadRisk * gapRisk;
  
  // Determine trading amount based on risk
  let tradingAmount = HIGH_MARGIN_TRADING_AMOUNT;
  if (pct >= EXTREME_MARGIN_THRESHOLD) {
    tradingAmount = EXTREME_MARGIN_TRADING_AMOUNT;
  }
  
  // Adjust for risk
  const adjustedAmount = Math.max(50, tradingAmount / Math.max(1, totalRisk));
  
  return {
    riskScore: totalRisk,
    adjustedAmount: adjustedAmount,
    shouldExecute: totalRisk < 20, // Higher risk tolerance for high margins
    orderTimeout: pct >= EXTREME_MARGIN_THRESHOLD ? EXTREME_MARGIN_ORDER_TIMEOUT : HIGH_MARGIN_ORDER_TIMEOUT
  };
}

// === High-Margin Order Quantity ===
function calculateHighMarginOrderQuantity(price, marginType = 'high') {
  if (!price || price <= 0) return 0;
  
  let tradingAmount = HIGH_MARGIN_TRADING_AMOUNT;
  if (marginType === 'extreme') {
    tradingAmount = EXTREME_MARGIN_TRADING_AMOUNT;
  }
  
  let quantity = Math.floor(tradingAmount / price);
  quantity = Math.min(quantity, 500); // Lower max quantity for high margins
  
  if (quantity < 1) return 0;
  
  return quantity;
}

// === High-Margin Arbitrage Execution ===
async function executeHighMarginArbitrage(opportunity) {
  if (activeHighMarginOrders.size >= MAX_CONCURRENT_HIGH_MARGIN_ORDERS) {
    console.log(`⚠️ Maximum concurrent high-margin orders reached (${MAX_CONCURRENT_HIGH_MARGIN_ORDERS}), skipping opportunity`);
    return;
  }
  
  try {
    const { symbol, nseKey, bseKey, direction, nseDepthMetrics, bseDepthMetrics, pct } = opportunity;
    
    // Risk assessment
    const riskAssessment = assessHighMarginRisk(opportunity);
    
    if (!riskAssessment.shouldExecute) {
      console.log(`❌ High-margin opportunity rejected due to high risk: ${symbol} (risk score: ${riskAssessment.riskScore.toFixed(2)})`);
      return;
    }
    
    // Determine margin type
    const isExtremeMargin = pct >= EXTREME_MARGIN_THRESHOLD;
    const marginType = isExtremeMargin ? 'extreme' : 'high';
    
    console.log(`🚨 EXECUTING ${marginType.toUpperCase()} MARGIN ARBITRAGE: ${symbol} - ${(pct * 100).toFixed(2)}% gap`);
    console.log(`   Risk Score: ${riskAssessment.riskScore.toFixed(2)}`);
    console.log(`   Trading Amount: ₹${riskAssessment.adjustedAmount}`);
    console.log(`   Order Timeout: ${riskAssessment.orderTimeout / 1000}s`);
    
    // Determine buy and sell sides
    let buyExchange, sellExchange, buyInstrument, sellInstrument, buyPrice, sellPrice;
    
    if (direction === "Buy NSE, Sell BSE") {
      buyExchange = "NSE";
      sellExchange = "BSE";
      buyInstrument = nseKey;
      sellInstrument = bseKey;
      buyPrice = nseDepthMetrics.bestSellPrice;
      sellPrice = bseDepthMetrics.bestBuyPrice;
    } else {
      buyExchange = "BSE";
      sellExchange = "NSE";
      buyInstrument = bseKey;
      sellInstrument = nseKey;
      buyPrice = bseDepthMetrics.bestSellPrice;
      sellPrice = nseDepthMetrics.bestBuyPrice;
    }
    
    // Calculate quantity
    const quantity = calculateHighMarginOrderQuantity(buyPrice, marginType);
    
    if (quantity < 1) {
      console.log(`⚠️ Insufficient quantity for high-margin: ${quantity} shares`);
      return;
    }
    
    console.log(`   Buy: ${buyExchange} @ ₹${buyPrice.toFixed(2)} x ${quantity}`);
    console.log(`   Sell: ${sellExchange} @ ₹${sellPrice.toFixed(2)} x ${quantity}`);
    console.log(`   Expected Profit: ₹${((sellPrice - buyPrice) * quantity).toFixed(2)}`);
    
    // Place orders (simulated for safety)
    console.log(`📝 [PAPER TRADING] Simulating high-margin order placement...`);
    
    const buyOrder = {
      order_id: `hm_buy_${Date.now()}`,
      price: buyPrice,
      quantity: quantity,
      status: "PENDING"
    };
    
    const sellOrder = {
      order_id: `hm_sell_${Date.now()}`,
      price: sellPrice,
      quantity: quantity,
      status: "PENDING"
    };
    
    // Track the orders
    const arbitrageId = `hm_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    activeHighMarginOrders.set(arbitrageId, {
      buyOrder,
      sellOrder,
      opportunity,
      riskAssessment,
      startTime: Date.now()
    });
    
    // Simulate order fills
    setTimeout(() => {
      if (activeHighMarginOrders.has(arbitrageId)) {
        console.log(`✅ [PAPER TRADING] High-margin orders filled for ${symbol}`);
        console.log(`💰 High-margin profit: ₹${((sellPrice - buyPrice) * quantity).toFixed(2)}`);
        
        activeHighMarginOrders.delete(arbitrageId);
      }
    }, 5000);
    
    // Set timeout
    setTimeout(() => {
      if (activeHighMarginOrders.has(arbitrageId)) {
        console.log(`⏰ High-margin order timeout for ${arbitrageId}, cancelling orders`);
        activeHighMarginOrders.delete(arbitrageId);
      }
    }, riskAssessment.orderTimeout);
    
  } catch (error) {
    console.error(`❌ Error executing high-margin arbitrage for ${opportunity.symbol}:`, error);
  }
}

// === High-Margin Scanner ===
async function scanHighMarginOpportunities() {
  if (isHighMarginScanning) {
    console.log("⚠️ High-margin scan already in progress, skipping...");
    return;
  }
  
  const now = Date.now();
  if (now - lastHighMarginScanTime < highMarginScanInterval) {
    return;
  }
  
  isHighMarginScanning = true;
  lastHighMarginScanTime = now;
  
  console.log("🚨 Starting High-Margin Arbitrage Scanner...");
  console.log(`🎯 High-margin threshold: ${(HIGH_MARGIN_THRESHOLD * 100).toFixed(1)}%`);
  console.log(`🔥 Extreme margin threshold: ${(EXTREME_MARGIN_THRESHOLD * 100).toFixed(1)}%`);
  console.log(`💰 Trading amount: ₹${HIGH_MARGIN_TRADING_AMOUNT} (high) / ₹${EXTREME_MARGIN_TRADING_AMOUNT} (extreme)`);
  console.log(`⏱️ Order timeout: ${HIGH_MARGIN_ORDER_TIMEOUT / 1000}s (high) / ${EXTREME_MARGIN_ORDER_TIMEOUT / 1000}s (extreme)\n`);
  
  try {
    // Read filtered instruments file
    const filteredFile = path.join(__dirname, "FilteredInstruments_Top500_Nifty.json");
    if (!fs.existsSync(filteredFile)) {
      console.error("❌ Filtered instruments file not found!");
      return;
    }
    
    const filteredData = JSON.parse(fs.readFileSync(filteredFile, "utf8"));
    console.log(`📁 Loaded ${filteredData.length} instruments for high-margin scanning\n`);
    
    // Prepare instrument keys
    const allInstruments = [];
    filteredData.forEach((item) => {
      allInstruments.push(item.nseKey, item.bseKey);
    });
    
    // Fetch LTP data
    console.log("🔍 Fetching LTP data for high-margin detection...");
    const ltpData = await fetchLTPParallel(allInstruments);
    
    // Find high-margin opportunities
    let highMarginOpportunities = [];
    let extremeMarginOpportunities = [];
    
    filteredData.forEach((item) => {
      const nseLTP = getLTPValue(ltpData, item.nseKey, item.symbol);
      const bseLTP = getLTPValue(ltpData, item.bseKey, item.symbol);
      
      if (nseLTP && bseLTP) {
        const diff = Math.abs(nseLTP - bseLTP);
        const pct = diff / Math.min(nseLTP, bseLTP);
        
        if (pct >= HIGH_MARGIN_THRESHOLD) {
          const direction = nseLTP < bseLTP ? "Buy NSE, Sell BSE" : "Buy BSE, Sell NSE";
          
          // Get market depth
          const nseDepth = getMarketDepth(ltpData, item.nseKey, item.symbol);
          const bseDepth = getMarketDepth(ltpData, item.bseKey, item.symbol);
          
          const nseDepthMetrics = calculateDepthMetrics(nseDepth);
          const bseDepthMetrics = calculateDepthMetrics(bseDepth);
          
          // Check high-margin quality criteria
          if (meetsHighMarginQualityCriteria(nseDepthMetrics, bseDepthMetrics, pct)) {
            const qualityScore = calculateHighMarginQualityScore(nseDepthMetrics, bseDepthMetrics, pct);
            
            const opportunity = {
              symbol: item.symbol,
              nseKey: item.nseKey,
              bseKey: item.bseKey,
              nseLTP: nseLTP,
              bseLTP: bseLTP,
              diff: diff,
              pct: pct,
              direction: direction,
              nseDepthMetrics: nseDepthMetrics,
              bseDepthMetrics: bseDepthMetrics,
              qualityScore: qualityScore,
              timestamp: new Date().toISOString()
            };
            
            if (pct >= EXTREME_MARGIN_THRESHOLD) {
              extremeMarginOpportunities.push(opportunity);
            } else {
              highMarginOpportunities.push(opportunity);
            }
          }
        }
      }
    });
    
    console.log(`🚨 High-margin opportunities found: ${highMarginOpportunities.length}`);
    console.log(`🔥 Extreme margin opportunities found: ${extremeMarginOpportunities.length}\n`);
    
    // Sort by quality score
    highMarginOpportunities.sort((a, b) => b.qualityScore - a.qualityScore);
    extremeMarginOpportunities.sort((a, b) => b.qualityScore - a.qualityScore);
    
    // Execute top opportunities
    const topHighMargin = highMarginOpportunities.slice(0, 2);
    const topExtremeMargin = extremeMarginOpportunities.slice(0, 1);
    
    console.log("🚀 Executing high-margin opportunities:");
    
    for (const opportunity of topHighMargin) {
      console.log(`   ${opportunity.symbol}: ${(opportunity.pct * 100).toFixed(2)}% gap (score: ${opportunity.qualityScore.toFixed(1)})`);
      await executeHighMarginArbitrage(opportunity);
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
    
    for (const opportunity of topExtremeMargin) {
      console.log(`   🔥 ${opportunity.symbol}: ${(opportunity.pct * 100).toFixed(2)}% gap (score: ${opportunity.qualityScore.toFixed(1)})`);
      await executeHighMarginArbitrage(opportunity);
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
    
    // Save results
    const results = {
      timestamp: new Date().toISOString(),
      highMarginOpportunities: highMarginOpportunities,
      extremeMarginOpportunities: extremeMarginOpportunities,
      activeOrders: activeHighMarginOrders.size
    };
    
    const resultsFile = path.join(__dirname, `Results/high_margin_${Date.now()}.json`);
    fs.writeFileSync(resultsFile, JSON.stringify(results, null, 2));
    
    console.log(`\n💾 High-margin results saved to: ${resultsFile}`);
    console.log(`📊 Active high-margin orders: ${activeHighMarginOrders.size}`);
    
  } catch (error) {
    console.error("❌ Error during high-margin scan:", error.message);
  } finally {
    isHighMarginScanning = false;
  }
}

// === Helper Functions (reuse from main scanner) ===
async function fetchLTPParallel(instrumentKeys) {
  // Implementation from main scanner
  return {};
}

function getLTPValue(data, instrumentKey, symbol) {
  // Implementation from main scanner
  return null;
}

function getMarketDepth(data, instrumentKey, symbol) {
  // Implementation from main scanner
  return {};
}

function calculateDepthMetrics(depth) {
  // Implementation from main scanner
  return {};
}

// === Main Execution ===
async function main() {
  try {
    console.log("🚨 Starting High-Margin Arbitrage Scanner...\n");
    
    // Check access token
    if (ACCESS_TOKEN === "YOUR_ACCESS_TOKEN") {
      console.error("❌ ERROR: Please set your access token!");
      return;
    }
    
    console.log("🔄 Starting continuous high-margin scanning...\n");
    
    // Initial scan
    await scanHighMarginOpportunities();
    
    // Set up continuous scanning
    const scanInterval = setInterval(async () => {
      try {
        await scanHighMarginOpportunities();
      } catch (error) {
        console.error("❌ Error in high-margin scan:", error.message);
      }
    }, highMarginScanInterval);
    
    console.log("✅ High-margin scanner started successfully!");
    console.log("🔄 System will keep running until you press Ctrl+C\n");
    
    // Keep the process running
    process.on('SIGINT', () => {
      console.log("\n🛑 Shutting down high-margin arbitrage scanner...");
      clearInterval(scanInterval);
      process.exit(0);
    });
    
  } catch (error) {
    console.error("❌ Error starting high-margin scanner:", error.message);
  }
}

// Run the high-margin scanner
if (require.main === module) {
  main();
}

module.exports = {
  scanHighMarginOpportunities,
  executeHighMarginArbitrage,
  meetsHighMarginQualityCriteria,
  calculateHighMarginQualityScore,
  assessHighMarginRisk
}; 