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
const { DateTime } = require('luxon'); // Add at the top for timezone handling

// === UPSTOX BROKERAGE & DEDUCTIONS ===
const UPSTOX_BROKERAGE_RATE = 0.0005; // 0.05% brokerage per trade (₹20 or 0.05%, whichever is lower)
const UPSTOX_MIN_BROKERAGE = 20; // Minimum brokerage ₹20 per trade
const UPSTOX_MAX_BROKERAGE = 20;
const STT_RATE = 0.0005; // 0.05% STT (Securities Transaction Tax)
const EXCHANGE_TRANSACTION_CHARGE = 0.000053; // 0.0053% exchange transaction charge
const SEBI_CHARGE = 0.000001; // ₹10 per crore SEBI charge
const GST_RATE = 0.18; // 18% GST on brokerage
const STAMP_DUTY = 0.00015; // 0.015% stamp duty (varies by state)
const DP_CHARGE = 15.93; // DP charges per trade

function calculateUpstoxCosts(buyAmount, sellAmount) {
  const buyBrokerage = Math.min(UPSTOX_MAX_BROKERAGE, Math.max(UPSTOX_MIN_BROKERAGE, buyAmount * UPSTOX_BROKERAGE_RATE));
  const sellBrokerage = Math.min(UPSTOX_MAX_BROKERAGE, Math.max(UPSTOX_MIN_BROKERAGE, sellAmount * UPSTOX_BROKERAGE_RATE));
  const totalBrokerage = buyBrokerage + sellBrokerage;
  const stt = sellAmount * STT_RATE;
  const buyExchangeCharge = buyAmount * EXCHANGE_TRANSACTION_CHARGE;
  const sellExchangeCharge = sellAmount * EXCHANGE_TRANSACTION_CHARGE;
  const totalExchangeCharge = buyExchangeCharge + sellExchangeCharge;
  const sebiCharge = ((buyAmount + sellAmount) / 10000000) * 10;
  const gstOnBrokerage = totalBrokerage * GST_RATE;
  const stampDuty = buyAmount * STAMP_DUTY;
  const dpCharges = DP_CHARGE * 2; // Both buy and sell
  const totalDeductions = totalBrokerage + stt + totalExchangeCharge + sebiCharge + gstOnBrokerage + stampDuty + dpCharges;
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
    totalDeductions
  };
}

function displayUpstoxCostBreakdown(buyAmount, sellAmount, symbol = "Trade") {
  const costs = calculateUpstoxCosts(buyAmount, sellAmount);
  console.log(`\n💰 Upstox Cost Breakdown for ${symbol}:`);
  console.log(`   Buy Amount: ₹${buyAmount.toFixed(2)} | Sell Amount: ₹${sellAmount.toFixed(2)}`);
  console.log(`   Brokerage: ₹${costs.totalBrokerage.toFixed(2)} (Buy: ₹${costs.buyBrokerage.toFixed(2)}, Sell: ₹${costs.sellBrokerage.toFixed(2)})`);
  console.log(`   STT: ₹${costs.stt.toFixed(2)}`);
  console.log(`   Exchange Charges: ₹${costs.totalExchangeCharge.toFixed(2)}`);
  console.log(`   SEBI Charge: ₹${costs.sebiCharge.toFixed(2)}`);
  console.log(`   GST on Brokerage: ₹${costs.gstOnBrokerage.toFixed(2)}`);
  console.log(`   Stamp Duty: ₹${costs.stampDuty.toFixed(2)}`);
  console.log(`   DP Charges: ₹${costs.dpCharges.toFixed(2)}`);
  console.log(`   Total Costs: ₹${costs.totalDeductions.toFixed(2)}`);
  return costs;
}

let BOT_RESTART_TIME = new Date();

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
    // Store recent signalStrengths for smoothing (in-memory only)
    this.signalStrengthHistory = {};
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
      const { DateTime } = require('luxon');
      // Helper to convert to IST ISO string
      function toISTISOString(date) {
        if (!date) return '';
        const dt = typeof date === 'string' ? new Date(date) : date;
        return DateTime.fromJSDate(dt).setZone('Asia/Kolkata').toISO();
      }
      // Deep copy and convert all trade timestamps to IST
      const tradesIST = this.trades.map(trade => {
        const t = { ...trade };
        if (t.timestamp) t.timestamp = toISTISOString(t.timestamp);
        if (t.entryTime) t.entryTime = toISTISOString(t.entryTime);
        if (t.exitTime) t.exitTime = toISTISOString(t.exitTime);
        return t;
      });
      const tradesPath = path.join(resultsDir, CONFIG.LOGGING.TRADES_FILE);
      const tradesData = {
        timestamp: toISTISOString(new Date()),
        capital: this.capital,
        availableCapital: this.availableCapital,
        totalPnL: this.totalPnL,
        totalTrades: this.totalTrades,
        winningTrades: this.winningTrades,
        losingTrades: this.losingTrades,
        winRate: this.totalTrades > 0 ? (this.winningTrades / this.totalTrades) * 100 : 0,
        trades: tradesIST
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
    console.log(`🟢 ORDER BOUGHT: ${signal.symbol} | Qty: ${quantity} | Price: ₹${entryPrice.toFixed(2)} | Time: ${timestamp.toLocaleString()}`);
    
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
    // Enforce minimum hold time for all exits
    const minHoldTimeMs = (this.config.MIN_HOLD_TIME_MINUTES || 0) * 60 * 1000;
    const holdTime = Date.now() - position.entryTime.getTime();
    if (holdTime < minHoldTimeMs) {
      return { shouldClose: false, reason: `Min Hold Time (${this.config.MIN_HOLD_TIME_MINUTES} min) Not Reached` };
    }
    // Check stop loss
    if (currentPrice <= position.stopLoss) {
      return { shouldClose: true, reason: 'Stop Loss' };
    }
    // Check trailing stop
    if (currentPrice <= position.trailingStop) {
      return { shouldClose: true, reason: 'Trailing Stop' };
    }
    // Combined exit: signal decay OR hold time exceeded
    const minHoldTime = this.config.HOLD_TIME_MINUTES * 60 * 1000;
    let signalDecay = false;
    let holdTimeExceeded = false;
    // --- Smoothing signal strength for decay check ---
    if (currentSignal && this.config.EXIT_ON_SIGNAL_DILUTION) {
      const symbol = position.symbol;
      if (!this.signalStrengthHistory[symbol]) {
        this.signalStrengthHistory[symbol] = [];
      }
      // Add current signal strength to history (keep last 3)
      this.signalStrengthHistory[symbol].push(currentSignal.signal.signalStrength);
      if (this.signalStrengthHistory[symbol].length > 3) {
        this.signalStrengthHistory[symbol].shift();
      }
      // Calculate SMA of last 3 signalStrengths
      const history = this.signalStrengthHistory[symbol];
      const smoothedSignalStrength = history.reduce((a, b) => a + b, 0) / history.length;
      const epsilon = 0.01;
      const dilutionThreshold = position.signalStrength * 0.7;
      if (smoothedSignalStrength < dilutionThreshold - epsilon) {
        signalDecay = true;
      }
    }
    // --- End smoothing ---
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
    const buyAmount = position.entryPrice * position.quantity;
    const sellAmount = exitPrice * position.quantity;
    // Calculate Upstox costs
    const upstoxCosts = calculateUpstoxCosts(buyAmount, sellAmount);
    const netPnl = pnl - upstoxCosts.totalDeductions;
    // Use custom timestamp for backtesting, otherwise use current time
    const timestamp = customTimestamp || new Date();
    // Update position status
    position.status = 'CLOSED';
    position.exitPrice = exitPrice;
    position.exitTime = timestamp;
    position.exitReason = reason;
    position.grossPnl = pnl;
    position.netPnl = netPnl;
    position.upstoxCharges = upstoxCosts;
    // Return capital
    this.availableCapital += exitValue;
    // Update performance metrics (use netPnl for stats)
    this.updatePerformance(netPnl, pnlPercent);
    // Find and update the original trade record
    const originalTrade = this.trades.find(t => t.symbol === symbol && t.status === 'OPEN');
    if (originalTrade) {
      originalTrade.status = 'CLOSED';
      originalTrade.exitPrice = exitPrice;
      originalTrade.exitTime = timestamp.toISOString();
      originalTrade.exitReason = reason;
      originalTrade.pnl = pnl;
      originalTrade.netPnl = netPnl;
      originalTrade.upstoxCharges = upstoxCosts;
      originalTrade.pnlPercent = pnlPercent;
      originalTrade.holdTime = this.formatDuration(position.entryTime, position.exitTime);
      originalTrade.finalValue = exitValue;
    }
    // Remove from active positions
    this.positions.delete(symbol);
    // Save trades
    this.saveTrades();
    // Enhanced console logging
    const emoji = netPnl >= 0 ? '💰' : '📉';
    const profitEmoji = netPnl >= 0 ? '✅' : '❌';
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
    console.log(`📈 Gross P&L: ₹${pnl.toFixed(2)} (${pnlPercent.toFixed(2)}%)`);
    console.log(`💸 Upstox Charges: ₹${upstoxCosts.totalDeductions.toFixed(2)}`);
    console.log(`📈 Net P&L: ₹${netPnl.toFixed(2)} (${pnlPercent.toFixed(2)}%)`);
    console.log(`⏱️ Hold Time: ${this.formatDuration(position.entryTime, position.exitTime)}`);
    console.log(`🎯 Exit Reason: ${reason}`);
    console.log(`📈 Signal Strength: ${position.signalStrength.toFixed(1)}/100`);
    console.log(`🏆 Ranking Score: ${position.rankingScore.toFixed(1)}/100`);
    displayUpstoxCostBreakdown(buyAmount, sellAmount, symbol);
    if (customTimestamp) {
      console.log(`📅 Historical Time: ${customTimestamp.toLocaleString()}`);
    }
    console.log('='.repeat(80));
    console.log(`🔴 ORDER SOLD: ${symbol} | Qty: ${position.quantity} | Price: ₹${exitPrice.toFixed(2)} | Time: ${timestamp.toLocaleString()} | Reason: ${reason}`);
    // Create trade summary for results
    this.saveTradeSummary(originalTrade || { symbol, entryPrice: position.entryPrice, exitPrice, pnl, netPnl, upstoxCharges: upstoxCosts, pnlPercent });
    return { ...position, netPnl, upstoxCharges: upstoxCosts };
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
      const nowIST = DateTime.now().setZone('Asia/Kolkata');
      const reportPath = path.join(resultsDir, `trade_report_${nowIST.toFormat('yyyy-LL-dd_HH-mm-ss')}_IST.json`);
      // Only include trades opened after BOT_RESTART_TIME
      const newTrades = this.trades.filter(trade => new Date(trade.entryTime || trade.timestamp) >= BOT_RESTART_TIME);
      const closedTrades = newTrades.filter(t => t.status === 'CLOSED');
      const openTrades = newTrades.filter(t => t.status === 'OPEN');
      // Remove upstoxCharges but add totalDeductions and grossPnL to each trade in the report
      function stripChargesAndAddTotalDeductions(trade) {
        const { upstoxCharges, signal, metadata, ...rest } = trade;
        let totalDeductions = upstoxCharges && typeof upstoxCharges.totalDeductions !== 'undefined' ? upstoxCharges.totalDeductions : undefined;
        let grossPnL = undefined;
        if (typeof totalDeductions !== 'undefined' && typeof rest.pnl === 'number') {
          grossPnL = rest.pnl + totalDeductions;
        }
        if (typeof totalDeductions !== 'undefined' && typeof grossPnL !== 'undefined') {
          return { ...rest, totalDeductions, grossPnL };
        } else if (typeof totalDeductions !== 'undefined') {
          return { ...rest, totalDeductions };
        } else {
          return rest;
        }
      }
      const report = {
        timestamp: nowIST.toISO(), // ISO string in IST with offset
        summary: {
          totalTrades: newTrades.length,
          closedTrades: closedTrades.length,
          openTrades: openTrades.length,
          totalPnL: closedTrades.reduce((sum, t) => sum + (t.pnl || 0), 0),
          avgHoldTime: closedTrades.reduce((sum, t) => sum + (t.holdTime || 0), 0) / (closedTrades.length || 1)
        },
        trades: {
          closed: closedTrades.map(stripChargesAndAddTotalDeductions),
          open: openTrades.map(stripChargesAndAddTotalDeductions)
        }
      };
      fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
      console.log(`📋 New trade report (since restart) saved to: ${reportPath}`);

      // --- CSV Export ---
      // Helper to flatten trade for CSV (excluding signal, metadata, upstox charges)
      function tradeToCsvRow(trade) {
        // List only the fields to include (excluding signal, metadata, upstox charges)
        // We'll include: id, symbol, type, quantity, entryPrice, exitPrice, positionValue, finalValue, timestamp, entryTime, exitTime, rankingScore, status, pnl, pnlPercent, holdTime, exitReason
        return [
          trade.id || '',
          trade.symbol || '',
          trade.type || '',
          trade.quantity || '',
          trade.entryPrice || '',
          trade.exitPrice || '',
          trade.positionValue || '',
          trade.finalValue || '',
          trade.timestamp || '',
          trade.entryTime || '',
          trade.exitTime || '',
          trade.rankingScore || '',
          trade.status || '',
          trade.pnl || '',
          trade.pnlPercent || '',
          trade.holdTime || '',
          trade.exitReason || ''
        ];
      }
      const csvHeader = [
        'Trade ID',
        'Symbol',
        'Type',
        'Quantity',
        'Entry Price',
        'Exit Price',
        'Position Value',
        'Final Value',
        'Timestamp',
        'Entry Time',
        'Exit Time',
        'Ranking Score',
        'Status',
        'PnL',
        'PnL %',
        'Hold Time',
        'Exit Reason'
      ];
      // Combine closed and open trades for the CSV
      const allTrades = [...closedTrades, ...openTrades];
      const csvRows = [csvHeader.join(',')];
      allTrades.forEach(trade => {
        csvRows.push(tradeToCsvRow(trade).map(v => (typeof v === 'string' && v.includes(',') ? '"' + v + '"' : v)).join(','));
      });
      const csvContent = csvRows.join('\n');
      const csvPath = reportPath.replace(/\.json$/, '.csv');
      fs.writeFileSync(csvPath, csvContent);
      console.log(`📋 Trade report CSV saved to: ${csvPath}`);
      // --- End CSV Export ---

      // Update trade_summary.json with full historical analysis
      this.saveTradeSummaryAnalysis();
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

  setBotRestartTime(restartTime = null) {
    BOT_RESTART_TIME = restartTime || new Date();
  }

  saveTradeSummaryAnalysis() {
    try {
      const resultsDir = path.join(__dirname, 'Results');
      const summaryPath = path.join(resultsDir, 'trade_summary.json');
      const trades = this.trades;
      const nowIST = DateTime.now().setZone('Asia/Kolkata');
      // Analysis by symbol
      const bySymbol = {};
      trades.forEach(trade => {
        if (!bySymbol[trade.symbol]) {
          bySymbol[trade.symbol] = { totalTrades: 0, winningTrades: 0, losingTrades: 0, totalPnL: 0, avgPnL: 0, winRate: 0 };
        }
        bySymbol[trade.symbol].totalTrades++;
        if (trade.pnl > 0) bySymbol[trade.symbol].winningTrades++;
        if (trade.pnl < 0) bySymbol[trade.symbol].losingTrades++;
        bySymbol[trade.symbol].totalPnL += trade.pnl || 0;
      });
      Object.keys(bySymbol).forEach(sym => {
        const s = bySymbol[sym];
        s.avgPnL = s.totalTrades ? s.totalPnL / s.totalTrades : 0;
        s.winRate = s.totalTrades ? (s.winningTrades / s.totalTrades) * 100 : 0;
      });
      // Analysis by exit reason
      const byExitReason = {};
      trades.forEach(trade => {
        const reason = trade.exitReason || 'Unknown';
        if (!byExitReason[reason]) byExitReason[reason] = { count: 0, totalPnL: 0, avgPnL: 0 };
        byExitReason[reason].count++;
        byExitReason[reason].totalPnL += trade.pnl || 0;
      });
      Object.keys(byExitReason).forEach(r => {
        const e = byExitReason[r];
        e.avgPnL = e.count ? e.totalPnL / e.count : 0;
      });
      // Analysis by time of day
      const byTimeOfDay = { morning: { count: 0, totalPnL: 0, avgPnL: 0 }, afternoon: { count: 0, totalPnL: 0, avgPnL: 0 }, evening: { count: 0, totalPnL: 0, avgPnL: 0 } };
      trades.forEach(trade => {
        if (!trade.exitTime) return;
        const hour = new Date(trade.exitTime).getHours();
        let bucket = 'morning';
        if (hour >= 12 && hour < 16) bucket = 'afternoon';
        if (hour >= 16) bucket = 'evening';
        byTimeOfDay[bucket].count++;
        byTimeOfDay[bucket].totalPnL += trade.pnl || 0;
      });
      Object.keys(byTimeOfDay).forEach(b => {
        const t = byTimeOfDay[b];
        t.avgPnL = t.count ? t.totalPnL / t.count : 0;
      });
      // Save summary with timestamp
      const summary = { timestamp: nowIST.toFormat('yyyy-LL-dd HH:mm:ss ZZZZ'), bySymbol, byExitReason, byTimeOfDay };
      fs.writeFileSync(summaryPath, JSON.stringify(summary, null, 2));
      console.log('📊 Updated trade_summary.json with full analysis.');
    } catch (error) {
      console.error('❌ Error saving trade summary analysis:', error.message);
    }
  }
}

module.exports = TradingEngine; 