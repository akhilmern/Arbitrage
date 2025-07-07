/**
 * 🚀 BULLSWINGS ALGO TRADING BOT - Main Application
 * 
 * Complete automated trading system based on Supertrend + RSI + Volume strategy
 * Features:
 * - Real-time market scanning across 50 FNO instruments
 * - Automated signal generation and ranking
 * - Paper trading with position management
 * - Risk management and performance tracking
 * - Detailed reporting and logging
 */

const DataManager = require('./data_manager.js');
const Scanner = require('./scanner.js');
const TradingEngine = require('./trading_engine.js');
const CONFIG = require('./config.js');
const fs = require('fs');
const path = require('path');

class BullSwingsBot {
  constructor() {
    this.config = CONFIG;
    this.isRunning = false;
    this.startTime = null;
    
    // Initialize components
    this.dataManager = new DataManager();
    this.scanner = new Scanner(this.dataManager);
    this.tradingEngine = new TradingEngine(this.dataManager);
    
    // Performance tracking
    this.scanCount = 0;
    this.tradeCount = 0;
    this.lastPerformanceDisplay = Date.now();
    
    // Setup graceful shutdown
    this.setupGracefulShutdown();
  }

  /**
   * Initialize the bot
   */
  async initialize() {
    console.log('🚀 BULLSWINGS ALGO TRADING BOT');
    console.log('='.repeat(80));
    console.log('📊 Strategy: Supertrend + RSI + Smart Volume + Bullish Entry');
    console.log('📈 Timeframe: 5-minute candles');
    console.log('🎯 Instruments: 50 FNO stocks');
    console.log('💰 Mode: Paper Trading');
    console.log('='.repeat(80));
    
    try {
      // Initialize data manager
      console.log('\n📡 Initializing Data Manager...');
      await this.dataManager.initialize();
      
      // Display initial performance
      console.log('\n💰 Initial Performance:');
      this.tradingEngine.displayPerformance();
      
      console.log('\n✅ Bot initialized successfully!');
      return true;
      
    } catch (error) {
      console.error('❌ Error initializing bot:', error.message);
      return false;
    }
  }

  /**
   * Start the bot
   */
  async start() {
    if (this.isRunning) {
      console.log('⚠️ Bot is already running');
      return;
    }
    
    console.log('\n🚀 Starting BullSwings Bot...');
    
    // Wait for WebSocket connection and real-time data
    console.log('⏳ Waiting for real-time market data...');
    const hasRealTimeData = await this.dataManager.waitForRealTimeData(60);
    
    if (!hasRealTimeData) {
      console.log('❌ Failed to get real-time data. Bot cannot start safely.');
      console.log('💡 Please check your internet connection and Upstox API access.');
      return;
    }
    
    this.isRunning = true;
    this.startTime = new Date();
    
    // Start continuous scanning
    this.scanner.startContinuousScanning();
    
    // Start trading loop
    this.startTradingLoop();
    
    // Start performance monitoring
    this.startPerformanceMonitoring();
    
    console.log('✅ Bot started successfully!');
    console.log('📊 Bot will scan markets every 5 minutes and execute trades automatically');
    console.log('💡 Press Ctrl+C to stop the bot');
  }

  /**
   * Main trading loop
   */
  startTradingLoop() {
    // Check for new signals and execute trades every 30 seconds
    setInterval(() => {
      if (!this.isRunning) return;
      
      this.processSignals();
      this.updatePositions();
      this.checkExitConditions();
    }, 30000); // 30 seconds
  }

  /**
   * Process new signals and open positions
   */
  processSignals() {
    try {
      const topSignals = this.scanner.getTopSignals();
      const validSignals = this.scanner.getValidSignals();
      
      if (validSignals.length === 0) {
        return;
      }
      
      console.log(`\n🔍 Processing ${validSignals.length} valid signals...`);
      
      // Debug: Print signalStrength and entryCondition for each valid signal
      validSignals.forEach(signal => {
        console.log(`DEBUG: ${signal.symbol} | signalStrength: ${signal.signal.signalStrength} | entryCondition: ${signal.signal.entryCondition}`);
      });
      
      // Sort by ranking score and entry condition
      const entrySignals = validSignals
        .filter(signal => signal.signal.entryCondition)
        .sort((a, b) => b.rankingScore - a.rankingScore);
      
      // Try to open positions for top signals
      for (const signal of entrySignals) {
        const canOpen = this.tradingEngine.canOpenPosition(signal);
        
        if (canOpen.canOpen) {
          console.log(`🎯 Opening position for ${signal.symbol} (Rank: ${signal.rankingScore.toFixed(1)})`);
          this.tradingEngine.openPosition(signal);
          this.tradeCount++;
        } else {
          console.log(`⏸️  Cannot open position for ${signal.symbol}: ${canOpen.reason}`);
        }
      }
      
    } catch (error) {
      console.error('❌ Error processing signals:', error.message);
    }
  }

  /**
   * Update existing positions with current prices
   */
  updatePositions() {
    try {
      const positions = this.tradingEngine.getPositions();
      for (const position of positions) {
        // Get current price from data manager (prefer real-time LTP)
        const instrumentData = this.dataManager.getInstrumentData(position.symbol);
        if (instrumentData && instrumentData.candles && instrumentData.candles.length > 0) {
          let lastCandle = instrumentData.candles[instrumentData.candles.length - 1];
          let currentPrice = lastCandle.close;
          // Use real-time LTP if available
          if (instrumentData.lastLTP && typeof instrumentData.lastLTP === 'number') {
            const hasRecentData = this.dataManager.hasRecentRealTimeData(position.symbol, 30);
            if (hasRecentData) {
              currentPrice = instrumentData.lastLTP;
            }
          }
          this.tradingEngine.updatePosition(position.symbol, currentPrice);
        } else {
          // Log and skip if no valid data
          console.warn(`⚠️ No valid instrument data or candles for ${position.symbol}, skipping update.`);
        }
      }
    } catch (error) {
      console.error('❌ Error updating positions:', error.message);
    }
  }

  /**
   * Check exit conditions for all positions
   */
  checkExitConditions() {
    try {
      const positions = this.tradingEngine.getPositions();
      
      for (const position of positions) {
        // Get current signal for this symbol
        const instrumentData = this.dataManager.getInstrumentData(position.symbol);
        let currentSignal = null;
        
        if (instrumentData) {
          // Re-analyze the instrument to get current signal
          const analysis = this.scanner.analyzeInstrument(instrumentData);
          if (analysis) {
            currentSignal = analysis;
          }
        }
        
        // Check if position should be closed
        const shouldClose = this.tradingEngine.shouldClosePosition(position, currentSignal);
        
        if (shouldClose.shouldClose) {
          console.log(`🔴 Closing position for ${position.symbol}: ${shouldClose.reason}`);
          this.tradingEngine.closePosition(position.symbol, shouldClose.reason);
        }
      }
      
    } catch (error) {
      console.error('❌ Error checking exit conditions:', error.message);
    }
  }

  /**
   * Start performance monitoring
   */
  startPerformanceMonitoring() {
    // Display performance every 5 minutes
    setInterval(() => {
      if (!this.isRunning) return;
      
      const now = Date.now();
      if (now - this.lastPerformanceDisplay >= 300000) { // 5 minutes
        this.displayStatus();
        this.lastPerformanceDisplay = now;
      }
    }, 60000); // Check every minute
  }

  /**
   * Display current status
   */
  displayStatus() {
    const uptime = this.getUptime();
    const scanStats = this.scanner.getScanStats();
    const positions = this.tradingEngine.getPositions();
    
    console.log('\n' + '='.repeat(80));
    console.log('📊 BULLSWINGS BOT STATUS');
    console.log('='.repeat(80));
    console.log(`⏰ Uptime: ${uptime}`);
    console.log(`🔍 Scans Completed: ${this.scanCount}`);
    console.log(`📈 Trades Executed: ${this.tradeCount}`);
    console.log(`📊 Active Signals: ${scanStats.validSignals}`);
    console.log(`🔓 Open Positions: ${positions.length}`);
    console.log(`⏰ Last Scan: ${scanStats.lastScanTime?.toLocaleTimeString()}`);
    
    // Display open positions
    if (positions.length > 0) {
      console.log('\n🔓 OPEN POSITIONS:');
      console.log('-'.repeat(80));
      
      positions.forEach((pos, index) => {
        const emoji = pos.pnl >= 0 ? '💰' : '📉';
        console.log(`${index + 1}. ${pos.symbol} ${emoji}`);
        console.log(`   Entry: ₹${pos.entryPrice.toFixed(2)} | Current: ₹${pos.currentPrice.toFixed(2)}`);
        console.log(`   P&L: ₹${pos.pnl.toFixed(2)} (${pos.pnlPercent.toFixed(2)}%)`);
        console.log(`   Hold Time: ${this.formatDuration(pos.entryTime, new Date())}`);
        console.log('');
      });
    }
    
    // Display performance
    this.tradingEngine.displayPerformance();
  }

  /**
   * Stop the bot
   */
  async stop() {
    if (!this.isRunning) {
      console.log('⚠️ Bot is not running');
      return;
    }
    
    console.log('\n🛑 Stopping BullSwings Bot...');
    this.isRunning = false;
    
    // Stop scanning
    this.scanner.stopContinuousScanning();
    
    // Close all positions
    await this.closeAllPositions();
    
    // Shutdown data manager
    this.dataManager.shutdown();
    
    // Display final performance
    console.log('\n📊 FINAL PERFORMANCE SUMMARY:');
    this.tradingEngine.displayPerformance();
    
    // Save final data
    this.saveFinalData();
    
    console.log('✅ Bot stopped successfully!');
  }

  /**
   * Close all open positions
   */
  async closeAllPositions() {
    const positions = this.tradingEngine.getPositions();
    
    if (positions.length > 0) {
      console.log(`\n🔴 Closing ${positions.length} open positions...`);
      
      for (const position of positions) {
        this.tradingEngine.closePosition(position.symbol, 'Bot Shutdown');
        await new Promise(resolve => setTimeout(resolve, 1000)); // 1 second delay
      }
    }
  }

  /**
   * Save final data
   */
  saveFinalData() {
    try {
      const resultsDir = path.join(__dirname, 'Results');
      if (!fs.existsSync(resultsDir)) {
        fs.mkdirSync(resultsDir, { recursive: true });
      }
      
      // Save final performance report
      const performancePath = path.join(resultsDir, CONFIG.LOGGING.PERFORMANCE_FILE);
      const performanceData = {
        timestamp: new Date().toISOString(),
        uptime: this.getUptime(),
        startTime: this.startTime?.toISOString(),
        endTime: new Date().toISOString(),
        scanCount: this.scanCount,
        tradeCount: this.tradeCount,
        performance: this.tradingEngine.getPerformanceSummary(),
        scanStats: this.scanner.getScanStats()
      };
      
      fs.writeFileSync(performancePath, JSON.stringify(performanceData, null, 2));
      console.log('💾 Final performance data saved');
      
    } catch (error) {
      console.error('❌ Error saving final data:', error.message);
    }
  }

  /**
   * Setup graceful shutdown
   */
  setupGracefulShutdown() {
    process.on('SIGINT', async () => {
      console.log('\n🛑 Received SIGINT, shutting down gracefully...');
      await this.stop();
      process.exit(0);
    });
    
    process.on('SIGTERM', async () => {
      console.log('\n🛑 Received SIGTERM, shutting down gracefully...');
      await this.stop();
      process.exit(0);
    });
  }

  /**
   * Get bot uptime
   */
  getUptime() {
    if (!this.startTime) return 'Not started';
    
    const duration = Date.now() - this.startTime.getTime();
    const hours = Math.floor(duration / (1000 * 60 * 60));
    const minutes = Math.floor((duration % (1000 * 60 * 60)) / (1000 * 60));
    const seconds = Math.floor((duration % (1000 * 60)) / 1000);
    
    return `${hours}h ${minutes}m ${seconds}s`;
  }

  /**
   * Format duration
   */
  formatDuration(start, end) {
    const duration = end - start;
    const minutes = Math.floor(duration / (1000 * 60));
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);
    
    if (days > 0) {
      return `${days}d ${hours % 24}h ${minutes % 60}m`;
    } else if (hours > 0) {
      return `${hours}h ${minutes % 60}m`;
    } else {
      return `${minutes}m`;
    }
  }

  /**
   * Run a single scan (for testing)
   */
  async runSingleScan() {
    console.log('🔍 Running single scan...');
    
    const signals = await this.scanner.performScan();
    this.scanner.displayScanResults();
    
    return signals;
  }

  /**
   * Get bot status
   */
  getStatus() {
    return {
      isRunning: this.isRunning,
      startTime: this.startTime,
      uptime: this.getUptime(),
      scanCount: this.scanCount,
      tradeCount: this.tradeCount,
      scanStats: this.scanner.getScanStats(),
      performance: this.tradingEngine.getPerformanceSummary()
    };
  }
}

// Main execution
async function main() {
  const bot = new BullSwingsBot();
  
  // Initialize bot
  const initialized = await bot.initialize();
  if (!initialized) {
    console.error('❌ Failed to initialize bot');
    process.exit(1);
  }
  
  // Start bot
  await bot.start();
}

// Run if called directly
if (require.main === module) {
  main().catch(error => {
    console.error('❌ Fatal error:', error.message);
    process.exit(1);
  });
}

module.exports = BullSwingsBot; 