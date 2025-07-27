// Import required modules
const fs = require("fs");
const path = require("path");
const WebSocket = require("ws");
var UpstoxClient = require("upstox-js-sdk");

// === CONFIGURATION ===
const API_VERSION = "2.0";
const ACCESS_TOKEN =
  "eyJ0eXAiOiJKV1QiLCJrZXlfaWQiOiJza192MS4wIiwiYWxnIjoiSFMyNTYifQ.eyJzdWIiOiIzUUM4REsiLCJqdGkiOiI2ODc3NGVhNTIyZjc1ZDBlN2ExMDc5YjAiLCJpc011bHRpQ2xpZW50IjpmYWxzZSwiaXNQbHVzUGxhbiI6ZmFsc2UsImlhdCI6MTc1MjY0OTM4MSwiaXNzIjoidWRhcGktZ2F0ZXdheS1zZXJ2aWNlIiwiZXhwIjoxNzUyNzAzMjAwfQ.2t3ViDEZT_GFYsxDZQWYluZNQN2OJay_c_FwI6aNn4Y";
let ARB_THRESHOLD = 0.001; // 0.1% threshold for arbitrage
const MIN_LIQUIDITY = 5000; // Minimum liquidity (shares) - 1,000 shares
const MAX_SPREAD_PCT = 100.0; // Maximum spread percentage - 1%
const BATCH_SIZE = 100; // Batch size for API calls
const MAX_CONCURRENT_ORDERS = 5; // Maximum concurrent arbitrage orders
const TOP_OPPORTUNITIES_PER_SCAN = 1; // Number of top opportunities to execute per scan
const ORDER_TIMEOUT = 30000; // 30 seconds timeout for orders
const SCAN_INTERVAL_WEBSOCKET = 30000; // 30 seconds even when WebSockets are working
const SCAN_INTERVAL_REST = 300000; // 30 seconds when using REST API only
const TRADING_AMOUNT = 100000; // Amount to trade per arbitrage opportunity (₹1,000)
const MAX_QUANTITY_PER_ORDER = 100000; // Maximum quantity per order (safety limit)
const PAPER_TRADING = true; // Enable paper trading mode (no real orders)
const SIMULATE_ORDER_FILLS = true; // Simulate order fills for testing
const USE_WEBSOCKETS = true; // Enable WebSockets for real-time data
const SUNDAY_TESTING = false; // Enable Sunday testing mode (lower thresholds)
const FILTERED_INSTRUMENTS_FILE = "FilteredInstruments.json"; // Filename for filtered instruments

// === UPSTOX BROKERAGE & DEDUCTIONS ===
const UPSTOX_BROKERAGE_RATE = 0.0005; // 0.05% brokerage per trade (₹20 or 0.05%, whichever is lower)
const UPSTOX_MIN_BROKERAGE = 20; // Minimum brokerage ₹20 per trade
const UPSTOX_MAX_BROKERAGE = 20; // Maximum brokerage ₹20 per trade
const STT_RATE = 0.0005; // 0.05% STT (Securities Transaction Tax)
const EXCHANGE_TRANSACTION_CHARGE = 0.000053; // 0.0053% exchange transaction charge
const SEBI_CHARGE = 0.000001; // ₹10 per crore SEBI charge
const GST_RATE = 0.18; // 18% GST on brokerage
const STAMP_DUTY = 0.00015; // 0.015% stamp duty (varies by state)
const DP_CHARGE = 15.93; // DP charges per trade
const UPSTOX_AMC = 0; // No AMC charges for Upstox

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
let realTimeLTPData = new Map(); // instrufimentKey -> {ltp, timestamp}
let subscribedInstruments = new Set(); // Track subscribed instruments
let websocketsConnected = false; // Track WebSocket connection status
let currentScanInterval = SCAN_INTERVAL_WEBSOCKET; // Dynamic scan interval

// === WebSocket Setup ===
async function setupWebSockets() {
  try {
    console.log("🔌 Setting up WebSocket connections...");

    // Setup Portfolio Streamer for order updates
    portfolioStreamer = new UpstoxClient.PortfolioDataStreamer(
      true,
      false,
      false,
      false
    );

    portfolioStreamer.on("open", () => {
      console.log("✅ Portfolio WebSocket connected");
      updateWebSocketStatus();
    });

    portfolioStreamer.on("message", (data) => {
      handleOrderUpdate(data);
    });

    portfolioStreamer.on("error", (error) => {
      console.error("❌ Portfolio WebSocket error:", error);
      updateWebSocketStatus();
    });

    portfolioStreamer.on("close", () => {
      console.log("⚠️ Portfolio WebSocket disconnected, reconnecting...");
      updateWebSocketStatus();
      setTimeout(setupWebSockets, 5000);
    });

    try {
      await portfolioStreamer.connect();
      console.log("✅ Portfolio WebSocket setup completed");
    } catch (portfolioError) {
      console.error(
        "❌ Portfolio WebSocket connection failed:",
        portfolioError.message
      );
      if (PAPER_TRADING) {
        console.log(
          "   Paper trading mode: Continuing without portfolio WebSocket"
        );
      }
    }

    // Setup Market Data Streamer for real-time prices
    marketDataStreamer = new UpstoxClient.MarketDataStreamer();

    marketDataStreamer.on("open", () => {
      console.log("✅ Market Data WebSocket connected");
      updateWebSocketStatus();
    });

    marketDataStreamer.on("message", (data) => {
      handleMarketDataUpdate(data);
    });

    marketDataStreamer.on("error", (error) => {
      console.error("❌ Market Data WebSocket error:", error);
      updateWebSocketStatus();
    });

    marketDataStreamer.on("close", () => {
      console.log("⚠️ Market Data WebSocket disconnected, reconnecting...");
      updateWebSocketStatus();
      setTimeout(setupWebSockets, 5000);
    });

    try {
      await marketDataStreamer.connect();
      console.log("✅ Market Data WebSocket setup completed");
    } catch (marketDataError) {
      console.error(
        "❌ Market Data WebSocket connection failed:",
        marketDataError.message
      );
      console.log("   Will use REST API for market data");
    }

    console.log("🔌 WebSocket setup completed");
  } catch (error) {
    console.error("❌ Error setting up WebSockets:", error.message);
    console.log("   System will continue with REST API only");
    setTimeout(setupWebSockets, 10000);
  }
}

// === WebSocket Status Management ===
function updateWebSocketStatus() {
  const portfolioConnected =
    portfolioStreamer && portfolioStreamer.readyState === WebSocket.OPEN;
  const marketDataConnected =
    marketDataStreamer && marketDataStreamer.readyState === WebSocket.OPEN;

  const wasConnected = websocketsConnected;
  websocketsConnected = portfolioConnected && marketDataConnected;

  if (wasConnected !== websocketsConnected) {
    if (websocketsConnected) {
      console.log(
        "🔌 WebSockets connected - switching to real-time mode with periodic scans"
      );
      currentScanInterval = SCAN_INTERVAL_WEBSOCKET;
    } else {
      console.log(
        "🔌 WebSockets disconnected - switching to REST API mode with periodic scans"
      );
      currentScanInterval = SCAN_INTERVAL_REST;
    }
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
        const orderStatusInfo = orderStatus.get(orderId) || {
          buy_status: { filled: false },
          sell_status: { filled: false },
          both_filled: false,
        };

        // Update order status based on transaction type
        if (update.data.transaction_type === "BUY") {
          orderStatusInfo.buy_status = { filled: status === "COMPLETE" };
        } else if (update.data.transaction_type === "SELL") {
          orderStatusInfo.sell_status = { filled: status === "COMPLETE" };
        }

        // Check if both orders are filled
        orderStatusInfo.both_filled =
          orderStatusInfo.buy_status.filled &&
          orderStatusInfo.sell_status.filled;

        orderStatus.set(orderId, orderStatusInfo);

        console.log(
          `📊 Order Update - ID: ${orderId}, Status: ${status}, Buy: ${orderStatusInfo.buy_status.filled}, Sell: ${orderStatusInfo.sell_status.filled}`
        );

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
    console.log(
      `⚠️ Buy order filled but sell order pending for ${orderId}, cancelling sell order`
    );
    cancelOrder(orderInfo.sellOrder.order_id);
  } else if (sell_status.filled && !buy_status.filled) {
    console.log(
      `⚠️ Sell order filled but buy order pending for ${orderId}, cancelling buy order`
    );
    cancelOrder(orderInfo.buyOrder.order_id);
  } else if (both_filled) {
    console.log(`✅ Both orders completed successfully for ${orderId}`);
    const profit = calculateProfit(
      orderInfo.opportunity,
      orderInfo.buyOrder,
      orderInfo.sellOrder
    );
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

  // Calculate gross profit
  const grossProfit = (sellPrice - buyPrice) * quantity;

  // Calculate Upstox brokerage and deductions
  const buyAmount = buyPrice * quantity;
  const sellAmount = sellPrice * quantity;

  // Upstox Brokerage (₹20 or 0.05%, whichever is lower)
  const buyBrokerage = Math.min(
    UPSTOX_MAX_BROKERAGE,
    Math.max(UPSTOX_MIN_BROKERAGE, buyAmount * UPSTOX_BROKERAGE_RATE)
  );
  const sellBrokerage = Math.min(
    UPSTOX_MAX_BROKERAGE,
    Math.max(UPSTOX_MIN_BROKERAGE, sellAmount * UPSTOX_BROKERAGE_RATE)
  );
  const totalBrokerage = buyBrokerage + sellBrokerage;

  // STT (Securities Transaction Tax) - 0.05% on sell side only
  const stt = sellAmount * STT_RATE;

  // Exchange Transaction Charge - 0.0053% on both sides
  const buyExchangeCharge = buyAmount * EXCHANGE_TRANSACTION_CHARGE;
  const sellExchangeCharge = sellAmount * EXCHANGE_TRANSACTION_CHARGE;
  const totalExchangeCharge = buyExchangeCharge + sellExchangeCharge;

  // SEBI Charge - ₹10 per crore
  const sebiCharge = ((buyAmount + sellAmount) / 10000000) * 10;

  // GST on brokerage - 18%
  const gstOnBrokerage = totalBrokerage * GST_RATE;

  // Stamp Duty - 0.015% on buy side only
  const stampDuty = buyAmount * STAMP_DUTY;

  // DP Charges - ₹15.93 per trade
  const dpCharges = DP_CHARGE * 2; // Both buy and sell

  // Total deductions
  const totalDeductions =
    totalBrokerage +
    stt +
    totalExchangeCharge +
    sebiCharge +
    gstOnBrokerage +
    stampDuty +
    dpCharges;

  // Net profit after all deductions
  const netProfit = grossProfit - totalDeductions;

  // Log detailed breakdown
  console.log(`💰 Profit Breakdown for ${opportunity.symbol}:`);
  console.log(`   Gross Profit: ₹${grossProfit.toFixed(2)}`);
  console.log(
    `   Buy Amount: ₹${buyAmount.toFixed(
      2
    )} | Sell Amount: ₹${sellAmount.toFixed(2)}`
  );
  console.log(
    `   Brokerage: ₹${totalBrokerage.toFixed(2)} (Buy: ₹${buyBrokerage.toFixed(
      2
    )}, Sell: ₹${sellBrokerage.toFixed(2)})`
  );
  console.log(`   STT: ₹${stt.toFixed(2)}`);
  console.log(`   Exchange Charges: ₹${totalExchangeCharge.toFixed(2)}`);
  console.log(`   SEBI Charge: ₹${sebiCharge.toFixed(2)}`);
  console.log(`   GST on Brokerage: ₹${gstOnBrokerage.toFixed(2)}`);
  console.log(`   Stamp Duty: ₹${stampDuty.toFixed(2)}`);
  console.log(`   DP Charges: ₹${dpCharges.toFixed(2)}`);
  console.log(`   Total Deductions: ₹${totalDeductions.toFixed(2)}`);
  console.log(`   Net Profit: ₹${netProfit.toFixed(2)}`);

  return netProfit;
}

// === Market Data Handling ===
function handleMarketDataUpdate(data) {
  try {
    // Parse the market data update
    const update = JSON.parse(data.toString());

    if (update.type === "ltp" && update.data) {
      // Update real-time LTP data
      const instrumentKey = update.data.instrument_key;
      const ltp = update.data.last_price;
      const timestamp = Date.now();

      realTimeLTPData.set(instrumentKey, {
        ltp: ltp,
        timestamp: timestamp,
      });

      // Log significant price changes for debugging
      console.log(`📈 Real-time LTP: ${instrumentKey} = ₹${ltp.toFixed(2)}`);
    }
  } catch (error) {
    console.error("❌ Error parsing market data update:", error);
  }
}

// === Subscribe to Instruments for Real-time Data ===
async function subscribeToInstruments(instrumentKeys) {
  try {
    // Skip if WebSockets are disabled
    if (!USE_WEBSOCKETS) {
      console.log("📡 WebSockets disabled - skipping instrument subscription");
      return;
    }

    // Check if market data streamer is connected
    if (!marketDataStreamer) {
      console.log("⚠️ Market data WebSocket not initialized, using REST API");
      return;
    }

    // Check connection status - different SDKs expose this differently
    const isConnected =
      marketDataStreamer.ws?.readyState === 1 ||
      marketDataStreamer.readyState === 1 ||
      marketDataStreamer.isConnected?.() ||
      false;

    if (!isConnected) {
      console.log("⚠️ Market data WebSocket not connected, using REST API");
      console.log(
        "   This is normal for paper trading or when markets are closed"
      );
      return;
    }

    // Subscribe to instruments for real-time LTP
    const newInstruments = instrumentKeys.filter(
      (key) => !subscribedInstruments.has(key)
    );

    if (newInstruments.length > 0) {
      console.log(
        `📡 Subscribing to ${newInstruments.length} instruments for real-time data`
      );

      try {
        // Try different subscription methods based on SDK version
        if (marketDataStreamer.ws && marketDataStreamer.ws.send) {
          // Direct WebSocket subscription
          const subscribeMessage = {
            action: "subscribe",
            instruments: newInstruments,
          };
          marketDataStreamer.ws.send(JSON.stringify(subscribeMessage));
        } else if (marketDataStreamer.subscribe) {
          // SDK subscription method
          await marketDataStreamer.subscribe(newInstruments);
        } else {
          console.log(
            "⚠️ No subscription method available, using REST API only"
          );
          return;
        }

        // Track subscribed instruments
        newInstruments.forEach((key) => subscribedInstruments.add(key));
        console.log(
          `✅ Successfully subscribed to ${newInstruments.length} instruments`
        );
      } catch (subscriptionError) {
        console.error(
          "❌ Error during subscription:",
          subscriptionError.message
        );
        console.log("   Continuing with REST API only");
      }
    }
  } catch (error) {
    console.error("❌ Error in subscribeToInstruments:", error.message);
    console.log("   Continuing with REST API only");
  }
}

// === Get Real-time LTP Data ===
function getRealTimeLTP(instrumentKey) {
  const data = realTimeLTPData.get(instrumentKey);
  if (data && Date.now() - data.timestamp < 5000) {
    // Data less than 5 seconds old
    return data.ltp;
  }
  return null; // Return null if no recent data
}

// === Enhanced LTP Fetching with WebSocket Priority ===
async function fetchLTPParallel(instrumentKeys) {
  const results = {};

  // First, try to get data from real-time WebSocket
  let realTimeCount = 0;
  instrumentKeys.forEach((key) => {
    const realTimeLTP = getRealTimeLTP(key);
    if (realTimeLTP !== null) {
      results[key] = { lastPrice: realTimeLTP };
      realTimeCount++;
    }
  });

  console.log(
    `📈 Got ${realTimeCount}/${instrumentKeys.length} LTP values from real-time WebSocket`
  );

  // For instruments without real-time data, use REST API
  const missingInstruments = instrumentKeys.filter((key) => !results[key]);

  if (missingInstruments.length > 0) {
    console.log(
      `🔍 Fetching ${missingInstruments.length} missing LTP values via REST API`
    );

    const batches = [];
    for (let i = 0; i < missingInstruments.length; i += BATCH_SIZE) {
      batches.push(missingInstruments.slice(i, i + BATCH_SIZE));
    }

    // Process batches in parallel with rate limiting
    const batchPromises = batches.map(async (batch, index) => {
      // Add small delay between batches to avoid rate limiting
      if (index > 0) {
        await new Promise((resolve) => setTimeout(resolve, 100));
      }

      try {
        const batchData = await fetchLTP(batch);
        Object.assign(results, batchData);
      } catch (error) {
        console.error(`❌ Error in batch ${index + 1}:`, error.message);
      }
    });

    await Promise.all(batchPromises);
  }

  return results;
}

async function fetchLTP(instrumentKeys) {
  return new Promise((resolve, reject) => {
    let apiInstance = new UpstoxClient.MarketQuoteApi();
    const symbols = instrumentKeys.join(",");

    apiInstance.ltp(symbols, API_VERSION, (error, data, response) => {
      if (error) {
        return reject(error);
      }
      try {
        resolve(data.data);
      } catch (e) {
        reject(e);
      }
    });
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
      await new Promise((resolve) => setTimeout(resolve, 200));
    }

    try {
      const batchData = await fetchFullMarketQuote(batch);
      Object.assign(results, batchData);
    } catch (error) {
      console.error(
        `❌ Error in full quote batch ${index + 1}:`,
        error.message
      );
    }
  });

  await Promise.all(batchPromises);
  return results;
}

async function fetchFullMarketQuote(instrumentKeys) {
  return new Promise((resolve, reject) => {
    let apiInstance = new UpstoxClient.MarketQuoteApi();
    const symbols = instrumentKeys.join(",");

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

// === Helper Functions ===
function getLTPValue(data, instrumentKey, symbol) {
  if (!data) return null;

  const possibleKeys = [
    instrumentKey,
    `${instrumentKey.split("|")[0]}:${symbol}`,
    symbol,
    instrumentKey.replace("|", ":"),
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
    `${instrumentKey.split("|")[0]}:${symbol}`,
    symbol,
    instrumentKey.replace("|", ":"),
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
  const totalSellQty = sellOrders.reduce(
    (sum, order) => sum + order.quantity,
    0
  );

  const buyValue = buyOrders.reduce(
    (sum, order) => sum + order.price * order.quantity,
    0
  );
  const sellValue = sellOrders.reduce(
    (sum, order) => sum + order.price * order.quantity,
    0
  );

  const avgBuyPrice = totalBuyQty > 0 ? buyValue / totalBuyQty : 0;
  const avgSellPrice = totalSellQty > 0 ? sellValue / totalSellQty : 0;

  // Calculate spread correctly: Best (lowest) Sell Price - Best (highest) Buy Price
  const bestSellPrice =
    sellOrders.length > 0
      ? Math.min(...sellOrders.map((order) => order.price))
      : 0;
  const bestBuyPrice =
    buyOrders.length > 0
      ? Math.max(...buyOrders.map((order) => order.price))
      : 0;
  const spread =
    bestSellPrice > 0 && bestBuyPrice > 0 ? bestSellPrice - bestBuyPrice : 0;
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
    sellOrdersCount: sellOrders.length,
  };
}

function meetsQualityCriteria(nseDepthMetrics, bseDepthMetrics, pct) {
  const reasons = [];

  if (!nseDepthMetrics || !bseDepthMetrics) {
    reasons.push("Missing depth metrics data");
    return { passed: false, reasons };
  }

  const nseLiquidity = nseDepthMetrics.liquidity || 0;
  const bseLiquidity = bseDepthMetrics.liquidity || 0;

  if (nseLiquidity < MIN_LIQUIDITY) {
    reasons.push(
      `NSE liquidity ${nseLiquidity} below minimum ${MIN_LIQUIDITY}`
    );
  }
  if (bseLiquidity < MIN_LIQUIDITY) {
    reasons.push(
      `BSE liquidity ${bseLiquidity} below minimum ${MIN_LIQUIDITY}`
    );
  }

  const nseSpreadPct = nseDepthMetrics.spreadPct || 0;
  const bseSpreadPct = bseDepthMetrics.spreadPct || 0;

  if (nseSpreadPct > MAX_SPREAD_PCT) {
    reasons.push(
      `NSE spread ${(nseSpreadPct * 100).toFixed(2)}% above maximum ${(
        MAX_SPREAD_PCT * 100
      ).toFixed(2)}%`
    );
  }
  if (bseSpreadPct > MAX_SPREAD_PCT) {
    reasons.push(
      `BSE spread ${(bseSpreadPct * 100).toFixed(2)}% above maximum ${(
        MAX_SPREAD_PCT * 100
      ).toFixed(2)}%`
    );
  }

  return {
    passed: reasons.length === 0,
    reasons: reasons,
  };
}

function calculateQualityScore(nseDepthMetrics, bseDepthMetrics, pct) {
  if (!nseDepthMetrics || !bseDepthMetrics) return 0;

  let score = pct * 100;

  const avgLiquidity =
    (nseDepthMetrics.liquidity + bseDepthMetrics.liquidity) / 2;
  const liquidityBonus = Math.min(20, (avgLiquidity / 100000) * 20);
  score += liquidityBonus;

  const avgSpreadPct =
    (nseDepthMetrics.spreadPct + bseDepthMetrics.spreadPct) / 2;
  const spreadBonus = Math.max(0, 10 - avgSpreadPct * 2);
  score += spreadBonus;

  return score;
}

// === Helper: Calculate Order Quantity ===
function calculateOrderQuantity(price, tradingAmount = TRADING_AMOUNT) {
  if (!price || price <= 0) {
    console.log("⚠️ Invalid price for quantity calculation");
    return 0;
  }

  // Calculate quantity based on trading amount
  let quantity = Math.floor(tradingAmount / price);

  // Apply safety limits
  quantity = Math.min(quantity, MAX_QUANTITY_PER_ORDER);

  // Ensure minimum quantity
  if (quantity < 1) {
    console.log(
      `⚠️ Calculated quantity too low: ${quantity} for price ₹${price}`
    );
    return 0;
  }

  return quantity;
}

// === Helper: Calculate Order Amount ===
function calculateOrderAmount(quantity, price) {
  return quantity * price;
}

// === Order Placement ===
async function placeOrder(orderRequest) {
  return new Promise((resolve, reject) => {
    let apiInstance = new UpstoxClient.OrderApi();

    apiInstance.placeOrder(
      orderRequest,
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
}

async function cancelOrder(orderId) {
  // Check if this is a simulated order (paper trading mode)
  if (PAPER_TRADING && orderId.startsWith("sim")) {
    console.log(
      `📝 [PAPER TRADING] Simulating order cancellation for: ${orderId}`
    );
    return Promise.resolve({ status: "CANCELLED", order_id: orderId });
  }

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

// === Simulated Order Placement for Paper Trading ===
async function placeSimulatedOrder(orderRequest, orderType) {
  return new Promise((resolve) => {
    // Simulate API delay
    setTimeout(() => {
      // Generate order ID with only alphanumeric characters and hyphens
      const timestamp = Date.now();
      const randomId = Math.random()
        .toString(36)
        .substr(2, 9)
        .replace(/[^a-zA-Z0-9]/g, "");
      const simulatedOrder = {
        order_id: `sim${timestamp}${randomId}`,
        status: "PENDING",
        transaction_type: orderRequest.transaction_type,
        quantity: orderRequest.quantity,
        price: orderRequest.price,
        instrument_token: orderRequest.instrument_token,
        order_type: orderRequest.order_type,
        timestamp: new Date().toISOString(),
      };

      console.log(
        `📝 [PAPER TRADING] ${orderType} order simulated: ${simulatedOrder.order_id}`
      );
      console.log(
        `   ${orderRequest.transaction_type} ${
          orderRequest.quantity
        } shares @ ₹${orderRequest.price.toFixed(2)}`
      );

      resolve(simulatedOrder);
    }, 500); // Simulate 500ms API delay
  });
}

// === Simulate Order Fill ===
function simulateOrderFill(orderId, orderInfo) {
  setTimeout(() => {
    // Simulate order fill after 2-5 seconds
    const fillDelay = 2000 + Math.random() * 3000;

    setTimeout(() => {
      if (activeOrders.has(orderId)) {
        const orderStatusInfo = orderStatus.get(orderId) || {
          buy_status: { filled: false },
          sell_status: { filled: false },
          both_filled: false,
        };

        // Randomly decide which order fills first (or both)
        const fillBoth = Math.random() > 0.3; // 70% chance both fill
        const buyFillsFirst = Math.random() > 0.5;

        if (fillBoth) {
          orderStatusInfo.buy_status.filled = true;
          orderStatusInfo.sell_status.filled = true;
          orderStatusInfo.both_filled = true;
          console.log(`✅ [PAPER TRADING] Both orders filled for ${orderId}`);
        } else if (buyFillsFirst) {
          orderStatusInfo.buy_status.filled = true;
          console.log(`✅ [PAPER TRADING] Buy order filled for ${orderId}`);
        } else {
          orderStatusInfo.sell_status.filled = true;
          console.log(`✅ [PAPER TRADING] Sell order filled for ${orderId}`);
        }

        orderStatus.set(orderId, orderStatusInfo);
        handleOrderCompletion(orderId, orderStatusInfo);
      }
    }, fillDelay);
  }, 1000);
}

// === Arbitrage Execution ===
async function executeArbitrage(opportunity) {
  if (activeOrders.size >= MAX_CONCURRENT_ORDERS) {
    console.log(
      `⚠️ Maximum concurrent orders reached (${MAX_CONCURRENT_ORDERS}), skipping opportunity`
    );
    return;
  }

  try {
    const {
      symbol,
      nseKey,
      bseKey,
      direction,
      nseDepthMetrics,
      bseDepthMetrics,
    } = opportunity;

    // Determine buy and sell sides
    let buyExchange,
      sellExchange,
      buyInstrument,
      sellInstrument,
      buyPrice,
      sellPrice;

    if (direction === "Buy NSE, Sell BSE") {
      buyExchange = "NSE";
      sellExchange = "BSE";
      buyInstrument = nseKey;
      sellInstrument = bseKey;
      buyPrice = nseDepthMetrics.bestSellPrice; // Best ask price
      sellPrice = bseDepthMetrics.bestBuyPrice; // Best bid price
    } else {
      buyExchange = "BSE";
      sellExchange = "NSE";
      buyInstrument = bseKey;
      sellInstrument = nseKey;
      buyPrice = bseDepthMetrics.bestSellPrice; // Best ask price
      sellPrice = nseDepthMetrics.bestBuyPrice; // Best bid price
    }

    // Calculate quantity based on trading amount and liquidity
    const buyQuantity = calculateOrderQuantity(buyPrice);
    const sellQuantity = calculateOrderQuantity(sellPrice);

    // Use the smaller quantity to ensure both orders can be filled
    const maxQuantity = Math.min(
      buyQuantity,
      sellQuantity,
      nseDepthMetrics.liquidity,
      bseDepthMetrics.liquidity,
      MAX_QUANTITY_PER_ORDER
    );

    if (maxQuantity < 100) {
      console.log(
        `⚠️ Insufficient quantity for ${symbol}: ${maxQuantity} shares (min: 100)`
      );
      console.log(
        `   Buy quantity: ${buyQuantity}, Sell quantity: ${sellQuantity}`
      );
      console.log(
        `   NSE liquidity: ${nseDepthMetrics.liquidity}, BSE liquidity: ${bseDepthMetrics.liquidity}`
      );
      return;
    }

    // Calculate actual order amounts
    const buyAmount = calculateOrderAmount(maxQuantity, buyPrice);
    const sellAmount = calculateOrderAmount(maxQuantity, sellPrice);

    console.log(`🚀 Executing arbitrage for ${symbol}: ${direction}`);
    console.log(
      `   Buy: ${buyExchange} @ ₹${buyPrice.toFixed(
        2
      )} x ${maxQuantity} = ₹${buyAmount.toFixed(2)}`
    );
    console.log(
      `   Sell: ${sellExchange} @ ₹${sellPrice.toFixed(
        2
      )} x ${maxQuantity} = ₹${sellAmount.toFixed(2)}`
    );
    console.log(
      `   Expected Profit: ₹${((sellPrice - buyPrice) * maxQuantity).toFixed(
        2
      )}`
    );

    // Place buy order (MARKET for buy, LIMIT for sell)
    const buyOrderType = UpstoxClient.PlaceOrderRequest.OrderTypeEnum.MARKET;
    const sellOrderType = UpstoxClient.PlaceOrderRequest.OrderTypeEnum.MARKET;
    const buyOrderPrice =
      buyOrderType === UpstoxClient.PlaceOrderRequest.OrderTypeEnum.MARKET
        ? null
        : buyPrice;
    const sellOrderPrice =
      sellOrderType === UpstoxClient.PlaceOrderRequest.OrderTypeEnum.MARKET
        ? null
        : sellPrice;

    console.log("============maxQuantity", maxQuantity);
    const buyOrderRequest = new UpstoxClient.PlaceOrderRequest(
      maxQuantity,
      UpstoxClient.PlaceOrderRequest.ProductEnum.D,
      UpstoxClient.PlaceOrderRequest.ValidityEnum.DAY,
      0.0, // ✅ use 0.0 instead of null
      buyInstrument,
      buyOrderType,
      UpstoxClient.PlaceOrderRequest.TransactionTypeEnum.BUY,
      0,
      0.0,
      false
    );

    const sellOrderRequest = new UpstoxClient.PlaceOrderRequest(
      maxQuantity,
      UpstoxClient.PlaceOrderRequest.ProductEnum.D,
      UpstoxClient.PlaceOrderRequest.ValidityEnum.DAY,
      0.0,
      sellInstrument,
      sellOrderType,
      UpstoxClient.PlaceOrderRequest.TransactionTypeEnum.SELL,
      0,
      0.0,
      false
    );

    let buyOrder, sellOrder;

    // if (PAPER_TRADING) {
    //   console.log(`📝 [PAPER TRADING MODE] Simulating order placement...`);

    //   // Place simulated orders
    //   [buyOrder, sellOrder] = await Promise.all([
    //     placeSimulatedOrder(buyOrderRequest, "BUY"),
    //     placeSimulatedOrder(sellOrderRequest, "SELL")
    //   ]);

    //   console.log(`✅ [PAPER TRADING] Simulated orders placed successfully for ${symbol}`);
    // } else {
    //   // Place real orders
    //   [buyOrder, sellOrder] = await Promise.all([
    //     placeOrder(buyOrderRequest),
    //     placeOrder(sellOrderRequest)
    //   ]);

    //   console.log(`✅ Real orders placed successfully for ${symbol}`);
    // }

    if (PAPER_TRADING) {
      buyOrder = await placeSimulatedOrder(buyOrderRequest, "BUY");
      sellOrder = await placeSimulatedOrder(sellOrderRequest, "SELL");
    } else {
      buyOrder = await placeOrder(buyOrderRequest);
      sellOrder = await placeOrder(sellOrderRequest);
    }

    console.log(`   Buy Order ID: ${buyOrder.order_id}`);
    console.log(`   Sell Order ID: ${sellOrder.order_id}`);

    // Generate unique order ID for this arbitrage pair
    const arbitrageId = `arb${Date.now()}${Math.random()
      .toString(36)
      .substr(2, 9)
      .replace(/[^a-zA-Z0-9]/g, "")}`;

    // Track the orders
    activeOrders.set(arbitrageId, {
      buyOrder,
      sellOrder,
      opportunity,
      startTime: Date.now(),
    });

    orderStatus.set(arbitrageId, {
      buy_status: { filled: false },
      sell_status: { filled: false },
      both_filled: false,
    });

    // Simulate order fills if enabled
    if (PAPER_TRADING && SIMULATE_ORDER_FILLS) {
      simulateOrderFill(arbitrageId, { buyOrder, sellOrder, opportunity });
    }

    // Set timeout to cancel orders if they don't fill
    setTimeout(() => {
      if (activeOrders.has(arbitrageId)) {
        if (PAPER_TRADING) {
          console.log(
            `⏰ [PAPER TRADING] Order timeout for ${arbitrageId}, cancelling simulated orders`
          );
        } else {
          console.log(`⏰ Order timeout for ${arbitrageId}, cancelling orders`);
          cancelOrder(buyOrder.order_id);
          cancelOrder(sellOrder.order_id);
        }
        activeOrders.delete(arbitrageId);
        orderStatus.delete(arbitrageId);
      }
    }, ORDER_TIMEOUT);
  } catch (error) {
    console.error(
      `❌ Error executing arbitrage for ${opportunity.symbol}:`,
      error
    );
  }
}

// === High-Performance Arbitrage Scanner ===
async function scanArbitrageWithDepth() {
  if (isScanning) {
    console.log("⚠️ Scan already in progress, skipping...");
    return;
  }

  const now = Date.now();
  if (currentScanInterval > 0 && now - lastScanTime < currentScanInterval) {
    console.log("⚠️ Scan interval not met, skipping...");
    return;
  }

  isScanning = true;
  lastScanTime = now;

  console.log("🚀 Starting High-Performance Arbitrage Scanner...\n");

  try {
    // Read filtered instruments file
    const filteredFile = path.join(__dirname, FILTERED_INSTRUMENTS_FILE);
    if (!fs.existsSync(filteredFile)) {
      console.error("❌ Filtered instruments file not found!");
      return;
    }

    const filteredData = JSON.parse(fs.readFileSync(filteredFile, "utf8"));
    console.log(
      `📁 Loaded ${filteredData.length} matching instruments from file\n`
    );

    // Prepare instrument keys for both NSE and BSE
    const allInstruments = [];
    filteredData.forEach((item) => {
      allInstruments.push(item.nseKey, item.bseKey);
    });

    console.log(
      `📊 Total instruments to scan: ${allInstruments.length} (${filteredData.length} pairs)`
    );
    console.log(`🎯 Arbitrage threshold: ${(ARB_THRESHOLD * 100).toFixed(3)}%`);
    console.log(
      `💧 Minimum liquidity: ${MIN_LIQUIDITY.toLocaleString()} shares`
    );
    console.log(`📈 Maximum spread: ${MAX_SPREAD_PCT.toFixed(1)}%`);
    console.log(
      `💰 Trading amount per opportunity: ₹${TRADING_AMOUNT.toLocaleString()}`
    );
    console.log(
      `📦 Maximum quantity per order: ${MAX_QUANTITY_PER_ORDER.toLocaleString()} shares`
    );
    console.log(`🚀 Top opportunities per scan: ${TOP_OPPORTUNITIES_PER_SCAN}`);
    console.log(
      `🧪 Paper trading mode: ${PAPER_TRADING ? "ENABLED" : "DISABLED"}`
    );
    console.log(
      `🎭 Simulate order fills: ${
        SIMULATE_ORDER_FILLS ? "ENABLED" : "DISABLED"
      }`
    );
    console.log(`🔌 WebSockets: ${USE_WEBSOCKETS ? "ENABLED" : "DISABLED"}\n`);

    // Subscribe to instruments for real-time data
    await subscribeToInstruments(allInstruments);

    // Fetch LTP data with WebSocket priority
    console.log("🔍 Fetching LTP data (WebSocket + REST API)...");
    const ltpData = await fetchLTPParallel(allInstruments);
    console.log(
      `✅ Fetched LTP data for ${Object.keys(ltpData).length} instruments\n`
    );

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
    console.log("potentialInstruments======", potentialInstruments);

    console.log(
      `🔍 Found ${potentialInstruments.length} instruments with arbitrage potential, fetching depth data...\n`
    );

    // Fetch full market quotes for potential arbitrage instruments in parallel
    const fullQuoteData = await fetchFullQuoteParallel(potentialInstruments);
    console.log(
      `✅ Fetched depth data for ${
        Object.keys(fullQuoteData).length
      } instruments\n`
    );

    // Analyze arbitrage opportunities with quality filters
    let opportunities = [];
    let rejectedOpportunities = []; // Track rejected opportunities with details
    let analyzed = 0;
    let validPairs = 0;
    let rejectedByLiquidity = 0;
    let rejectedBySpread = 0;
    let rejectedByNoDepth = 0;
    let rejectedByNoLTP = 0;
    let rejectedByLowThreshold = 0;
    let rejectedByNoProfit = 0;

    filteredData.forEach((item) => {
      const nseLTP = getLTPValue(ltpData, item.nseKey, item.symbol);
      const bseLTP = getLTPValue(ltpData, item.bseKey, item.symbol);

      analyzed++;
      if (analyzed % 100 === 0) {
        console.log(`📈 Analyzed ${analyzed}/${filteredData.length} pairs...`);
      }

      // Check if we have LTP data for both exchanges
      if (!nseLTP || !bseLTP) {
        rejectedByNoLTP++;
        rejectedOpportunities.push({
          symbol: item.symbol,
          nseKey: item.nseKey,
          bseKey: item.bseKey,
          rejectionReason: "NO_LTP_DATA",
          details: {
            nseLTP: nseLTP,
            bseLTP: bseLTP,
            message: `Missing LTP data - NSE: ${nseLTP ? "✓" : "✗"}, BSE: ${
              bseLTP ? "✓" : "✗"
            }`,
          },
          timestamp: new Date().toISOString(),
        });
        return;
      }

      validPairs++;
      const diff = Math.abs(nseLTP - bseLTP);
      const pct = diff / Math.min(nseLTP, bseLTP);

      // Check if difference meets threshold
      if (pct < ARB_THRESHOLD) {
        rejectedByLowThreshold++;
        rejectedOpportunities.push({
          symbol: item.symbol,
          nseKey: item.nseKey,
          bseKey: item.bseKey,
          rejectionReason: "LOW_THRESHOLD",
          details: {
            nseLTP: nseLTP,
            bseLTP: bseLTP,
            diff: diff,
            pct: pct,
            threshold: ARB_THRESHOLD,
            message: `Price difference ${(pct * 100).toFixed(
              3
            )}% below threshold ${(ARB_THRESHOLD * 100).toFixed(3)}%`,
          },
          timestamp: new Date().toISOString(),
        });
        return;
      }

      const direction =
        nseLTP < bseLTP ? "Buy NSE, Sell BSE" : "Buy BSE, Sell NSE";

      // Get market depth
      const nseDepth = getMarketDepth(fullQuoteData, item.nseKey, item.symbol);
      const bseDepth = getMarketDepth(fullQuoteData, item.bseKey, item.symbol);

      // Calculate essential depth metrics
      const nseDepthMetrics = calculateDepthMetrics(nseDepth);
      const bseDepthMetrics = calculateDepthMetrics(bseDepth);

      // Check if we have depth data
      if (!nseDepthMetrics || !bseDepthMetrics) {
        rejectedByNoDepth++;
        rejectedOpportunities.push({
          symbol: item.symbol,
          nseKey: item.nseKey,
          bseKey: item.bseKey,
          rejectionReason: "NO_DEPTH_DATA",
          details: {
            nseLTP: nseLTP,
            bseLTP: bseLTP,
            pct: pct,
            nseDepth: !!nseDepth,
            bseDepth: !!bseDepth,
            nseDepthMetrics: !!nseDepthMetrics,
            bseDepthMetrics: !!bseDepthMetrics,
            message: `Missing depth data - NSE: ${
              !!nseDepthMetrics ? "✓" : "✗"
            }, BSE: ${!!bseDepthMetrics ? "✓" : "✗"}`,
          },
          timestamp: new Date().toISOString(),
        });
        return;
      }

      // Check quality criteria
      const qualityCheck = meetsQualityCriteria(
        nseDepthMetrics,
        bseDepthMetrics,
        pct
      );
      if (!qualityCheck.passed) {
        // Determine specific rejection reason
        let rejectionReason = "QUALITY_CHECK_FAILED";
        let rejectionDetails = qualityCheck.reasons;

        if (
          nseDepthMetrics.liquidity < MIN_LIQUIDITY ||
          bseDepthMetrics.liquidity < MIN_LIQUIDITY
        ) {
          rejectedByLiquidity++;
          rejectionReason = "LOW_LIQUIDITY";
        } else if (
          nseDepthMetrics.spreadPct > MAX_SPREAD_PCT ||
          bseDepthMetrics.spreadPct > MAX_SPREAD_PCT
        ) {
          rejectedBySpread++;
          rejectionReason = "HIGH_SPREAD";
        }

        rejectedOpportunities.push({
          symbol: item.symbol,
          nseKey: item.nseKey,
          bseKey: item.bseKey,
          rejectionReason: rejectionReason,
          details: {
            nseLTP: nseLTP,
            bseLTP: bseLTP,
            pct: pct,
            nseLiquidity: nseDepthMetrics.liquidity,
            bseLiquidity: bseDepthMetrics.liquidity,
            nseSpreadPct: nseDepthMetrics.spreadPct,
            bseSpreadPct: bseDepthMetrics.spreadPct,
            minLiquidityRequired: MIN_LIQUIDITY,
            maxSpreadAllowed: MAX_SPREAD_PCT,
            qualityCheckReasons: qualityCheck.reasons,
            message: `Quality check failed: ${qualityCheck.reasons.join(", ")}`,
          },
          timestamp: new Date().toISOString(),
        });
        return;
      }

      // Calculate actual profit using bid/ask prices instead of LTP
      let actualProfit = 0;
      let buyPrice = 0;
      let sellPrice = 0;

      if (nseLTP < bseLTP) {
        // Buy NSE, Sell BSE
        buyPrice = nseDepthMetrics.bestSellPrice; // Ask price
        sellPrice = bseDepthMetrics.bestBuyPrice; // Bid price
      } else {
        // Buy BSE, Sell NSE
        buyPrice = bseDepthMetrics.bestSellPrice; // Ask price
        sellPrice = nseDepthMetrics.bestBuyPrice; // Bid price
      }

      actualProfit = sellPrice - buyPrice;

      // Calculate net profit after Upstox deductions
      const quantity = calculateOrderQuantity(buyPrice);
      const buyAmount = buyPrice * quantity;
      const sellAmount = sellPrice * quantity;

      // Upstox Brokerage (₹20 or 0.05%, whichever is lower)
      const buyBrokerage = Math.min(
        UPSTOX_MAX_BROKERAGE,
        Math.max(UPSTOX_MIN_BROKERAGE, buyAmount * UPSTOX_BROKERAGE_RATE)
      );
      const sellBrokerage = Math.min(
        UPSTOX_MAX_BROKERAGE,
        Math.max(UPSTOX_MIN_BROKERAGE, sellAmount * UPSTOX_BROKERAGE_RATE)
      );
      const totalBrokerage = buyBrokerage + sellBrokerage;

      // STT (Securities Transaction Tax) - 0.05% on sell side only
      const stt = sellAmount * STT_RATE;

      // Exchange Transaction Charge - 0.0053% on both sides
      const buyExchangeCharge = buyAmount * EXCHANGE_TRANSACTION_CHARGE;
      const sellExchangeCharge = sellAmount * EXCHANGE_TRANSACTION_CHARGE;
      const totalExchangeCharge = buyExchangeCharge + sellExchangeCharge;

      // SEBI Charge - ₹10 per crore
      const sebiCharge = ((buyAmount + sellAmount) / 10000000) * 10;

      // GST on brokerage - 18%
      const gstOnBrokerage = totalBrokerage * GST_RATE;

      // Stamp Duty - 0.015% on buy side only
      const stampDuty = buyAmount * STAMP_DUTY;

      // DP Charges - ₹15.93 per trade
      const dpCharges = DP_CHARGE * 2; // Both buy and sell

      // Total deductions
      const totalDeductions =
        totalBrokerage +
        stt +
        totalExchangeCharge +
        sebiCharge +
        gstOnBrokerage +
        stampDuty +
        dpCharges;

      // Net profit after all deductions
      const netProfit = actualProfit * quantity - totalDeductions;

      // Check if there's actual profit after all deductions
      if (netProfit <= 0) {
        rejectedByNoProfit++;
        rejectedOpportunities.push({
          symbol: item.symbol,
          nseKey: item.nseKey,
          bseKey: item.bseKey,
          rejectionReason: "NO_PROFIT_AFTER_DEDUCTIONS",
          details: {
            nseLTP: nseLTP,
            bseLTP: bseLTP,
            pct: pct,
            buyPrice: buyPrice,
            sellPrice: sellPrice,
            actualProfit: actualProfit,
            quantity: quantity,
            grossProfit: actualProfit * quantity,
            totalDeductions: totalDeductions,
            netProfit: netProfit,
            deductions: {
              totalBrokerage: totalBrokerage,
              stt: stt,
              totalExchangeCharge: totalExchangeCharge,
              sebiCharge: sebiCharge,
              gstOnBrokerage: gstOnBrokerage,
              stampDuty: stampDuty,
              dpCharges: dpCharges,
            },
            message: `Net profit ₹${netProfit.toFixed(
              2
            )} after deductions ₹${totalDeductions.toFixed(2)}`,
          },
          timestamp: new Date().toISOString(),
        });
        return;
      }

      // If we reach here, it's a valid opportunity
      const qualityScore = calculateQualityScore(
        nseDepthMetrics,
        bseDepthMetrics,
        pct
      );

      opportunities.push({
        symbol: item.symbol,
        nseKey: item.nseKey,
        bseKey: item.bseKey,
        nseLTP: nseLTP,
        bseLTP: bseLTP,
        diff: diff,
        pct: pct,
        profit: netProfit, // Use net profit after all deductions
        grossProfit: actualProfit * quantity, // Keep gross profit for reference
        totalDeductions: totalDeductions, // Keep deductions for reference
        direction: direction,
        nseDepthMetrics: nseDepthMetrics,
        bseDepthMetrics: bseDepthMetrics,
        qualityScore: qualityScore,
        timestamp: new Date().toISOString(),
      });
      console.log("[ACCEPTED OPPORTUNITY]", {
        symbol: item.symbol,
        nseKey: item.nseKey,
        bseKey: item.bseKey,
        nseLTP,
        bseLTP,
        diff,
        pct,
        profit: netProfit,
        direction,
        qualityScore,
        timestamp: new Date().toISOString(),
      });
    });

    console.log(
      `📊 Analysis complete: ${validPairs} valid pairs out of ${filteredData.length} total pairs`
    );
    console.log(`🔍 Quality filtering results:`);
    console.log(`   ✅ Accepted opportunities: ${opportunities.length}`);
    console.log(`   ❌ Rejected by no LTP data: ${rejectedByNoLTP}`);
    console.log(`   ❌ Rejected by low threshold: ${rejectedByLowThreshold}`);
    console.log(`   ❌ Rejected by no depth data: ${rejectedByNoDepth}`);
    console.log(`   ❌ Rejected by low liquidity: ${rejectedByLiquidity}`);
    console.log(`   ❌ Rejected by high spread: ${rejectedBySpread}`);
    console.log(
      `   ❌ Rejected by no profit after deductions: ${rejectedByNoProfit}\n`
    );

    // Log some example rejections for debugging
    if (rejectedOpportunities.length > 0) {
      console.log(`🔍 Sample rejection details (first 5):`);
      rejectedOpportunities.slice(0, 5).forEach((rejection, index) => {
        console.log(
          `   ${index + 1}. ${rejection.symbol}: ${
            rejection.rejectionReason
          } - ${rejection.details.message}`
        );
      });
      console.log("");
    }

    // Sort opportunities by quality score (highest first)
    opportunities.sort((a, b) => b.qualityScore - a.qualityScore);

    // Execute top opportunities
    const topOpportunities = opportunities.slice(0, TOP_OPPORTUNITIES_PER_SCAN);

    if (topOpportunities.length > 0) {
      console.log("🚀 Executing top arbitrage opportunities:");
      for (const opportunity of topOpportunities) {
        await executeArbitrage(opportunity);
        // Small delay between executions
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
    }

    // Save results
    const now = new Date();
    const timestamp = now.toTimeString().split(" ")[0].replace(/:/g, "-");
    const arbitrageFile = path.join(
      __dirname,
      `BestResults/arbitrage_${timestamp}.json`
    );

    const arbitrageData = {
      timestamp: now.toISOString(),
      filters: {
        arbitrageThreshold: ARB_THRESHOLD,
        minLiquidity: MIN_LIQUIDITY,
        maxSpreadPct: MAX_SPREAD_PCT,
        tradingAmount: TRADING_AMOUNT,
        maxQuantityPerOrder: MAX_QUANTITY_PER_ORDER,
        topOpportunitiesPerScan: TOP_OPPORTUNITIES_PER_SCAN,
      },
      totalInstruments: filteredData.length,
      validPairs: validPairs,
      opportunitiesFound: opportunities.length,
      rejectedByNoLTP: rejectedByNoLTP,
      rejectedByLowThreshold: rejectedByLowThreshold,
      rejectedByNoDepth: rejectedByNoDepth,
      rejectedByLiquidity: rejectedByLiquidity,
      rejectedBySpread: rejectedBySpread,
      rejectedByNoProfit: rejectedByNoProfit,
      totalRejected: rejectedOpportunities.length,
      opportunities: opportunities,
      activeOrders: activeOrders.size,
      summary: {
        averageDifference:
          opportunities.length > 0
            ? opportunities.reduce((sum, opp) => sum + opp.pct, 0) /
              opportunities.length
            : 0,
        averageQualityScore:
          opportunities.length > 0
            ? opportunities.reduce((sum, opp) => sum + opp.qualityScore, 0) /
              opportunities.length
            : 0,
        totalProfit: opportunities.reduce((sum, opp) => sum + opp.profit, 0),
        maxDifference:
          opportunities.length > 0
            ? Math.max(...opportunities.map((opp) => opp.pct))
            : 0,
        totalTradingAmount: opportunities.length * TRADING_AMOUNT,
      },
      rejectedOpportunities: rejectedOpportunities,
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

    // Show next scan time based on current mode
    if (currentScanInterval > 0) {
      const nextScanTime = new Date(Date.now() + currentScanInterval);
      console.log(
        `🔄 Next scan scheduled at: ${nextScanTime.toLocaleTimeString()}`
      );
      console.log(`⏱️ Scan interval: ${currentScanInterval / 1000} seconds`);
    } else {
      console.log(
        `🔌 Real-time mode: No periodic scans (WebSocket updates only)`
      );
    }

    if (opportunities.length === 0) {
      console.log(`\n💡 No arbitrage opportunities found. Possible reasons:`);
      console.log(`   • No significant price differences between NSE/BSE`);
      console.log(`   • Quality filters too strict (liquidity/spread)`);
      console.log(`   • Try lowering ARB_THRESHOLD to 0.005 (0.05%)`);
    }

    console.log("\n" + "=".repeat(100));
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

    // Setup WebSockets if enabled
    if (USE_WEBSOCKETS) {
      await setupWebSockets();
    } else {
      console.log("🔌 WebSockets disabled - using REST API only");
      currentScanInterval = SCAN_INTERVAL_REST;
    }

    // Start continuous scanning
    console.log("🔄 Starting continuous arbitrage scanning...\n");
    console.log(
      `⏱️ Current scan interval: ${currentScanInterval / 1000} seconds`
    );
    console.log(`🎯 Arbitrage threshold: ${(ARB_THRESHOLD * 100).toFixed(3)}%`);
    console.log(
      `🧪 Paper trading: ${PAPER_TRADING ? "ENABLED" : "DISABLED"}\n`
    );

    // Initial scan
    console.log("🚀 Running initial scan...");
    await scanArbitrageWithDepth();

    // Set up periodic scanning only if interval > 0
    if (currentScanInterval > 0) {
      console.log(
        `🔄 Setting up continuous scanning every ${
          currentScanInterval / 1000
        } seconds...`
      );
      const scanInterval = setInterval(async () => {
        try {
          await scanArbitrageWithDepth();
        } catch (error) {
          console.error("❌ Error in periodic scan:", error.message);
          console.log("🔄 Continuing with next scan...");
        }
      }, currentScanInterval);

      console.log("✅ Continuous scanning started successfully!");
    } else {
      console.log(
        "🔌 Real-time mode: Periodic scanning disabled (WebSocket updates only)"
      );
    }

    console.log("🔄 System will keep running until you press Ctrl+C\n");

    // Keep the process running
    process.on("SIGINT", () => {
      console.log("\n🛑 Shutting down arbitrage trading system...");
      if (portfolioStreamer) portfolioStreamer.disconnect();
      if (marketDataStreamer) marketDataStreamer.disconnect();
      process.exit(0);
    });

    // Keep process alive
    process.stdin.resume();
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
      console.log(
        `🎯 Arbitrage threshold set to: ${(ARB_THRESHOLD * 100).toFixed(3)}%`
      );
    } else if (SUNDAY_TESTING) {
      // Use lower thresholds for Sunday testing
      ARB_THRESHOLD = 0.005; // 0.05% for Sunday testing
      console.log(
        `🎯 Sunday testing mode: Arbitrage threshold set to: ${(
          ARB_THRESHOLD * 100
        ).toFixed(3)}%`
      );
    }

    await main();
  } catch (error) {
    console.error("An error occurred:", error);
  }
})();

// === Upstox Cost Calculator ===
function calculateUpstoxCosts(buyAmount, sellAmount) {
  // Upstox Brokerage (₹20 or 0.05%, whichever is lower)
  const buyBrokerage = Math.min(
    UPSTOX_MAX_BROKERAGE,
    Math.max(UPSTOX_MIN_BROKERAGE, buyAmount * UPSTOX_BROKERAGE_RATE)
  );
  const sellBrokerage = Math.min(
    UPSTOX_MAX_BROKERAGE,
    Math.max(UPSTOX_MIN_BROKERAGE, sellAmount * UPSTOX_BROKERAGE_RATE)
  );
  const totalBrokerage = buyBrokerage + sellBrokerage;

  // STT (Securities Transaction Tax) - 0.05% on sell side only
  const stt = sellAmount * STT_RATE;

  // Exchange Transaction Charge - 0.0053% on both sides
  const buyExchangeCharge = buyAmount * EXCHANGE_TRANSACTION_CHARGE;
  const sellExchangeCharge = sellAmount * EXCHANGE_TRANSACTION_CHARGE;
  const totalExchangeCharge = buyExchangeCharge + sellExchangeCharge;

  // SEBI Charge - ₹10 per crore
  const sebiCharge = ((buyAmount + sellAmount) / 10000000) * 10;

  // GST on brokerage - 18%
  const gstOnBrokerage = totalBrokerage * GST_RATE;

  // Stamp Duty - 0.015% on buy side only
  const stampDuty = buyAmount * STAMP_DUTY;

  // DP Charges - ₹15.93 per trade
  const dpCharges = DP_CHARGE * 2; // Both buy and sell

  // Total deductions
  const totalDeductions =
    totalBrokerage +
    stt +
    totalExchangeCharge +
    sebiCharge +
    gstOnBrokerage +
    stampDuty +
    dpCharges;

  return {
    buyBrokerage,
    sellBrokerage,
    totalBrokerage,
    stt,
    buyExchangeCharge,
    sellExchangeCharge,
    totalExchangeCharge,
    sebiCharge,
    gstOnBrokerage,
    stampDuty,
    dpCharges,
    totalDeductions,
  };
}

function displayUpstoxCostBreakdown(buyAmount, sellAmount, symbol = "Trade") {
  const costs = calculateUpstoxCosts(buyAmount, sellAmount);

  console.log(`\n💰 Upstox Cost Breakdown for ${symbol}:`);
  console.log(
    `   Buy Amount: ₹${buyAmount.toFixed(
      2
    )} | Sell Amount: ₹${sellAmount.toFixed(2)}`
  );
  console.log(
    `   Brokerage: ₹${costs.totalBrokerage.toFixed(
      2
    )} (Buy: ₹${costs.buyBrokerage.toFixed(
      2
    )}, Sell: ₹${costs.sellBrokerage.toFixed(2)})`
  );
  console.log(`   STT: ₹${costs.stt.toFixed(2)}`);
  console.log(`   Exchange Charges: ₹${costs.totalExchangeCharge.toFixed(2)}`);
  console.log(`   SEBI Charge: ₹${costs.sebiCharge.toFixed(2)}`);
  console.log(`   GST on Brokerage: ₹${costs.gstOnBrokerage.toFixed(2)}`);
  console.log(`   Stamp Duty: ₹${costs.stampDuty.toFixed(2)}`);
  console.log(`   DP Charges: ₹${costs.dpCharges.toFixed(2)}`);
  console.log(`   Total Costs: ₹${costs.totalDeductions.toFixed(2)}`);

  return costs;
}
