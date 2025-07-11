/**
 * 📊 VIEW TRADES - BullSwings Algo Trading Bot
 * 
 * Script to view and analyze trade results with detailed information
 * Shows open price, closed price, timestamps, and performance metrics
 */

const fs = require('fs');
const path = require('path');
const { DateTime } = require('luxon');
function toISTISOString(date) {
  if (!date) return '';
  const dt = typeof date === 'string' ? new Date(date) : date;
  return DateTime.fromJSDate(dt).setZone('Asia/Kolkata').toISO();
}

class TradeViewer {
  constructor() {
    this.resultsDir = path.join(__dirname, 'Results');
  }

  /**
   * Display all available trade files
   */
  showAvailableFiles() {
    console.log('📁 Available trade files:');
    console.log('='.repeat(60));
    
    if (!fs.existsSync(this.resultsDir)) {
      console.log('❌ Results directory not found');
      return [];
    }
    
    const files = fs.readdirSync(this.resultsDir);
    const tradeFiles = files.filter(f => f.includes('trade') || f.includes('trades'));
    
    if (tradeFiles.length === 0) {
      console.log('❌ No trade files found');
      return [];
    }
    
    tradeFiles.forEach((file, index) => {
      const filePath = path.join(this.resultsDir, file);
      const stats = fs.statSync(filePath);
      console.log(`${index + 1}. ${file} (${stats.size} bytes, ${toISTISOString(stats.mtime)})`);
    });
    
    return tradeFiles;
  }

  /**
   * Load and display trades from JSON file
   */
  loadTrades(filename) {
    const filePath = path.join(this.resultsDir, filename);
    
    if (!fs.existsSync(filePath)) {
      console.log(`❌ File not found: ${filename}`);
      return null;
    }
    
    try {
      const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      return data;
    } catch (error) {
      console.error(`❌ Error reading file: ${error.message}`);
      return null;
    }
  }

  /**
   * Display detailed trade information
   */
  displayTrades(tradesData) {
    if (!tradesData || !tradesData.trades) {
      console.log('❌ No trade data found');
      return;
    }
    
    const trades = tradesData.trades;
    const closedTrades = trades.filter(t => t.status === 'CLOSED');
    const openTrades = trades.filter(t => t.status === 'OPEN');
    
    console.log('\n' + '='.repeat(100));
    console.log('📊 BULLSWINGS TRADE DETAILS');
    console.log('='.repeat(100));
    
    // Summary
    console.log(`📈 Total Trades: ${trades.length}`);
    console.log(`✅ Closed Trades: ${closedTrades.length}`);
    console.log(`🔓 Open Trades: ${openTrades.length}`);
    console.log(`💰 Total P&L: ₹${tradesData.totalPnL?.toFixed(2) || 'N/A'}`);
    console.log(`📊 Win Rate: ${tradesData.winRate?.toFixed(2) || 'N/A'}%`);
    
    // Closed trades
    if (closedTrades.length > 0) {
      console.log('\n' + '='.repeat(100));
      console.log('✅ CLOSED TRADES');
      console.log('='.repeat(100));
      
      closedTrades.forEach((trade, index) => {
        const emoji = trade.pnl >= 0 ? '💰' : '📉';
        console.log(`\n${index + 1}. ${emoji} ${trade.symbol} (${trade.id})`);
        console.log('   ┌─ Entry Details:');
        console.log(`   │  ⏰ Time: ${toISTISOString(trade.entryTime || trade.timestamp)}`);
        console.log(`   │  💰 Price: ₹${trade.entryPrice?.toFixed(2) || trade.price?.toFixed(2)}`);
        console.log(`   │  📊 Quantity: ${trade.quantity?.toLocaleString()}`);
        console.log(`   │  💵 Value: ₹${trade.positionValue?.toLocaleString() || (trade.entryPrice * trade.quantity)?.toLocaleString()}`);
        console.log(`   │  📈 Signal: ${trade.signal?.signalStrength?.toFixed(1) || 'N/A'}/100`);
        console.log(`   │  🏆 Ranking: ${trade.rankingScore?.toFixed(1) || 'N/A'}/100`);
        
        console.log('   └─ Exit Details:');
        console.log(`      ⏰ Time: ${toISTISOString(trade.exitTime)}`);
        console.log(`      💰 Price: ₹${trade.exitPrice?.toFixed(2)}`);
        console.log(`      💵 Value: ₹${trade.finalValue?.toLocaleString()}`);
        console.log(`      📈 P&L: ₹${trade.pnl?.toFixed(2)} (${trade.pnlPercent?.toFixed(2)}%)`);
        console.log(`      ⏱️ Hold Time: ${trade.holdTime || 'N/A'}`);
        console.log(`      🎯 Reason: ${trade.exitReason || 'N/A'}`);
      });
    }
    
    // Open trades
    if (openTrades.length > 0) {
      console.log('\n' + '='.repeat(100));
      console.log('🔓 OPEN TRADES');
      console.log('='.repeat(100));
      
      openTrades.forEach((trade, index) => {
        console.log(`\n${index + 1}. 🔓 ${trade.symbol} (${trade.id})`);
        console.log('   ┌─ Entry Details:');
        console.log(`   │  ⏰ Time: ${toISTISOString(trade.entryTime || trade.timestamp)}`);
        console.log(`   │  💰 Price: ₹${trade.entryPrice?.toFixed(2) || trade.price?.toFixed(2)}`);
        console.log(`   │  📊 Quantity: ${trade.quantity?.toLocaleString()}`);
        console.log(`   │  💵 Value: ₹${trade.positionValue?.toLocaleString() || (trade.entryPrice * trade.quantity)?.toLocaleString()}`);
        console.log(`   │  📈 Signal: ${trade.signal?.signalStrength?.toFixed(1) || 'N/A'}/100`);
        console.log(`   │  🏆 Ranking: ${trade.rankingScore?.toFixed(1) || 'N/A'}/100`);
        console.log('   └─ Status: OPEN');
      });
    }
    
    // Performance analysis
    this.displayPerformanceAnalysis(closedTrades);
  }

  /**
   * Display performance analysis
   */
  displayPerformanceAnalysis(closedTrades) {
    if (closedTrades.length === 0) return;
    
    console.log('\n' + '='.repeat(100));
    console.log('📊 PERFORMANCE ANALYSIS');
    console.log('='.repeat(100));
    
    // Best and worst trades
    const bestTrade = closedTrades.reduce((best, t) => t.pnl > best.pnl ? t : best, { pnl: -Infinity });
    const worstTrade = closedTrades.reduce((worst, t) => t.pnl < worst.pnl ? t : worst, { pnl: Infinity });
    
    console.log(`🏆 Best Trade: ${bestTrade.symbol} - ₹${bestTrade.pnl?.toFixed(2)} (${bestTrade.pnlPercent?.toFixed(2)}%)`);
    console.log(`📉 Worst Trade: ${worstTrade.symbol} - ₹${worstTrade.pnl?.toFixed(2)} (${worstTrade.pnlPercent?.toFixed(2)}%)`);
    
    // Average metrics
    const avgPnL = closedTrades.reduce((sum, t) => sum + (t.pnl || 0), 0) / closedTrades.length;
    const avgHoldTime = closedTrades.reduce((sum, t) => sum + (t.holdTime || 0), 0) / closedTrades.length;
    
    console.log(`📊 Average P&L: ₹${avgPnL.toFixed(2)}`);
    console.log(`⏱️ Average Hold Time: ${avgHoldTime || 'N/A'}`);
    
    // Exit reason analysis
    const exitReasons = {};
    closedTrades.forEach(trade => {
      const reason = trade.exitReason || 'Unknown';
      if (!exitReasons[reason]) {
        exitReasons[reason] = { count: 0, totalPnL: 0 };
      }
      exitReasons[reason].count++;
      exitReasons[reason].totalPnL += trade.pnl || 0;
    });
    
    console.log('\n🎯 Exit Reason Analysis:');
    Object.entries(exitReasons).forEach(([reason, data]) => {
      const avgPnL = data.totalPnL / data.count;
      console.log(`   ${reason}: ${data.count} trades, avg P&L ₹${avgPnL.toFixed(2)}`);
    });
  }

  /**
   * Display CSV format
   */
  displayCSV() {
    const csvPath = path.join(this.resultsDir, 'trades_detailed.csv');
    
    if (!fs.existsSync(csvPath)) {
      console.log('❌ CSV file not found');
      return;
    }
    
    console.log('\n📊 CSV Format (first 10 rows):');
    console.log('='.repeat(100));
    
    const csvContent = fs.readFileSync(csvPath, 'utf8');
    const lines = csvContent.split('\n');
    
    // Display header
    console.log(lines[0]);
    
    // Display first 10 data rows
    lines.slice(1, 11).forEach(line => {
      if (line.trim()) {
        console.log(line);
      }
    });
    
    if (lines.length > 11) {
      console.log(`... and ${lines.length - 11} more rows`);
    }
  }

  /**
   * Main function
   */
  run() {
    console.log('📊 BULLSWINGS TRADE VIEWER');
    console.log('='.repeat(60));
    
    const files = this.showAvailableFiles();
    
    if (files.length === 0) {
      return;
    }
    
    // Try to load the main trades file
    const mainFile = files.find(f => f === 'trades.json') || files[0];
    console.log(`\n📖 Loading: ${mainFile}`);
    
    const tradesData = this.loadTrades(mainFile);
    if (tradesData) {
      this.displayTrades(tradesData);
      this.displayCSV();
    }
  }
}

// Run the viewer
const viewer = new TradeViewer();
viewer.run(); 