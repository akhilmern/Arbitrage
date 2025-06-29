// Import required modules
const fs = require("fs");
const path = require("path");
var UpstoxClient = require("upstox-js-sdk");

// === CONFIGURATION ===
const API_VERSION = "2.0";
const ACCESS_TOKEN = "YOUR_ACCESS_TOKEN"; // <-- Replace with your token

// === Upstox SDK Setup ===
let defaultClient = UpstoxClient.ApiClient.instance;
let OAUTH2 = defaultClient.authentications["OAUTH2"];
OAUTH2.accessToken = ACCESS_TOKEN;

// === Sample instruments to scan (you can modify this list) ===
const INSTRUMENTS_TO_SCAN = [
  "NSE_EQ|INE002A01018", // RELIANCE
  "NSE_EQ|INE467B01029", // TCS
  "NSE_EQ|INE009A01021", // INFOSYS
  "NSE_EQ|INE848E01016", // HDFC BANK
  "NSE_EQ|INE238A01034", // ICICI BANK
];

// === Helper: Fetch LTP for instruments ===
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

// === Helper: Fetch full market quote (includes depth) ===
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

// === Helper: Format market depth data ===
function formatMarketDepth(depth) {
  if (!depth || !depth.buy || !depth.sell) return null;
  
  const buyOrders = depth.buy.slice(0, 5); // Top 5 buy orders
  const sellOrders = depth.sell.slice(0, 5); // Top 5 sell orders
  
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

// === Main Market Data Scanner ===
async function scanMarketData() {
  console.log("🔍 Starting Market Data Scanner...\n");
  console.log(`📊 Scanning ${INSTRUMENTS_TO_SCAN.length} instruments\n`);

  try {
    // Fetch both LTP and full market quote data
    const [ltpData, fullQuoteData] = await Promise.all([
      fetchLTP(INSTRUMENTS_TO_SCAN),
      fetchFullMarketQuote(INSTRUMENTS_TO_SCAN)
    ]);

    console.log("=".repeat(80));
    console.log("📈 LIVE MARKET DATA & DEPTH");
    console.log("=".repeat(80));

    INSTRUMENTS_TO_SCAN.forEach((instrumentKey, index) => {
      const ltpInfo = ltpData[instrumentKey];
      const fullQuoteInfo = fullQuoteData[instrumentKey];
      
      if (ltpInfo && fullQuoteInfo) {
        console.log(`\n${index + 1}. ${fullQuoteInfo.symbol || instrumentKey}`);
        console.log("-".repeat(50));
        
        // Basic price info
        console.log(`💰 Last Price: ₹${fullQuoteInfo.last_price}`);
        console.log(`📊 Change: ₹${fullQuoteInfo.net_change} (${((fullQuoteInfo.net_change / (fullQuoteInfo.last_price - fullQuoteInfo.net_change)) * 100).toFixed(2)}%)`);
        console.log(`📈 Day High: ₹${fullQuoteInfo.ohlc?.high || 'N/A'}`);
        console.log(`📉 Day Low: ₹${fullQuoteInfo.ohlc?.low || 'N/A'}`);
        console.log(`📊 Volume: ${fullQuoteInfo.volume?.toLocaleString() || 'N/A'}`);
        
        // Market depth
        const depth = formatMarketDepth(fullQuoteInfo.depth);
        if (depth) {
          console.log("\n📋 MARKET DEPTH:");
          console.log("Buy Orders (Top 5):");
          depth.buy.forEach((order, i) => {
            console.log(`  ${i + 1}. ₹${order.price} | Qty: ${order.quantity.toLocaleString()} | Orders: ${order.orders}`);
          });
          
          console.log("\nSell Orders (Top 5):");
          depth.sell.forEach((order, i) => {
            console.log(`  ${i + 1}. ₹${order.price} | Qty: ${order.quantity.toLocaleString()} | Orders: ${order.orders}`);
          });
        }
        
        // Additional info
        console.log(`\n⏰ Last Trade Time: ${new Date(parseInt(fullQuoteInfo.last_trade_time)).toLocaleTimeString()}`);
        console.log(`🔄 Total Buy Qty: ${fullQuoteInfo.total_buy_quantity?.toLocaleString() || 'N/A'}`);
        console.log(`🔄 Total Sell Qty: ${fullQuoteInfo.total_sell_quantity?.toLocaleString() || 'N/A'}`);
        
      } else {
        console.log(`\n❌ ${instrumentKey}: Data not available`);
      }
    });

    // Save data to file
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const outputFile = path.join(__dirname, `market_data_${timestamp}.json`);
    
    const outputData = {
      timestamp: new Date().toISOString(),
      instruments: INSTRUMENTS_TO_SCAN,
      ltpData: ltpData,
      fullQuoteData: fullQuoteData
    };
    
    fs.writeFileSync(outputFile, JSON.stringify(outputData, null, 2));
    
    console.log("\n" + "=".repeat(80));
    console.log("✅ SCAN COMPLETE");
    console.log("=".repeat(80));
    console.log(`💾 Data saved to: ${outputFile}`);
    console.log(`📊 Scanned instruments: ${INSTRUMENTS_TO_SCAN.length}`);
    console.log(`⏰ Timestamp: ${new Date().toLocaleString()}`);

  } catch (error) {
    console.error("❌ Error during market data scan:", error.message);
  }
}

// === Function to scan from file ===
async function scanFromFile(filePath) {
  try {
    const fileContent = fs.readFileSync(filePath, "utf8");
    const instruments = JSON.parse(fileContent);
    
    if (Array.isArray(instruments)) {
      console.log(`📁 Loading ${instruments.length} instruments from file: ${filePath}`);
      INSTRUMENTS_TO_SCAN.length = 0; // Clear array
      INSTRUMENTS_TO_SCAN.push(...instruments);
      await scanMarketData();
    } else {
      console.error("❌ File should contain an array of instrument keys");
    }
  } catch (error) {
    console.error("❌ Error reading file:", error.message);
  }
}

// === Run ===
(async () => {
  try {
    // Check if file argument is provided
    const args = process.argv.slice(2);
    if (args.length > 0) {
      await scanFromFile(args[0]);
    } else {
      await scanMarketData();
    }
  } catch (error) {
    console.error("An error occurred:", error);
  }
})(); 