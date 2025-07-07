/**
 * 💰 TRADING ENGINE - BullSwings Algo Trading Bot
 * 
 * Handles:
 * - Paper trading execution
 * - Position management
 * - Risk management
 * - Trade tracking and performance
 */

const CONFIG = require('./config.js');
const fs = require('fs');
const path = require('path');

class TradingEngine {
  constructor(dataManager = undefined) {
    this.config = CONFIG.TRADING;
    this.positions = new Map();
    this.trades = [];
    this.capital = this.config.INITIAL_CAPITAL;
    this.availableCapital = this.capital;
    this.dailyPnL = 0;
    this.totalPnL = 0;
    this.maxDrawdown = 0;
    this.peakCapital = this.capital;
    
    // Performance tracking
    this.winningTrades = 0;
    this.losingTrades = 0;
    this.totalTrades = 0;
    
    // Reference to dataManager for real-time checks
    this.dataManager = dataManager;
    
    // Load existing trades if available
    this.loadTrades();
  }

  /**
   * Load existing trades from file
   */
  loadTrades() {
    try {
      const tradesPath = path.join(__dirname, 'Results', CONFIG.LOGGING.TRADES_FILE);
      if (fs.existsSync(tradesPath)) {
        const tradesData = JSON.parse(fs.readFileSync(tradesPath, 'utf8'));
        this.trades = tradesData.trades || [];
        this.capital = tradesData.capital || this.config.INITIAL_CAPITAL;
        this.availableCapital = this.capital;
        
        // Recalculate performance metrics
        this.recalculatePerformance();
        
        console.log(`📊 Loaded ${this.trades.length} existing trades`);
      }
    } catch (error) {
      console.error('❌ Error loading trades:', error.message);
    }
  }

  /**
   * Save trades to file with detailed information
   */
  saveTrades() {
    try {
      const resultsDir = path.join(__dirname, 'Results');
      if (!fs.existsSync(resultsDir)) {
        fs.mkdirSync(resultsDir, { recursive: true });
      }
      
      const tradesPath = path.join(resultsDir, CONFIG.LOGGING.TRADES_FILE);
      const tradesData = {
        timestamp: new Date().toISOString(),
        capital: this.capital,
        availableCapital: this.availableCapital,
        totalPnL: this.totalPnL,
        totalTrades: this.totalTrades,
        winningTrades: this.winningTrades,
        losingTrades: this.losingTrades,
        winRate: this.totalTrades > 0 ? (this.winningTrades / this.totalTrades) * 100 : 0,
        trades: this.trades
      };
      
      fs.writeFileSync(tradesPath, JSON.stringify(tradesData, null, 2));
      
      // Also save a CSV version for easy analysis
      this.saveTradesCSV();
      
    } catch (error) {
      console.error('❌ Error saving trades:', error.message);
    }
  }

  /**
   * Save trades as CSV for easy analysis
   */
  saveTradesCSV() {
    try {
      const resultsDir = path.join(__dirname, 'Results');
      const csvPath = path.join(resultsDir, 'trades_detailed.csv');
      
      const csvHeader = [
        'Trade ID',
        'Symbol',
        'Entry Time',
        'Exit Time',
        'Entry Price',
        'Exit Price',
        'Quantity',
        'Entry Value',
        'Exit Value',
        'P&L',
        'P&L %',
        'Hold Time',
        'Exit Reason',
        'Signal Strength',
        'Ranking Score',
        'Status'
      ].join(',');
      
      const csvRows = [csvHeader];
      
      this.trades.forEach(trade => {
        const row = [
          trade.id || 'N/A',
          trade.symbol,
          trade.entryTime || trade.timestamp,
          trade.exitTime || 'OPEN',
          trade.entryPrice || trade.price,
          trade.exitPrice || 'N/A',
          trade.quantity,
          trade.positionValue || (trade.entryPrice * trade.quantity),
          trade.finalValue || 'N/A',
          trade.pnl || 'N/A',
          trade.pnlPercent || 'N/A',
          trade.holdTime || 'N/A',
          trade.exitReason || 'N/A',
          trade.signal?.signalStrength || 'N/A',
          trade.rankingScore || 'N/A',
          trade.status || 'OPEN'
        ].join(',');
        
        csvRows.push(row);
      });
      
      fs.writeFileSync(csvPath, csvRows.join('\n'));
      console.log(`📊 Detailed trades saved to: ${csvPath}`);
      
    } catch (error) {
      console.error('❌ Error saving CSV:', error.message);
    }
  }

  /**
   * Save individual trade summary
   */
  saveTradeSummary(trade) {
    try {
      const resultsDir = path.join(__dirname, 'Results');
      const summaryPath = path.join(resultsDir, 'trade_summary.json');
      
      let summary = {};
      if (fs.existsSync(summaryPath)) {
        summary = JSON.parse(fs.readFileSync(summaryPath, 'utf8'));
      }
      
      const tradeKey = `${trade.symbol}_${trade.id || Date.now()}`;
      summary[tradeKey] = {
        timestamp: new Date().toISOString(),
        symbol: trade.symbol,
        entryPrice: trade.entryPrice,
        exitPrice: trade.exitPrice,
        pnl: trade.pnl,
        pnlPercent: trade.pnlPercent,
        holdTime: trade.holdTime,
        exitReason: trade.exitReason,
        signalStrength: trade.signal?.signalStrength,
        rankingScore: trade.rankingScore
      };
      
      fs.writeFileSync(summaryPath, JSON.stringify(summary, null, 2));
      
    } catch (error) {
      console.error('❌ Error saving trade summary:', error.message);
    }
  }

  /**
   * Check if we can open a new position
   */
  canOpenPosition(signal) {
    // Check maximum positions limit
    if (this.positions.size >= this.config.MAX_POSITIONS) {
      return { canOpen: false, reason: 'Maximum positions reached' };
    }
    
    // Check if we already have a position in this symbol
    if (this.positions.has(signal.symbol)) {
      return { canOpen: false, reason: 'Position already exists' };
    }
    
    // Check if we have sufficient capital
    const positionSize = this.calculatePositionSize(signal.currentPrice);
    if (positionSize > this.availableCapital) {
      return { canOpen: false, reason: 'Insufficient capital' };
    }
    
    // Check daily loss limit
    if (this.dailyPnL < -(this.capital * this.config.MAX_DAILY_LOSS / 100)) {
      return { canOpen: false, reason: 'Daily loss limit reached' };
    }
    
    // Check total loss limit
    if (this.totalPnL < -(this.capital * this.config.MAX_TOTAL_LOSS / 100)) {
      return { canOpen: false, reason: 'Total loss limit reached' };
    }
    
    // Check if WebSocket is connected for real-time data
    if (!this.dataManager.isConnected) {
      return { canOpen: false, reason: 'WebSocket not connected - no real-time data' };
    }
    
    // Check if we have recent real-time data for this symbol
    if (!this.dataManager.hasRecentRealTimeData(signal.symbol, 30)) {
      return { canOpen: false, reason: 'No recent real-time data available' };
    }
    
    // Check if the price source is from WebSocket
    if (signal.signal.priceSource !== 'websocket_ltp') {
      return { canOpen: false, reason: 'Not using real-time price data' };
    }
    
    return { canOpen: true, reason: 'OK' };
  }

  /**
   * Calculate position size based on current price
   */
  calculatePositionSize(currentPrice) {
    const positionValue = this.capital * (this.config.POSITION_SIZE_PERCENT / 100);
    return Math.floor(positionValue / currentPrice);
  }

  /**
   * Open a new position
   */
  openPosition(signal, customTimestamp = null) {
    const canOpen = this.canOpenPosition(signal);
    
    if (!canOpen.canOpen) {
      console.log(`❌ Cannot open position for ${signal.symbol}: ${canOpen.reason}`);
      return null;
    }
    
    const quantity = this.calculatePositionSize(signal.currentPrice);
    const entryPrice = signal.currentPrice;
    const positionValue = quantity * entryPrice;
    
    // Use custom timestamp for backtesting, otherwise use current time
    const timestamp = customTimestamp || new Date();
    
    // Create position object
    const position = {
      symbol: signal.symbol,
      instrumentKey: signal.instrumentKey,
      quantity: quantity,
      entryPrice: entryPrice,
      currentPrice: entryPrice,
      entryTime: timestamp,
      lastUpdate: timestamp,
      status: 'OPEN',
      pnl: 0,
      pnlPercent: 0,
      
      // Signal information
      signalStrength: signal.signal.signalStrength,
      rankingScore: signal.rankingScore,
      entryCondition: signal.signal.entryCondition,
      
      // Risk management
      stopLoss: entryPrice * (1 - this.config.STOP_LOSS_PERCENT / 100),
      trailingStop: entryPrice * (1 - this.config.TRAIL_MULT * 0.01),
      
      // Metadata
      metadata: signal.metadata
    };
    
    // Deduct capital
    this.availableCapital -= positionValue;
    
    // Add to positions
    this.positions.set(signal.symbol, position);
    
    // Create detailed trade record
    const trade = {
      id: this.generateTradeId(),
      symbol: signal.symbol,
      type: 'BUY',
      quantity: quantity,
      entryPrice: entryPrice,
      positionValue: positionValue,
      timestamp: timestamp.toISOString(),
      entryTime: timestamp.toISOString(),
      signal: signal.signal,
      rankingScore: signal.rankingScore,
      status: 'OPEN',
      priceSource: signal.signal.priceSource || 'unknown',
      metadata: {
        strategy: 'Supertrend + RSI + Volume',
        entryCondition: signal.signal.entryCondition,
        stopLoss: position.stopLoss,
        trailingStop: position.trailingStop
      }
    };
    
    this.trades.push(trade);
    this.totalTrades++;
    
    // Save trades
    this.saveTrades();
    
    // Enhanced console logging
    console.log('\n' + '='.repeat(80));
    console.log('🚀 TRADE OPENED');
    console.log('='.repeat(80));
    console.log(`📈 Symbol: ${signal.symbol}`);
    console.log(`🆔 Trade ID: ${trade.id}`);
    console.log(`⏰ Entry Time: ${timestamp.toLocaleString()}`);
    console.log(`💰 Entry Price: ₹${entryPrice.toFixed(2)} [${trade.priceSource}]`);
    console.log(`📊 Quantity: ${quantity.toLocaleString()} shares`);
    console.log(`💵 Position Value: ₹${positionValue.toLocaleString()}`);
    console.log(`📈 Signal Strength: ${signal.signal.signalStrength.toFixed(1)}/100`);
    console.log(`🏆 Ranking Score: ${signal.rankingScore.toFixed(1)}/100`);
    console.log(`🎯 Entry Condition: ${signal.signal.entryCondition}`);
    console.log(`🛑 Stop Loss: ₹${position.stopLoss.toFixed(2)}`);
    console.log(`📉 Trailing Stop: ₹${position.trailingStop.toFixed(2)}`);
    
    if (customTimestamp) {
      console.log(`📅 Historical Time: ${customTimestamp.toLocaleString()}`);
    }
    
    console.log('='.repeat(80));
    
    return position;
  }

  /**
   * Update position with current price
   */
  updatePosition(symbol, currentPrice) {
    const position = this.positions.get(symbol);
    if (!position || position.status !== 'OPEN') {
      return null;
    }
    
    position.currentPrice = currentPrice;
    position.lastUpdate = new Date();
    
    // Calculate P&L
    const pnl = (currentPrice - position.entryPrice) * position.quantity;
    const pnlPercent = ((currentPrice - position.entryPrice) / position.entryPrice) * 100;
    
    position.pnl = pnl;
    position.pnlPercent = pnlPercent;
    
    // Update trailing stop
    if (currentPrice > position.entryPrice) {
      const newTrailingStop = currentPrice * (1 - this.config.TRAIL_MULT * 0.01);
      if (newTrailingStop > position.trailingStop) {
        position.trailingStop = newTrailingStop;
      }
    }
    
    return position;
  }

  /**
   * Check if position should be closed
   */
  shouldClosePosition(position, currentSignal = null) {
    if (!position || position.status !== 'OPEN') {
      return { shouldClose: false, reason: null };
    }
    const currentPrice = position.currentPrice;
    // Check stop loss
    if (currentPrice <= position.stopLoss) {
      return { shouldClose: true, reason: 'Stop Loss' };
    }
    // Check trailing stop
    if (currentPrice <= position.trailingStop) {
      return { shouldClose: true, reason: 'Trailing Stop' };
    }
    // Combined exit: signal decay OR hold time exceeded
    const holdTime = Date.now() - position.entryTime.getTime();
    const minHoldTime = this.config.HOLD_TIME_MINUTES * 60 * 1000;
    let signalDecay = false;
    let holdTimeExceeded = false;
    // Check signal decay (if new signal is provided)
    if (currentSignal && this.config.EXIT_ON_SIGNAL_DILUTION) {
      const epsilon = 0.01;
      const dilutionThreshold = position.signalStrength * 0.7;
      if (currentSignal.signal.signalStrength < dilutionThreshold - epsilon) {
        signalDecay = true;
      }
    }
    // Check hold time
    if (holdTime >= minHoldTime) {
      holdTimeExceeded = true;
    }
    if (signalDecay || holdTimeExceeded) {
      let reason = [];
      if (signalDecay) reason.push('Signal Decay');
      if (holdTimeExceeded) reason.push('Hold Time Exceeded');
      return { shouldClose: true, reason: reason.join(' & ') };
    }
    // Check for profit taking (optional)
    if (position.pnlPercent >= 5) { // 5% profit
      return { shouldClose: true, reason: 'Profit Taking' };
    }
    return { shouldClose: false, reason: null };
  }

  /**
   * Close a position
   */
  closePosition(symbol, reason = 'Manual', customTimestamp = null) {
    const position = this.positions.get(symbol);
    if (!position || position.status !== 'OPEN') {
      console.log(`❌ No open position found for ${symbol}`);
      return null;
    }
    
    const exitPrice = position.currentPrice;
    const exitValue = position.quantity * exitPrice;
    const pnl = position.pnl;
    const pnlPercent = position.pnlPercent;
    
    // Use custom timestamp for backtesting, otherwise use current time
    const timestamp = customTimestamp || new Date();
    
    // Update position status
    position.status = 'CLOSED';
    position.exitPrice = exitPrice;
    position.exitTime = timestamp;
    position.exitReason = reason;
    
    // Return capital
    this.availableCapital += exitValue;
    
    // Update performance metrics
    this.updatePerformance(pnl, pnlPercent);
    
    // Find and update the original trade record
    const originalTrade = this.trades.find(t => t.symbol === symbol && t.status === 'OPEN');
    if (originalTrade) {
      originalTrade.status = 'CLOSED';
      originalTrade.exitPrice = exitPrice;
      originalTrade.exitTime = timestamp.toISOString();
      originalTrade.exitReason = reason;
      originalTrade.pnl = pnl;
      originalTrade.pnlPercent = pnlPercent;
      originalTrade.holdTime = this.formatDuration(position.entryTime, position.exitTime);
      originalTrade.finalValue = exitValue;
    }
    
    // Remove from active positions
    this.positions.delete(symbol);
    
    // Save trades
    this.saveTrades();
    
    // Enhanced console logging
    const emoji = pnl >= 0 ? '💰' : '📉';
    const profitEmoji = pnl >= 0 ? '✅' : '❌';
    
    console.log('\n' + '='.repeat(80));
    console.log(`${emoji} TRADE CLOSED ${profitEmoji}`);
    console.log('='.repeat(80));
    console.log(`📈 Symbol: ${symbol}`);
    console.log(`🆔 Trade ID: ${originalTrade ? originalTrade.id : 'N/A'}`);
    console.log(`⏰ Entry Time: ${position.entryTime.toLocaleString()}`);
    console.log(`⏰ Exit Time: ${timestamp.toLocaleString()}`);
    console.log(`💰 Entry Price: ₹${position.entryPrice.toFixed(2)}`);
    console.log(`💰 Exit Price: ₹${exitPrice.toFixed(2)}`);
    console.log(`📊 Quantity: ${position.quantity.toLocaleString()} shares`);
    console.log(`💵 Entry Value: ₹${(position.entryPrice * position.quantity).toLocaleString()}`);
    console.log(`💵 Exit Value: ₹${exitValue.toLocaleString()}`);
    console.log(`📈 P&L: ₹${pnl.toFixed(2)} (${pnlPercent.toFixed(2)}%)`);
    console.log(`⏱️ Hold Time: ${this.formatDuration(position.entryTime, position.exitTime)}`);
    console.log(`🎯 Exit Reason: ${reason}`);
    console.log(`📈 Signal Strength: ${position.signalStrength.toFixed(1)}/100`);
    console.log(`🏆 Ranking Score: ${position.rankingScore.toFixed(1)}/100`);
    
    if (customTimestamp) {
      console.log(`📅 Historical Time: ${customTimestamp.toLocaleString()}`);
    }
    
    console.log('='.repeat(80));
    
    // Create trade summary for results
    this.saveTradeSummary(originalTrade || { symbol, entryPrice: position.entryPrice, exitPrice, pnl, pnlPercent });
    
    return trade;
  }

  /**
   * Update performance metrics
   */
  updatePerformance(pnl, pnlPercent) {
    this.totalPnL += pnl;
    this.dailyPnL += pnl;
    
    if (pnl > 0) {
      this.winningTrades++;
    } else if (pnl < 0) {
      this.losingTrades++;
    }
    
    // Update peak capital and drawdown
    const currentCapital = this.capital + this.totalPnL;
    if (currentCapital > this.peakCapital) {
      this.peakCapital = currentCapital;
    }
    
    const drawdown = (this.peakCapital - currentCapital) / this.peakCapital * 100;
    if (drawdown > this.maxDrawdown) {
      this.maxDrawdown = drawdown;
    }
  }

  /**
   * Recalculate performance from trade history
   */
  recalculatePerformance() {
    this.totalPnL = 0;
    this.winningTrades = 0;
    this.losingTrades = 0;
    this.totalTrades = 0;
    this.peakCapital = this.capital;
    this.maxDrawdown = 0;
    
    this.trades.forEach(trade => {
      if (trade.pnl !== undefined) {
        this.totalPnL += trade.pnl;
        this.totalTrades++;
        
        if (trade.pnl > 0) {
          this.winningTrades++;
        } else if (trade.pnl < 0) {
          this.losingTrades++;
        }
        
        const currentCapital = this.capital + this.totalPnL;
        if (currentCapital > this.peakCapital) {
          this.peakCapital = currentCapital;
        }
      }
    });
    
    // Calculate max drawdown
    let runningCapital = this.capital;
    let peak = this.capital;
    
    this.trades.forEach(trade => {
      if (trade.pnl !== undefined) {
        runningCapital += trade.pnl;
        if (runningCapital > peak) {
          peak = runningCapital;
        }
        const drawdown = (peak - runningCapital) / peak * 100;
        if (drawdown > this.maxDrawdown) {
          this.maxDrawdown = drawdown;
        }
      }
    });
  }

  /**
   * Get current positions
   */
  getPositions() {
    return Array.from(this.positions.values());
  }

  /**
   * Get performance summary
   */
  getPerformanceSummary() {
    const winRate = this.totalTrades > 0 ? (this.winningTrades / this.totalTrades) * 100 : 0;
    const currentCapital = this.capital + this.totalPnL;
    const totalReturn = ((currentCapital - this.capital) / this.capital) * 100;
    
    return {
      capital: this.capital,
      currentCapital: currentCapital,
      availableCapital: this.availableCapital,
      totalPnL: this.totalPnL,
      dailyPnL: this.dailyPnL,
      totalReturn: totalReturn,
      maxDrawdown: this.maxDrawdown,
      totalTrades: this.totalTrades,
      winningTrades: this.winningTrades,
      losingTrades: this.losingTrades,
      winRate: winRate,
      openPositions: this.positions.size,
      maxPositions: this.config.MAX_POSITIONS
    };
  }

  /**
   * Generate unique trade ID
   */
  generateTradeId() {
    return `TRADE_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Format duration between two dates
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
   * Display performance summary
   */
  displayPerformance() {
    const perf = this.getPerformanceSummary();
    
    console.log('\n' + '='.repeat(80));
    console.log('💰 BULLSWINGS PERFORMANCE SUMMARY');
    console.log('='.repeat(80));
    console.log(`💰 Initial Capital: ₹${perf.capital.toLocaleString()}`);
    console.log(`💵 Current Capital: ₹${perf.currentCapital.toLocaleString()}`);
    console.log(`📈 Total P&L: ₹${perf.totalPnL.toFixed(2)} (${perf.totalReturn.toFixed(2)}%)`);
    console.log(`📊 Daily P&L: ₹${perf.dailyPnL.toFixed(2)}`);
    console.log(`📉 Max Drawdown: ${perf.maxDrawdown.toFixed(2)}%`);
    console.log(`🎯 Total Trades: ${perf.totalTrades}`);
    console.log(`✅ Winning Trades: ${perf.winningTrades}`);
    console.log(`❌ Losing Trades: ${perf.losingTrades}`);
    console.log(`📊 Win Rate: ${perf.winRate.toFixed(1)}%`);
    console.log(`🔓 Open Positions: ${perf.openPositions}/${perf.maxPositions}`);
    console.log(`💳 Available Capital: ₹${perf.availableCapital.toLocaleString()}`);
    console.log('='.repeat(80));
    
    // Generate and save detailed report
    this.generateTradeReport();
  }

  /**
   * Generate comprehensive trade report
   */
  generateTradeReport() {
    try {
      const resultsDir = path.join(__dirname, 'Results');
      const now = new Date();
      const dateStr = now.toISOString().split('T')[0];
      const timeStr = now.toTimeString().split(' ')[0].replace(/:/g, '-');
      const reportPath = path.join(resultsDir, `trade_report_${dateStr}_${timeStr}.json`);
      
      const closedTrades = this.trades.filter(t => t.status === 'CLOSED');
      const openTrades = this.trades.filter(t => t.status === 'OPEN');
      
      const report = {
        generatedAt: new Date().toISOString(),
        summary: {
          totalTrades: this.totalTrades,
          closedTrades: closedTrades.length,
          openTrades: openTrades.length,
          winningTrades: this.winningTrades,
          losingTrades: this.losingTrades,
          winRate: this.totalTrades > 0 ? (this.winningTrades / this.totalTrades) * 100 : 0,
          totalPnL: this.totalPnL,
          totalPnLPercent: this.totalPnL / this.capital * 100,
          maxDrawdown: this.maxDrawdown,
          initialCapital: this.capital,
          currentCapital: this.capital + this.totalPnL
        },
        performance: {
          avgWin: closedTrades.filter(t => t.pnl > 0).reduce((sum, t) => sum + t.pnl, 0) / this.winningTrades || 0,
          avgLoss: closedTrades.filter(t => t.pnl < 0).reduce((sum, t) => sum + t.pnl, 0) / this.losingTrades || 0,
          bestTrade: closedTrades.reduce((best, t) => t.pnl > best.pnl ? t : best, { pnl: -Infinity }),
          worstTrade: closedTrades.reduce((worst, t) => t.pnl < worst.pnl ? t : worst, { pnl: Infinity }),
          avgHoldTime: closedTrades.reduce((sum, t) => sum + (t.holdTime || 0), 0) / closedTrades.length || 0
        },
        trades: {
          closed: closedTrades,
          open: openTrades
        },
        analysis: {
          bySymbol: this.analyzeTradesBySymbol(),
          byExitReason: this.analyzeTradesByExitReason(),
          byTimeOfDay: this.analyzeTradesByTimeOfDay()
        }
      };
      
      fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
      console.log(`📋 Detailed trade report saved to: ${reportPath}`);
      
    } catch (error) {
      console.error('❌ Error generating trade report:', error.message);
    }
  }

  /**
   * Analyze trades by symbol
   */
  analyzeTradesBySymbol() {
    const analysis = {};
    
    this.trades.forEach(trade => {
      if (!analysis[trade.symbol]) {
        analysis[trade.symbol] = {
          totalTrades: 0,
          winningTrades: 0,
          losingTrades: 0,
          totalPnL: 0,
          avgPnL: 0
        };
      }
      
      analysis[trade.symbol].totalTrades++;
      if (trade.pnl > 0) {
        analysis[trade.symbol].winningTrades++;
      } else if (trade.pnl < 0) {
        analysis[trade.symbol].losingTrades++;
      }
      analysis[trade.symbol].totalPnL += trade.pnl || 0;
    });
    
    // Calculate averages
    Object.keys(analysis).forEach(symbol => {
      analysis[symbol].avgPnL = analysis[symbol].totalPnL / analysis[symbol].totalTrades;
      analysis[symbol].winRate = (analysis[symbol].winningTrades / analysis[symbol].totalTrades) * 100;
    });
    
    return analysis;
  }

  /**
   * Analyze trades by exit reason
   */
  analyzeTradesByExitReason() {
    const analysis = {};
    
    this.trades.forEach(trade => {
      if (trade.exitReason) {
        if (!analysis[trade.exitReason]) {
          analysis[trade.exitReason] = {
            count: 0,
            totalPnL: 0,
            avgPnL: 0
          };
        }
        
        analysis[trade.exitReason].count++;
        analysis[trade.exitReason].totalPnL += trade.pnl || 0;
      }
    });
    
    // Calculate averages
    Object.keys(analysis).forEach(reason => {
      analysis[reason].avgPnL = analysis[reason].totalPnL / analysis[reason].count;
    });
    
    return analysis;
  }

  /**
   * Analyze trades by time of day
   */
  analyzeTradesByTimeOfDay() {
    const analysis = {
      morning: { count: 0, totalPnL: 0, avgPnL: 0 },
      afternoon: { count: 0, totalPnL: 0, avgPnL: 0 },
      evening: { count: 0, totalPnL: 0, avgPnL: 0 }
    };
    
    this.trades.forEach(trade => {
      if (trade.entryTime) {
        const hour = new Date(trade.entryTime).getHours();
        let timeSlot;
        
        if (hour >= 9 && hour < 12) timeSlot = 'morning';
        else if (hour >= 12 && hour < 15) timeSlot = 'afternoon';
        else if (hour >= 15 && hour < 17) timeSlot = 'evening';
        else return; // Skip non-trading hours
        
        analysis[timeSlot].count++;
        analysis[timeSlot].totalPnL += trade.pnl || 0;
      }
    });
    
    // Calculate averages
    Object.keys(analysis).forEach(timeSlot => {
      if (analysis[timeSlot].count > 0) {
        analysis[timeSlot].avgPnL = analysis[timeSlot].totalPnL / analysis[timeSlot].count;
      }
    });
    
    return analysis;
  }

  /**
   * Reset daily P&L (call at start of new day)
   */
  resetDailyPnL() {
    this.dailyPnL = 0;
    console.log('🔄 Daily P&L reset');
  }
}

module.exports = TradingEngine; 