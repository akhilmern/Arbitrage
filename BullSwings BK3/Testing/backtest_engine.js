/**
 * 📊 BACKTEST ENGINE - BullSwings Historical Trading Simulation
 * 
 * Simulates trading on historical data from 5 days ago
 * Moves forward candle by candle to test strategy performance
 * Provides realistic backtesting results without affecting live bot
 */

const DataManager = require('./data_manager.js');
const Scanner = require('./scanner.js');
const TradingEngine = require('./trading_engine.js');
const CONFIG = require('./config.js');
const fs = require('fs');
const path = require('path');

class BacktestEngine {
  constructor() {
    this.config = CONFIG;
    this.isRunning = false;
    this.startTime = null;
    
    // Initialize components
    this.dataManager = new DataManager();
    this.scanner = new Scanner(this.dataManager);
    this.tradingEngine = new TradingEngine();
    
    // Backtesting specific
    this.currentDate = null;
    this.currentCandleIndex = 0;
    this.totalCandles = 0;
    this.processedCandles = 0;
    this.backtestResults = [];
    
    // Performance tracking
    this.initialCapital = this.config.TRADING.INITIAL_CAPITAL;
    this.peakCapital = this.initialCapital;
    this.maxDrawdown = 0;
    this.winRate = 0;
    this.totalTrades = 0;
    this.winningTrades = 0;
    this.losingTrades = 0;
  }

  /**
   * Initialize backtest with data from 5 days ago
   */
  async initialize() {
    console.log('📊 BULLSWINGS BACKTEST ENGINE');
    console.log('='.repeat(60));
    console.log('📈 Strategy: Supertrend + RSI + Smart Volume + Bullish Entry');
    console.log('📅 Period: 5 days ago to present');
    console.log('💰 Mode: Historical Simulation');
    console.log('='.repeat(60));
    
    try {
      // Initialize data manager
      console.log('\n📡 Loading historical data...');
      await this.dataManager.initialize();
      
      // Set start date to 5 days ago
      this.startDate = new Date();
      this.startDate.setDate(this.startDate.getDate() - 5);
      this.currentDate = new Date(this.startDate);
      
      // Set end date to present
      this.endDate = new Date();
      
      // Calculate total candles across all instruments
      this.calculateTotalCandles();
      
      console.log(`📊 Backtest initialized with ${this.totalCandles} total candles`);
      console.log(`📅 Trading Period: ${this.startDate.toDateString()} to ${this.endDate.toDateString()}`);
      
      return true;
      
    } catch (error) {
      console.error('❌ Error initializing backtest:', error.message);
      return false;
    }
  }

  /**
   * Calculate total candles across all instruments
   */
  calculateTotalCandles() {
    this.totalCandles = 0;
    const instruments = this.dataManager.getAllInstrumentData();
    
    instruments.forEach(instrument => {
      if (instrument.candles.length > 0) {
        // Find candles from start date onwards
        const startTime = this.startDate.getTime();
        const endTime = this.endDate.getTime();
        const relevantCandles = instrument.candles.filter(candle => 
          candle.timestamp.getTime() >= startTime && candle.timestamp.getTime() <= endTime
        );
        this.totalCandles += relevantCandles.length;
      }
    });
    
    console.log(`📊 Total relevant candles: ${this.totalCandles}`);
  }

  /**
   * Start backtest simulation
   */
  async start() {
    if (this.isRunning) {
      console.log('⚠️ Backtest is already running');
      return;
    }
    
    console.log('\n🚀 Starting Backtest Simulation...');
    this.isRunning = true;
    this.startTime = new Date();
    
    // Process candles one by one
    await this.processCandles();
    
    // Generate final results
    this.generateResults();
    
    console.log('\n✅ Backtest completed!');
  }

  /**
   * Process all candles chronologically
   */
  async processCandles() {
    const instruments = this.dataManager.getAllInstrumentData();
    const allCandles = [];
    
    // Collect all candles with timestamps
    instruments.forEach(instrument => {
      const startTime = this.startDate.getTime();
      const endTime = this.endDate.getTime();
      const relevantCandles = instrument.candles.filter(candle => 
        candle.timestamp.getTime() >= startTime && candle.timestamp.getTime() <= endTime
      );
      
      relevantCandles.forEach(candle => {
        allCandles.push({
          symbol: instrument.symbol,
          instrument: instrument,
          candle: candle,
          timestamp: candle.timestamp.getTime()
        });
      });
    });
    
    // Sort by timestamp
    allCandles.sort((a, b) => a.timestamp - b.timestamp);
    
    console.log(`📊 Processing ${allCandles.length} candles chronologically...`);
    
    // Process each candle
    for (let i = 0; i < allCandles.length; i++) {
      const candleData = allCandles[i];
      this.processedCandles++;
      
      // Update current date
      this.currentDate = new Date(candleData.timestamp);
      
      // Update instrument data with this candle
      this.updateInstrumentData(candleData.symbol, candleData.candle);
      
      // Run analysis every 5 minutes (simulate scan interval)
      if (i % 5 === 0 || i === allCandles.length - 1) {
        await this.runAnalysis();
      }
      
      // Update positions with current prices
      this.updatePositions();
      
      // Check exit conditions
      this.checkExitConditions();
      
      // Progress update
      if (i % 100 === 0 || i === allCandles.length - 1) {
        const progress = ((i + 1) / allCandles.length * 100).toFixed(1);
        console.log(`📊 Progress: ${progress}% (${i + 1}/${allCandles.length})`);
      }
    }
  }

  /**
   * Update instrument data with new candle
   */
  updateInstrumentData(symbol, newCandle) {
    const instrument = this.dataManager.getInstrumentData(symbol);
    if (!instrument) return;
    
    // For backtesting, we only use historical data up to the current timestamp
    // Remove any candles beyond the current timestamp
    instrument.candles = instrument.candles.filter(candle => 
      candle.timestamp.getTime() <= newCandle.timestamp.getTime()
    );
    
    // Add the new candle if it's not already present
    const exists = instrument.candles.some(candle => 
      candle.timestamp.getTime() === newCandle.timestamp.getTime()
    );
    
    if (!exists) {
      instrument.candles.push(newCandle);
      // Sort by timestamp to maintain chronological order
      instrument.candles.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
    }
    
    instrument.lastUpdate = new Date(newCandle.timestamp);
  }

  /**
   * Run analysis and generate signals
   */
  async runAnalysis() {
    try {
      // Get current market data
      const activeInstruments = this.dataManager.getActiveInstruments();
      
      if (activeInstruments.length === 0) return;
      
      // Run scanner analysis
      const signals = [];
      
      for (const instrument of activeInstruments) {
        const analysis = this.scanner.analyzeInstrument(instrument);
        if (analysis && analysis.signal.signalStrength > 0) {
          signals.push({
            symbol: instrument.symbol,
            instrumentKey: instrument.instrumentKey,
            currentPrice: instrument.candles[instrument.candles.length - 1].close,
            signal: analysis,
            rankingScore: analysis.signal.signalStrength,
            metadata: {
              timestamp: this.currentDate,
              volume: instrument.candles[instrument.candles.length - 1].volume
            }
          });
        }
      }
      
      // Sort by ranking score
      signals.sort((a, b) => b.rankingScore - a.rankingScore);
      
      // Process top signals
      const topSignals = signals.slice(0, 5);
      
      for (const signal of topSignals) {
        if (signal.signal.entryCondition) {
          const canOpen = this.tradingEngine.canOpenPosition(signal);
          
          if (canOpen.canOpen) {
            console.log(`🎯 [${this.currentDate.toLocaleString()}] Opening position for ${signal.symbol} (Rank: ${signal.rankingScore.toFixed(1)})`);
            this.tradingEngine.openPosition(signal, this.currentDate);
            this.totalTrades++;
          }
        }
      }
      
    } catch (error) {
      console.error('❌ Error in analysis:', error.message);
    }
  }

  /**
   * Update positions with current prices
   */
  updatePositions() {
    try {
      const positions = this.tradingEngine.getPositions();
      
      for (const position of positions) {
        const instrumentData = this.dataManager.getInstrumentData(position.symbol);
        
        if (instrumentData && instrumentData.candles.length > 0) {
          const currentPrice = instrumentData.candles[instrumentData.candles.length - 1].close;
          this.tradingEngine.updatePosition(position.symbol, currentPrice);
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
        const shouldClose = this.tradingEngine.shouldClosePosition(position);
        
        if (shouldClose.shouldClose) {
          console.log(`🔴 [${this.currentDate.toLocaleString()}] Closing position for ${position.symbol}: ${shouldClose.reason}`);
          this.tradingEngine.closePosition(position.symbol, shouldClose.reason, this.currentDate);
          
          // Track win/loss
          if (position.pnl > 0) {
            this.winningTrades++;
          } else {
            this.losingTrades++;
          }
        }
      }
      
    } catch (error) {
      console.error('❌ Error checking exit conditions:', error.message);
    }
  }

  /**
   * Generate final backtest results
   */
  generateResults() {
    const performance = this.tradingEngine.getPerformanceSummary();
    const finalCapital = performance.currentCapital;
    const totalPnL = performance.totalPnL;
    const pnlPercent = ((totalPnL / this.initialCapital) * 100);
    
    // Calculate additional metrics
    this.winRate = this.totalTrades > 0 ? (this.winningTrades / this.totalTrades * 100) : 0;
    this.maxDrawdown = this.calculateMaxDrawdown();
    
    // Generate results object
    const results = {
      backtestRunTime: new Date().toISOString(),
      tradingPeriod: {
        start: this.startDate.toISOString(),
        end: this.endDate.toISOString(),
        startDate: this.startDate.toDateString(),
        endDate: this.endDate.toDateString(),
        duration: this.formatDuration(this.startTime, new Date())
      },
      performance: {
        initialCapital: this.initialCapital,
        finalCapital: finalCapital,
        totalPnL: totalPnL,
        pnlPercent: pnlPercent,
        maxDrawdown: this.maxDrawdown,
        winRate: this.winRate,
        totalTrades: this.totalTrades,
        winningTrades: this.winningTrades,
        losingTrades: this.losingTrades
      },
      strategy: {
        name: 'Supertrend + RSI + Volume',
        timeframe: '1minute',
        instruments: this.dataManager.getAllInstrumentData().length
      },
      trades: this.tradingEngine.trades
    };
    
    this.backtestResults = results;
    
    // Save results
    this.saveResults(results);
    
    // Display results
    this.displayResults(results);
  }

  /**
   * Calculate maximum drawdown
   */
  calculateMaxDrawdown() {
    let maxDrawdown = 0;
    let peak = this.initialCapital;
    
    // Track capital changes through trades
    let currentCapital = this.initialCapital;
    
    this.tradingEngine.trades.forEach(trade => {
      if (trade.type === 'BUY') {
        currentCapital -= trade.quantity * trade.price;
      } else if (trade.type === 'SELL') {
        currentCapital += trade.quantity * trade.price;
      }
      
      if (currentCapital > peak) {
        peak = currentCapital;
      }
      
      const drawdown = (peak - currentCapital) / peak * 100;
      if (drawdown > maxDrawdown) {
        maxDrawdown = drawdown;
      }
    });
    
    return maxDrawdown;
  }

  /**
   * Save backtest results
   */
  saveResults(results) {
    try {
      const resultsDir = path.join(__dirname, 'Results');
      if (!fs.existsSync(resultsDir)) {
        fs.mkdirSync(resultsDir, { recursive: true });
      }
      
      const filename = `backtest_results_${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
      const filepath = path.join(resultsDir, filename);
      
      fs.writeFileSync(filepath, JSON.stringify(results, null, 2));
      console.log(`💾 Results saved to: ${filepath}`);
      
    } catch (error) {
      console.error('❌ Error saving results:', error.message);
    }
  }

  /**
   * Display backtest results
   */
  displayResults(results) {
    console.log('\n' + '='.repeat(80));
    console.log('📊 BULLSWINGS BACKTEST RESULTS');
    console.log('='.repeat(80));
    
    console.log(`📅 Trading Period: ${results.tradingPeriod.startDate} to ${results.tradingPeriod.endDate}`);
    console.log(`⏱️  Backtest Duration: ${results.tradingPeriod.duration}`);
    console.log(`📈 Instruments: ${results.strategy.instruments}`);
    console.log(`🎯 Strategy: ${results.strategy.name}`);
    console.log(`🕐 Backtest Run: ${new Date(results.backtestRunTime).toLocaleString()}`);
    
    console.log('\n💰 PERFORMANCE SUMMARY:');
    console.log('-'.repeat(50));
    console.log(`💰 Initial Capital: ₹${results.performance.initialCapital.toLocaleString()}`);
    console.log(`💵 Final Capital: ₹${results.performance.finalCapital.toLocaleString()}`);
    console.log(`📈 Total P&L: ₹${results.performance.totalPnL.toFixed(2)} (${results.performance.pnlPercent.toFixed(2)}%)`);
    console.log(`📉 Max Drawdown: ${results.performance.maxDrawdown.toFixed(2)}%`);
    
    console.log('\n📊 TRADING STATISTICS:');
    console.log('-'.repeat(50));
    console.log(`🎯 Total Trades: ${results.performance.totalTrades}`);
    console.log(`✅ Winning Trades: ${results.performance.winningTrades}`);
    console.log(`❌ Losing Trades: ${results.performance.losingTrades}`);
    console.log(`📊 Win Rate: ${results.performance.winRate.toFixed(1)}%`);
    
    console.log('\n' + '='.repeat(80));
  }

  /**
   * Format duration between two dates
   */
  formatDuration(start, end) {
    const duration = end - start;
    const hours = Math.floor(duration / (1000 * 60 * 60));
    const minutes = Math.floor((duration % (1000 * 60 * 60)) / (1000 * 60));
    const seconds = Math.floor((duration % (1000 * 60)) / 1000);
    
    return `${hours}h ${minutes}m ${seconds}s`;
  }

  /**
   * Get backtest results
   */
  getResults() {
    return this.backtestResults;
  }
}

module.exports = BacktestEngine; 