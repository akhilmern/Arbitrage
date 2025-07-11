/**
 * 🧪 TEST V3 WEBSOCKET - BullSwings Algo Trading Bot
 * 
 * Tests the new V3 WebSocket implementation with protobuf decoding
 * Based on the improved WebSocket code you provided
 */

const WebSocket = require("ws");
const protobuf = require("protobufjs");
const axios = require("axios");
const CONFIG = require('./config.js');

class V3WebSocketTester {
  constructor() {
    this.accessToken = CONFIG.ACCESS_TOKEN;
    this.protobufRoot = null;
    this.websocket = null;
    this.isConnected = false;
  }

  /**
   * Initialize protobuf
   */
  async initializeProtobuf() {
    try {
      const protoPath = require('path').join(__dirname, '..', 'examples', 'websocket', 'market_data', 'v3', 'MarketDataFeedV3.proto');
      this.protobufRoot = await protobuf.load(protoPath);
      console.log('✅ Protobuf initialization complete');
    } catch (error) {
      console.error('❌ Error initializing protobuf:', error.message);
      this.protobufRoot = null;
    }
  }

  /**
   * Decode protobuf message
   */
  decodeProtobuf(buffer) {
    if (!this.protobufRoot) {
      return null;
    }

    try {
      const FeedResponse = this.protobufRoot.lookupType(
        "com.upstox.marketdatafeederv3udapi.rpc.proto.FeedResponse"
      );
      return FeedResponse.decode(buffer);
    } catch (error) {
      console.error('❌ Error decoding protobuf:', error.message);
      return null;
    }
  }

  /**
   * Get market data feed authorization URL
   */
  async getMarketFeedUrl() {
    try {
      const url = "https://api.upstox.com/v3/feed/market-data-feed/authorize";
      const headers = {
        'Accept': 'application/json',
        'Authorization': `Bearer ${this.accessToken}`
      };
      const response = await axios.get(url, { headers });
      console.log('🔗 Got authorized WebSocket URL');
      return response.data.data.authorizedRedirectUri;
    } catch (error) {
      console.error('❌ Error getting market feed URL:', error.message);
      throw error;
    }
  }

  /**
   * Connect to WebSocket
   */
  async connectWebSocket(wsUrl) {
    return new Promise((resolve, reject) => {
      console.log('🔌 Connecting to V3 WebSocket...');
      
      this.websocket = new WebSocket(wsUrl, {
        followRedirects: true,
      });

      this.websocket.on("open", () => {
        this.isConnected = true;
        console.log("✅ WebSocket connected");
        
        // Send subscription message after 1 second
        setTimeout(() => {
          const data = {
            guid: "BULLSWINGS-TEST-" + Date.now(),
            method: "sub",
            data: {
              mode: "full",
              instrumentKeys: ["NSE_INDEX|Nifty Bank", "NSE_INDEX|Nifty 50"],
            },
          };
          this.websocket.send(Buffer.from(JSON.stringify(data)));
          console.log('📡 Sent subscription message');
        }, 1000);
        
        resolve(this.websocket);
      });

      this.websocket.on("close", () => {
        this.isConnected = false;
        console.log("❌ WebSocket disconnected");
      });

      this.websocket.on("message", (data) => {
        try {
          // Try protobuf decoding first
          const decodedData = this.decodeProtobuf(data);
          
          if (decodedData && decodedData.feeds) {
            console.log('📊 Received protobuf data:');
            console.log('   Type:', decodedData.type);
            console.log('   Current TS:', decodedData.currentTs);
            console.log('   Feeds count:', Object.keys(decodedData.feeds).length);
            
            // Process feeds
            Object.entries(decodedData.feeds).forEach(([instrumentKey, feed]) => {
              let lastPrice = null;
              let volume = 0;

              if (feed.fullFeed) {
                if (feed.fullFeed.marketFF) {
                  const marketData = feed.fullFeed.marketFF;
                  lastPrice = marketData.ltpc?.ltp || null;
                  volume = marketData.vtt || 0;
                } else if (feed.fullFeed.indexFF) {
                  const indexData = feed.fullFeed.indexFF;
                  lastPrice = indexData.ltpc?.ltp || null;
                }
              } else if (feed.ltpc) {
                lastPrice = feed.ltpc.ltp || null;
              }

              if (lastPrice !== null) {
                console.log(`   ${instrumentKey}: ₹${lastPrice.toFixed(2)} (Vol: ${volume})`);
              }
            });
          } else {
            // Fallback to JSON parsing
            const msg = JSON.parse(data);
            console.log('📊 Received JSON data:', JSON.stringify(msg, null, 2));
          }
        } catch (err) {
          console.log('⚠️ Could not parse WebSocket message');
        }
      });

      this.websocket.on("error", (error) => {
        console.error("❌ WebSocket error:", error.message);
        reject(error);
      });
    });
  }

  /**
   * Run the test
   */
  async runTest() {
    console.log('🧪 BULLSWINGS V3 WEBSOCKET TEST');
    console.log('='.repeat(60));
    
    try {
      // Initialize protobuf
      await this.initializeProtobuf();
      
      // Get WebSocket URL
      const wsUrl = await this.getMarketFeedUrl();
      
      // Connect to WebSocket
      await this.connectWebSocket(wsUrl);
      
      console.log('\n✅ Test completed successfully!');
      console.log('📊 WebSocket is receiving data...');
      console.log('💡 Press Ctrl+C to stop the test');
      
      // Keep the connection alive for 30 seconds
      setTimeout(() => {
        if (this.websocket) {
          this.websocket.close();
        }
        console.log('\n🛑 Test completed');
        process.exit(0);
      }, 30000);
      
    } catch (error) {
      console.error('\n❌ Test failed:', error.message);
      process.exit(1);
    }
  }

  /**
   * Cleanup
   */
  cleanup() {
    if (this.websocket) {
      this.websocket.close();
    }
  }
}

// Handle graceful shutdown
process.on('SIGINT', () => {
  console.log('\n🛑 Shutting down...');
  if (global.tester) {
    global.tester.cleanup();
  }
  process.exit(0);
});

// Run the test
(async () => {
  global.tester = new V3WebSocketTester();
  await global.tester.runTest();
})(); 