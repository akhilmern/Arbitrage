// Import required modules
const fs = require("fs");
const path = require("path");
const WebSocket = require("ws");
var UpstoxClient = require("upstox-js-sdk");

// === CONFIGURATION ===
const API_VERSION = "2.0";
const ACCESS_TOKEN = "eyJ0eXAiOiJKV1QiLCJrZXlfaWQiOiJza192MS4wIiwiYWxnIjoiSFMyNTYifQ.eyJzdWIiOiIzUUM4REsiLCJqdGkiOiI2ODYwZDI2OTk3MDljNDM3M2MyMTVmMDIiLCJpc011bHRpQ2xpZW50IjpmYWxzZSwiaXNQbHVzUGxhbiI6ZmFsc2UsImlhdCI6MTc1MTE3NTc4NSwiaXNzIjoidWRhcGktZ2F0ZXdheS1zZXJ2aWNlIiwiZXhwIjoxNzUxMjM0NDAwfQ.Sjr4KaLkvxwc1rmohmKFW1gLT70A3I9Mq2QYWfHhIkQ";
const ARB_THRESHOLD = 0.01; // 0.1% threshold for arbitrage
const MIN_LIQUIDITY = 1000; // Minimum liquidity (shares) - 1,000 shares
const MAX_SPREAD_PCT = 1.0; // Maximum spread percentage - 1%
const BATCH_SIZE = 100; // Batch size for API calls
const MAX_CONCURRENT_ORDERS = 5; // Maximum concurrent arbitrage orders
const ORDER_TIMEOUT = 30000; // 30 seconds timeout for orders
const SCAN_INTERVAL = 5000; // 5 seconds between scans

// === Upstox SDK Setup ===
let defaultClient = UpstoxClient.ApiClient.instance;
let OAUTH2 = defaultClient.authentications["OAUTH2"];
OAUTH2.accessToken = ACCESS_TOKEN;

// === Global State ===
let portfolioStreamer = null;
let marketDataStreamer = null;
let activeOrders = new Map(); // orderId -> {buyOrder, sellOrder, opportunity, startTime}
let orderStatus = new Map(); // orderId -> {buy_status, sell_status, both_filled}
let isScanning = false;
let lastScanTime = 0;

// === WebSocket Setup ===
async function setupWebSockets() {
  try {
    // Setup Portfolio Streamer for order updates
    portfolioStreamer = new UpstoxClient.PortfolioDataStreamer(true, false, false, false);
    
    portfolioStreamer.on("open", () => {
      console.log("✅ Portfolio WebSocket connected");
    });
    
    portfolioStreamer.on("message", (data) => {
      handleOrderUpdate(data);
    });
    
    portfolioStreamer.on("error", (error) => {
      console.error("❌ Portfolio WebSocket error:", error);
    });
    
    portfolioStreamer.on("close", () => {
      console.log("⚠️ Portfolio WebSocket disconnected, reconnecting...");
      setTimeout(setupWebSockets, 5000);
    });
    
    await portfolioStreamer.connect();
    
    // Setup Market Data Streamer for real-time prices
    marketDataStreamer = new UpstoxClient.MarketDataStreamer();
    
    marketDataStreamer.on("open", () => {
      console.log("✅ Market Data WebSocket connected");
    });
    
    marketDataStreamer.on("message", (data) => {
      handleMarketDataUpdate(data);
    });
    
    marketDataStreamer.on("error", (error) => {
      console.error("❌ Market Data WebSocket error:", error);
    });
    
    marketDataStreamer.on("close", () => {
      console.log("⚠️ Market Data WebSocket disconnected, reconnecting...");
      setTimeout(setupWebSockets, 5000);
    });
    
    await marketDataStreamer.connect();
    
  } catch (error) {
    console.error("❌ Error setting up WebSockets:", error);
    setTimeout(setupWebSockets, 10000);
  }
}

// === Order Management ===
function handleOrderUpdate(data) {
  try {
    const update = JSON.parse(data.toString());
    
    if (update.type === "order") {
      const orderId = update.data.order_id;
      const status = update.data.status;
      
      if (activeOrders.has(orderId)) {
        const orderInfo = activeOrders.get(orderId);
        const orderStatusInfo = orderStatus.get(orderId) || { buy_status: { filled: false }, sell_status: { filled: false }, both_filled: false };
        
        // Update order status based on transaction type
        if (update.data.transaction_type === "BUY") {
          orderStatusInfo.buy_status = { filled: status === "COMPLETE" };
        } else if (update.data.transaction_type === "SELL") {
          orderStatusInfo.sell_status = { filled: status === "COMPLETE" };
        }
        
        // Check if both orders are filled
        orderStatusInfo.both_filled = orderStatusInfo.buy_status.filled && orderStatusInfo.sell_status.filled;
        
        orderStatus.set(orderId, orderStatusInfo);
        
        console.log(`📊 Order Update - ID: ${orderId}, Status: ${status}, Buy: ${orderStatusInfo.buy_status.filled}, Sell: ${orderStatusInfo.sell_status.filled}`);
        
        // Handle order completion logic
        handleOrderCompletion(orderId, orderStatusInfo);
      }
    }
  } catch (error) {
    console.error("❌ Error parsing order update:", error);
  }
}

function handleOrderCompletion(orderId, orderStatusInfo) {
  const orderInfo = activeOrders.get(orderId);
  if (!orderInfo) return;
  
  const { buy_status, sell_status, both_filled } = orderStatusInfo;
  
  if (buy_status.filled && !sell_status.filled) {
    console.log(`⚠️ Buy order filled but sell order pending for ${orderId}, cancelling sell order`);
    cancelOrder(orderInfo.sellOrder.order_id);
  } else if (sell_status.filled && !buy_status.filled) {
    console.log(`⚠️ Sell order filled but buy order pending for ${orderId}, cancelling buy order`);
    cancelOrder(orderInfo.buyOrder.order_id);
  } else if (both_filled) {
    console.log(`✅ Both orders completed successfully for ${orderId}`);
    const profit = calculateProfit(orderInfo.opportunity, orderInfo.buyOrder, orderInfo.sellOrder);
    console.log(`💰 Arbitrage Profit: ₹${profit.toFixed(2)}`);
    
    // Clean up completed order
    activeOrders.delete(orderId);
    orderStatus.delete(orderId);
  }
}

function calculateProfit(opportunity, buyOrder, sellOrder) {
  // Calculate actual profit based on executed prices
  const buyPrice = buyOrder.average_price || buyOrder.price;
  const sellPrice = sellOrder.average_price || sellOrder.price;
  const quantity = Math.min(buyOrder.quantity, sellOrder.quantity);
  
  return (sellPrice - buyPrice) * quantity;
}

// === Market Data Handling ===
function handleMarketDataUpdate(data) {
  // Handle real-time market data updates
  // This can be used for dynamic arbitrage detection
}

// === High-Performance LTP Fetching ===
async function fetchLTPParallel(instrumentKeys) {
  const batches = [];
  for (let i = 0; i < instrumentKeys.length; i += BATCH_SIZE) {
    batches.push(instrumentKeys.slice(i, i + BATCH_SIZE));
  }
  
  const results = {};
  
  // Process batches in parallel with rate limiting
  const batchPromises = batches.map(async (batch, index) => {
    // Add small delay between batches to avoid rate limiting
    if (index > 0) {
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    
    try {
      const batchData = await fetchLTP(batch);
      Object.assign(results, batchData);
    } catch (error) {
      console.error(`❌ Error in batch ${index + 1}:`, error.message);
    }
  });
  
  await Promise.all(batchPromises);
  return results;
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

// === High-Performance Full Quote Fetching ===
async function fetchFullQuoteParallel(instrumentKeys) {
  const batches = [];
  for (let i = 0; i < instrumentKeys.length; i += BATCH_SIZE) {
    batches.push(instrumentKeys.slice(i, i + BATCH_SIZE));
  }
  
  const results = {};
  
  // Process batches in parallel with rate limiting
  const batchPromises = batches.map(async (batch, index) => {
    // Add delay between batches for full quote API
    if (index > 0) {
      await new Promise(resolve => setTimeout(resolve, 200));
    }
    
    try {
      const batchData = await fetchFullMarketQuote(batch);
      Object.assign(results, batchData);
    } catch (error) {
      console.error(`❌ Error in full quote batch ${index + 1}:`, error.message);
    }
  });
  
  await Promise.all(batchPromises);
  return results;
}

async function fetchFullMarketQuote(instrumentKeys) {
  return new Promise((resolve, reject) => {
    let apiInstance = new UpstoxClient.MarketQuoteApi();
    const symbols = instrumentKeys.join(',');
    
    apiInstance.getFullMarketQuote(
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

// === Helper Functions (same as before) ===
function getLTPValue(data, instrumentKey, symbol) {
  if (!data) return null;
  
  const possibleKeys = [
    instrumentKey,
    `${instrumentKey.split('|')[0]}:${symbol}`,
    symbol,
    instrumentKey.replace('|', ':')
  ];
  
  for (const key of possibleKeys) {
    if (data[key] && data[key].lastPrice !== undefined) {
      return data[key].lastPrice;
    }
  }
  
  return null;
}

function getMarketDepth(data, instrumentKey, symbol) {
  if (!data) return null;
  
  const possibleKeys = [
    instrumentKey,
    `${instrumentKey.split('|')[0]}:${symbol}`,
    symbol,
    instrumentKey.replace('|', ':')
  ];
  
  for (const key of possibleKeys) {
    if (data[key] && data[key].depth) {
      return data[key].depth;
    }
  }
  
  return null;
}

function calculateDepthMetrics(depth) {
  if (!depth) return null;
  
  const buyOrders = depth.buy || [];
  const sellOrders = depth.sell || [];
  
  const totalBuyQty = buyOrders.reduce((sum, order) => sum + order.quantity, 0);
  const totalSellQty = sellOrders.reduce((sum, order) => sum + order.quantity, 0);
  
  const buyValue = buyOrders.reduce((sum, order) => sum + (order.price * order.quantity), 0);
  const sellValue = sellOrders.reduce((sum, order) => sum + (order.price * order.quantity), 0);
  
  const avgBuyPrice = totalBuyQty > 0 ? buyValue / totalBuyQty : 0;
  const avgSellPrice = totalSellQty > 0 ? sellValue / totalSellQty : 0;
  
  // Calculate spread correctly: Best (lowest) Sell Price - Best (highest) Buy Price
  const bestSellPrice = sellOrders.length > 0 ? Math.min(...sellOrders.map(order => order.price)) : 0;
  const bestBuyPrice = buyOrders.length > 0 ? Math.max(...buyOrders.map(order => order.price)) : 0;
  const spread = bestSellPrice > 0 && bestBuyPrice > 0 ? bestSellPrice - bestBuyPrice : 0;
  const spreadPct = bestBuyPrice > 0 ? (spread / bestBuyPrice) * 100 : 0;
  
  const liquidity = Math.min(totalBuyQty, totalSellQty);
  
  return {
    totalBuyQty,
    totalSellQty,
    avgBuyPrice,
    avgSellPrice,
    bestBuyPrice,
    bestSellPrice,
    spread,
    spreadPct,
    liquidity,
    buyOrdersCount: buyOrders.length,
    sellOrdersCount: sellOrders.length
  };
}

function meetsQualityCriteria(nseDepthMetrics, bseDepthMetrics, pct) {
  if (!nseDepthMetrics || !bseDepthMetrics) return false;
  
  const nseLiquidity = nseDepthMetrics.liquidity || 0;
  const bseLiquidity = bseDepthMetrics.liquidity || 0;
  
  if (nseLiquidity < MIN_LIQUIDITY || bseLiquidity < MIN_LIQUIDITY) return false;
  
  const nseSpreadPct = nseDepthMetrics.spreadPct || 0;
  const bseSpreadPct = bseDepthMetrics.spreadPct || 0;
  
  if (nseSpreadPct > MAX_SPREAD_PCT || bseSpreadPct > MAX_SPREAD_PCT) return false;
  
  return true;
}

function calculateQualityScore(nseDepthMetrics, bseDepthMetrics, pct) {
  if (!nseDepthMetrics || !bseDepthMetrics) return 0;
  
  let score = pct * 100;
  
  const avgLiquidity = (nseDepthMetrics.liquidity + bseDepthMetrics.liquidity) / 2;
  const liquidityBonus = Math.min(20, (avgLiquidity / 100000) * 20);
  score += liquidityBonus;
  
  const avgSpreadPct = (nseDepthMetrics.spreadPct + bseDepthMetrics.spreadPct) / 2;
  const spreadBonus = Math.max(0, 10 - (avgSpreadPct * 2));
  score += spreadBonus;
  
  return score;
}

// === Order Placement ===
async function placeOrder(orderRequest) {
  return new Promise((resolve, reject) => {
    let apiInstance = new UpstoxClient.OrderApi();
    
    apiInstance.placeOrder(orderRequest, API_VERSION, (error, data, response) => {
      if (error) {
        reject(error);
      } else {
        resolve(data);
      }
    });
  });
}

async function cancelOrder(orderId) {
  return new Promise((resolve, reject) => {
    let apiInstance = new UpstoxClient.OrderApi();
    
    apiInstance.cancelOrder(orderId, API_VERSION, (error, data, response) => {
      if (error) {
        reject(error);
      } else {
        resolve(data);
      }
    });
  });
}

// === Arbitrage Execution ===
async function executeArbitrage(opportunity) {
  if (activeOrders.size >= MAX_CONCURRENT_ORDERS) {
    console.log(`⚠️ Maximum concurrent orders reached (${MAX_CONCURRENT_ORDERS}), skipping opportunity`);
    return;
  }
  
  try {
    const { symbol, nseKey, bseKey, direction, nseDepthMetrics, bseDepthMetrics } = opportunity;
    
    // Determine buy and sell sides
    let buyExchange, sellExchange, buyInstrument, sellInstrument, buyPrice, sellPrice;
    
    if (direction === "Buy BSE, Sell NSE") {
      buyExchange = "BSE";
      sellExchange = "NSE";
      buyInstrument = bseKey;
      sellInstrument = nseKey;
      buyPrice = bseDepthMetrics.bestSellPrice; // Best ask price
      sellPrice = nseDepthMetrics.bestBuyPrice; // Best bid price
    } else {
      buyExchange = "NSE";
      sellExchange = "BSE";
      buyInstrument = nseKey;
      sellInstrument = bseKey;
      buyPrice = nseDepthMetrics.bestSellPrice; // Best ask price
      sellPrice = bseDepthMetrics.bestBuyPrice; // Best bid price
    }
    
    // Calculate quantity based on liquidity
    const maxQuantity = Math.min(
      nseDepthMetrics.liquidity,
      bseDepthMetrics.liquidity,
      1000 // Maximum quantity per order
    );
    
    if (maxQuantity < 100) {
      console.log(`⚠️ Insufficient liquidity for ${symbol}, skipping`);
      return;
    }
    
    // Place buy order
    const buyOrderRequest = new UpstoxClient.PlaceOrderRequest(
      maxQuantity,
      UpstoxClient.PlaceOrderRequest.ProductEnum.D,
      UpstoxClient.PlaceOrderRequest.ValidityEnum.DAY,
      buyPrice,
      buyInstrument,
      UpstoxClient.PlaceOrderRequest.OrderTypeEnum.LIMIT,
      UpstoxClient.PlaceOrderRequest.TransactionTypeEnum.BUY,
      0,
      0.0,
      false
    );
    
    // Place sell order
    const sellOrderRequest = new UpstoxClient.PlaceOrderRequest(
      maxQuantity,
      UpstoxClient.PlaceOrderRequest.ProductEnum.D,
      UpstoxClient.PlaceOrderRequest.ValidityEnum.DAY,
      sellPrice,
      sellInstrument,
      UpstoxClient.PlaceOrderRequest.OrderTypeEnum.LIMIT,
      UpstoxClient.PlaceOrderRequest.TransactionTypeEnum.SELL,
      0,
      0.0,
      false
    );
    
    console.log(`🚀 Executing arbitrage for ${symbol}: ${direction}`);
    console.log(`   Buy: ${buyExchange} @ ₹${buyPrice.toFixed(2)} x ${maxQuantity}`);
    console.log(`   Sell: ${sellExchange} @ ₹${sellPrice.toFixed(2)} x ${maxQuantity}`);
    
    // Place both orders simultaneously
    const [buyOrder, sellOrder] = await Promise.all([
      placeOrder(buyOrderRequest),
      placeOrder(sellOrderRequest)
    ]);
    
    // Generate unique order ID for this arbitrage pair
    const arbitrageId = `arb_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    // Track the orders
    activeOrders.set(arbitrageId, {
      buyOrder,
      sellOrder,
      opportunity,
      startTime: Date.now()
    });
    
    orderStatus.set(arbitrageId, {
      buy_status: { filled: false },
      sell_status: { filled: false },
      both_filled: false
    });
    
    console.log(`✅ Orders placed successfully for ${symbol}`);
    console.log(`   Buy Order ID: ${buyOrder.order_id}`);
    console.log(`   Sell Order ID: ${sellOrder.order_id}`);
    console.log(`   Arbitrage ID: ${arbitrageId}`);
    
    // Set timeout to cancel orders if they don't fill
    setTimeout(() => {
      if (activeOrders.has(arbitrageId)) {
        console.log(`⏰ Order timeout for ${arbitrageId}, cancelling orders`);
        cancelOrder(buyOrder.order_id);
        cancelOrder(sellOrder.order_id);
        activeOrders.delete(arbitrageId);
        orderStatus.delete(arbitrageId);
      }
    }, ORDER_TIMEOUT);
    
  } catch (error) {
    console.error(`❌ Error executing arbitrage for ${opportunity.symbol}:`, error);
  }
}

// === High-Performance Arbitrage Scanner ===
async function scanArbitrageWithDepth() {
  if (isScanning) {
    console.log("⚠️ Scan already in progress, skipping...");
    return;
  }
  
  const now = Date.now();
  if (now - lastScanTime < SCAN_INTERVAL) {
    console.log("⚠️ Scan interval not met, skipping...");
    return;
  }
  
  isScanning = true;
  lastScanTime = now;
  
  console.log("🚀 Starting High-Performance Arbitrage Scanner...\n");
  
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
    
    // Fetch LTP data for all instruments in parallel
    console.log("🔍 Fetching LTP data in parallel...");
    const ltpData = await fetchLTPParallel(allInstruments);
    console.log(`✅ Fetched LTP data for ${Object.keys(ltpData).length} instruments\n`);
    
    // Find instruments with arbitrage potential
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
    
    // Fetch full market quotes for potential arbitrage instruments in parallel
    const fullQuoteData = await fetchFullQuoteParallel(potentialInstruments);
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
    
    // Execute top opportunities
    const topOpportunities = opportunities.slice(0, 3); // Execute top 3 opportunities
    
    if (topOpportunities.length > 0) {
      console.log("🚀 Executing top arbitrage opportunities:");
      for (const opportunity of topOpportunities) {
        await executeArbitrage(opportunity);
        // Small delay between executions
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }
    
    // Save results
    const now = new Date();
    const timestamp = now.toTimeString().split(' ')[0].replace(/:/g, '-');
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
      activeOrders: activeOrders.size,
      summary: {
        averageDifference: opportunities.length > 0 ? opportunities.reduce((sum, opp) => sum + opp.pct, 0) / opportunities.length : 0,
        averageQualityScore: opportunities.length > 0 ? opportunities.reduce((sum, opp) => sum + opp.qualityScore, 0) / opportunities.length : 0,
        totalProfit: opportunities.reduce((sum, opp) => sum + opp.profit, 0),
        maxDifference: opportunities.length > 0 ? Math.max(...opportunities.map(opp => opp.pct)) : 0
      }
    };
    
    fs.writeFileSync(arbitrageFile, JSON.stringify(arbitrageData, null, 2));
    
    console.log("\n" + "=".repeat(100));
    console.log("✅ HIGH-PERFORMANCE ARBITRAGE SCAN COMPLETE");
    console.log("=".repeat(100));
    console.log(`💾 Results saved to: ${arbitrageFile}`);
    console.log(`📊 Total pairs analyzed: ${filteredData.length}`);
    console.log(`📊 Valid pairs with data: ${validPairs}`);
    console.log(`🚀 Active orders: ${activeOrders.size}`);
    console.log(`⏰ Scan completed at: ${now.toLocaleString()}`);
    
  } catch (error) {
    console.error("❌ Error during arbitrage scan:", error.message);
  } finally {
    isScanning = false;
  }
}

// === Main Execution ===
async function main() {
  try {
    console.log("🚀 Starting High-Performance Arbitrage Trading System...\n");
    
    // Check if access token is set
    if (ACCESS_TOKEN === "YOUR_ACCESS_TOKEN") {
      console.error("❌ ERROR: Please set your access token!");
      return;
    }
    
    // Setup WebSockets
    await setupWebSockets();
    
    // Start continuous scanning
    console.log("🔄 Starting continuous arbitrage scanning...\n");
    
    // Initial scan
    await scanArbitrageWithDepth();
    
    // Set up periodic scanning
    setInterval(scanArbitrageWithDepth, SCAN_INTERVAL);
    
    // Keep the process running
    process.on('SIGINT', () => {
      console.log("\n🛑 Shutting down arbitrage trading system...");
      if (portfolioStreamer) portfolioStreamer.disconnect();
      if (marketDataStreamer) marketDataStreamer.disconnect();
      process.exit(0);
    });
    
  } catch (error) {
    console.error("❌ Error in main execution:", error);
  }
}

// === Run ===
(async () => {
  try {
    const args = process.argv.slice(2);
    
    // Check for threshold argument
    if (args[0] && !isNaN(args[0])) {
      ARB_THRESHOLD = parseFloat(args[0]);
      console.log(`🎯 Arbitrage threshold set to: ${(ARB_THRESHOLD * 100).toFixed(3)}%`);
    }
    
    await main();
    
  } catch (error) {
    console.error("An error occurred:", error);
  }
})();

