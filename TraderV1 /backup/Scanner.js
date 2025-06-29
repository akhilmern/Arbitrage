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
    
    console.log(`🔍 Fetching LTP for: ${symbols}`);
    
    apiInstance.ltp(
      symbols,
      API_VERSION,
      (error, data, response) => {
        if (error) {
          console.error("❌ LTP API Error:", error);
          return reject(error);
        }
        try {
          console.log("✅ LTP Response:", JSON.stringify(data, null, 2));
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
    
    console.log(`🔍 Fetching Full Market Quote for: ${symbols}`);
    
    apiInstance.getFullMarketQuote(
      symbols,
      API_VERSION,
      (error, data, response) => {
        if (error) {
          console.error("❌ Full Quote API Error:", error);
          return reject(error);
        }
        try {
          console.log("✅ Full Quote Response:", JSON.stringify(data, null, 2));
          resolve(data.data);
        } catch (e) {
          console.error("❌ Full Quote Parse Error:", e);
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

  // Check if access token is set
  if (ACCESS_TOKEN === "YOUR_ACCESS_TOKEN") {
    console.error("❌ ERROR: Please set your access token in the Scanner.js file!");
    console.error("   Replace 'YOUR_ACCESS_TOKEN' with your actual Upstox access token.");
    return;
  }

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
        console.log(`   LTP Data: ${ltpInfo ? 'Available' : 'Missing'}`);
        console.log(`   Full Quote Data: ${fullQuoteInfo ? 'Available' : 'Missing'}`);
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
    console.error("   This could be due to:");
    console.error("   - Invalid access token");
    console.error("   - Market is closed");
    console.error("   - Network connectivity issues");
    console.error("   - API rate limiting");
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

// === Function to scan arbitrage opportunities ===
async function scanArbitrage() {
  console.log("🔍 Starting Arbitrage Scanner...\n");
  
  try {
    // Read filtered instruments file
    const filteredFile = path.join(__dirname, "../examples/websocket/place_order/filtered_matching_instruments.json");
    if (!fs.existsSync(filteredFile)) {
      console.error("❌ Filtered instruments file not found. Run compare_instruments.js first.");
      return;
    }
    
    const filteredData = JSON.parse(fs.readFileSync(filteredFile, "utf8"));
    const instruments = filteredData.map(item => item.nseKey);
    
    console.log(`📊 Scanning ${instruments.length} instruments for arbitrage...\n`);
    
    // Fetch LTP data for all instruments
    const ltpData = await fetchLTP(instruments);
    
    let opportunities = [];
    const ARB_THRESHOLD = 0.005; // 0.5%
    
    instruments.forEach((nseKey, index) => {
      const bseKey = nseKey.replace(/^NSE/, "BSE");
      const nseLTP = ltpData[nseKey]?.lastPrice;
      const bseLTP = ltpData[bseKey]?.lastPrice;
      
      if (nseLTP && bseLTP) {
        const diff = Math.abs(nseLTP - bseLTP);
        const pct = diff / Math.min(nseLTP, bseLTP);
        
        if (pct >= ARB_THRESHOLD) {
          const direction = nseLTP > bseLTP ? "Buy BSE, Sell NSE" : "Buy NSE, Sell BSE";
          opportunities.push({
            symbol: filteredData[index].symbol,
            nseLTP: nseLTP,
            bseLTP: bseLTP,
            diff: diff,
            pct: pct,
            direction: direction
          });
        }
      }
    });
    
    console.log("=".repeat(80));
    console.log("🚀 ARBITRAGE OPPORTUNITIES");
    console.log("=".repeat(80));
    
    if (opportunities.length === 0) {
      console.log("❌ No arbitrage opportunities found above 0.5% threshold.");
    } else {
      console.log(`✅ Found ${opportunities.length} arbitrage opportunities:\n`);
      opportunities.forEach((opp, index) => {
        console.log(`${index + 1}. ${opp.symbol}`);
        console.log(`   NSE: ₹${opp.nseLTP} | BSE: ₹${opp.bseLTP}`);
        console.log(`   Difference: ₹${opp.diff.toFixed(2)} (${(opp.pct * 100).toFixed(2)}%)`);
        console.log(`   Action: ${opp.direction}\n`);
      });
    }
    
    // Save arbitrage results
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const arbitrageFile = path.join(__dirname, `arbitrage_${timestamp}.json`);
    
    const arbitrageData = {
      timestamp: new Date().toISOString(),
      threshold: ARB_THRESHOLD,
      opportunities: opportunities,
      totalScanned: instruments.length
    };
    
    fs.writeFileSync(arbitrageFile, JSON.stringify(arbitrageData, null, 2));
    console.log(`💾 Arbitrage results saved to: ${arbitrageFile}`);
    
  } catch (error) {
    console.error("❌ Error during arbitrage scan:", error.message);
  }
}

// === Run ===
(async () => {
  try {
    const args = process.argv.slice(2);
    const command = args[0] || 'market';
    
    switch (command) {
      case 'market':
        if (args[1]) {
          await scanFromFile(args[1]);
        } else {
          await scanMarketData();
        }
        break;
      case 'arbitrage':
        await scanArbitrage();
        break;
      default:
        console.log("Usage:");
        console.log("  node Scanner.js market [file]  - Scan market data");
        console.log("  node Scanner.js arbitrage      - Scan arbitrage opportunities");
    }
  } catch (error) {
    console.error("An error occurred:", error);
  }
})(); 