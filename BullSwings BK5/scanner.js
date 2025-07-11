/**
 * 🔍 SCANNER - BullSwings Algo Trading Bot
 * 
 * Scans all instruments using the Supertrend + RSI + Volume strategy
 * Ranks instruments based on signal strength
 * Identifies top trading opportunities
 */

const TechnicalIndicators = require('./indicators.js');
const CONFIG = require('./config.js');
const { DateTime } = require('luxon');
function toISTISOString(date) {
  if (!date) return '';
  const dt = typeof date === 'string' ? new Date(date) : date;
  return DateTime.fromJSDate(dt).setZone('Asia/Kolkata').toISO();
}

class Scanner {
  constructor(dataManager) {
    this.dataManager = dataManager;
    this.indicators = new TechnicalIndicators();
    this.config = CONFIG.SCANNER;
    this.lastScanTime = null;
    this.scanResults = [];
    this.topSignals = [];
    
    // Scan interval
    this.scanInterval = null;
  }

  /**
   * Perform a complete scan of all instruments
   */
  async performScan() {
    console.log('🔍 Starting market scan...');
    
    const startTime = Date.now();
    this.lastScanTime = new Date();
    
    // Get active instruments with sufficient data
    const activeInstruments = this.dataManager.getActiveInstruments();
    
    if (activeInstruments.length === 0) {
      console.log('⚠️ No active instruments found for scanning');
      return [];
    }
    
    console.log(`📊 Scanning ${activeInstruments.length} instruments...`);
    
    const scanResults = [];
    
    // Analyze each instrument
    for (const instrument of activeInstruments) {
      try {
        const result = this.analyzeInstrument(instrument);
        if (result) {
          scanResults.push(result);
        }
      } catch (error) {
        console.error(`❌ Error analyzing ${instrument.symbol}:`, error.message);
      }
    }
    
    // Rank results by signal strength
    const rankedResults = this.rankResults(scanResults);
    
    // Get top signals
    this.topSignals = rankedResults.slice(0, this.config.TOP_SIGNALS);
    
    // Update scan results
    this.scanResults = rankedResults;
    
    const scanDuration = Date.now() - startTime;
    console.log(`✅ Scan complete in ${scanDuration}ms`);
    console.log(`📈 Found ${scanResults.length} signals, top ${this.topSignals.length} selected`);
    
    return this.topSignals;
  }

  /**
   * Analyze a single instrument
   */
  analyzeInstrument(instrument) {
    if (!instrument.candles || instrument.candles.length < 30) {
      return null;
    }
    
    try {
      // Calculate all technical indicators
      const indicators = this.indicators.calculateAllIndicators(instrument.candles);
      
      if (!indicators) {
        return null;
      }
      
      // Generate signal analysis
      const signal = this.indicators.generateSignal(indicators);
      
      // Only return if there's a valid entry condition
      if (!signal.entryCondition) {
        // Table-style debug log for failed entry conditions
        const prevClose = instrument.candles.length > 1 ? instrument.candles[instrument.candles.length - 2].close : 'N/A';
        const prevVWAP = signal.prevVWAP !== undefined ? signal.prevVWAP : 'N/A';
        const currClose = instrument.candles[instrument.candles.length - 1].close;
        const currVWAP = signal.currentVWAP !== undefined ? signal.currentVWAP : 'N/A';
        const rsi = signal.currentRSI !== undefined ? signal.currentRSI : 'N/A';
        const currVol = instrument.candles[instrument.candles.length - 1].volume;
        const avgVol = signal.volumeSMA !== undefined ? signal.volumeSMA : 'N/A';
        const table = [
          {
            Symbol: instrument.symbol,
            'VWAP Reclaim': signal.vwapReclaim ? '✅' : '❌',
            'Prev Close': prevClose,
            'Prev VWAP': prevVWAP,
            'Curr Close': currClose,
            'Curr VWAP': currVWAP,
            'RSI 45-60': signal.rsiOK ? '✅' : '❌',
            'RSI': rsi,
            '2x Avg Vol': signal.volumeOK ? '✅' : '❌',
            'Vol': currVol,
            'Avg Vol': avgVol
          }
        ];
        console.log('\nEntry Blocked - Detailed Condition Table:');
        console.table(table);
        return null;
      }
      
      // Calculate ranking score
      const rankingScore = this.calculateRankingScore(signal, indicators);
      
      // Use latest LTP if available, else fallback to last candle close
      let priceSource = 'candle_close';
      let currentPrice = instrument.candles[instrument.candles.length - 1].close;
      
      // Check if WebSocket is connected
      if (!this.dataManager.isConnected) {
        console.log(`⚠️ ${instrument.symbol}: WebSocket not connected, using candle close`);
      } else if (instrument.lastLTP && typeof instrument.lastLTP === 'number') {
        // Check if the LTP is recent (within 30 seconds)
        const hasRecentData = this.dataManager.hasRecentRealTimeData(instrument.symbol, 30);
        
        if (hasRecentData) {
          currentPrice = instrument.lastLTP;
          priceSource = 'websocket_ltp';
          console.log(`✅ ${instrument.symbol}: Using real-time LTP ₹${currentPrice.toFixed(2)}`);
        } else {
          console.log(`⚠️ ${instrument.symbol}: Using fallback price (LTP too old: ₹${instrument.lastLTP.toFixed(2)})`);
        }
      } else {
        console.log(`⚠️ ${instrument.symbol}: No LTP available, using candle close ₹${currentPrice.toFixed(2)}`);
      }
      
      // Log all indicator values and signal analysis for debugging
      console.log(`\n🔎 Indicator values for ${instrument.symbol}:`);
      console.log({
        supertrend: indicators.supertrend,
        direction: indicators.direction,
        previousDirection: indicators.previousDirection,
        rsi: indicators.rsi,
        atr: indicators.atr,
        volumeSMA: indicators.volumeSMA,
        volumeSpike: indicators.volumeSpike,
        bullishCandle: indicators.bullishCandle,
        // Optionally, add more arrays for trend analysis
      });
      console.log('Signal analysis:', signal);
      console.log(`Total Weight (Ranking Score): ${rankingScore}`);
      
      return {
        symbol: instrument.symbol,
        instrumentKey: instrument.instrumentKey,
        metadata: instrument.metadata,
        
        // Signal analysis
        signal: { ...signal, priceSource },
        
        // Add signals array for reporting
        signals: signal.signals || [],
        
        // Ranking
        rankingScore: rankingScore,
        
        // Current market data
        currentPrice: currentPrice,
        currentVolume: instrument.candles[instrument.candles.length - 1].volume,
        lastUpdate: instrument.lastUpdate,
        
        // Timestamp
        scanTime: toISTISOString(new Date())
      };
      
    } catch (error) {
      console.error(`❌ Error analyzing instrument ${instrument.symbol}:`, error.message);
      return null;
    }
  }

  /**
   * Calculate ranking score based on multiple factors
   */
  calculateRankingScore(signal, indicators) {
    const weights = this.config.RANKING_WEIGHTS;
    let score = 0;
    
    // Supertrend signal weight (40%)
    if (signal.supertrendFlip) {
      score += weights.SUPERTREND_SIGNAL;
    }
    
    // RSI strength weight (25%)
    if (signal.rsiOK) {
      score += weights.RSI_STRENGTH * 0.6; // Base RSI score
      if (signal.rsiStrongBuy) {
        score += weights.RSI_STRENGTH * 0.4; // Strong buy bonus
      }
    }
    
    // Volume confirmation weight (20%)
    if (signal.volumeOK) {
      score += weights.VOLUME_CONFIRMATION;
    }
    
    // Bullish candle strength weight (15%)
    if (signal.bullishOverride) {
      score += weights.BULL_CANDLE_STRENGTH;
    }
    
    // Additional factors
    const additionalFactors = this.calculateAdditionalFactors(signal, indicators);
    score += additionalFactors;
    
    return Math.min(score, 100);
  }

  /**
   * Calculate additional ranking factors
   */
  calculateAdditionalFactors(signal, indicators) {
    let additionalScore = 0;
    
    // Price momentum (if available)
    if (indicators.candles && indicators.candles.length >= 5) {
      const recentCandles = indicators.candles.slice(-5);
      const priceChange = (recentCandles[recentCandles.length - 1].close - recentCandles[0].close) / recentCandles[0].close;
      
      if (priceChange > 0.02) { // 2% positive momentum
        additionalScore += 5;
      }
    }
    
    // Volume trend
    if (indicators.volumeSMAArray && indicators.volumeSMAArray.length >= 5) {
      const recentVolumes = indicators.volumeSMAArray.slice(-5);
      const volumeTrend = recentVolumes[recentVolumes.length - 1] > recentVolumes[0];
      
      if (volumeTrend) {
        additionalScore += 3;
      }
    }
    
    // RSI trend (falling RSI is good for entry)
    if (indicators.rsiArray && indicators.rsiArray.length >= 5) {
      const recentRSI = indicators.rsiArray.slice(-5);
      const rsiTrend = recentRSI[recentRSI.length - 1] < recentRSI[0];
      
      if (rsiTrend) {
        additionalScore += 2;
      }
    }
    
    return additionalScore;
  }

  /**
   * Rank results by signal strength and other factors
   */
  rankResults(results) {
    return results.sort((a, b) => {
      // Primary sort by ranking score
      if (b.rankingScore !== a.rankingScore) {
        return b.rankingScore - a.rankingScore;
      }
      
      // Secondary sort by signal strength
      if (b.signal.signalStrength !== a.signal.signalStrength) {
        return b.signal.signalStrength - a.signal.signalStrength;
      }
      
      // Tertiary sort by price (prefer lower prices for better risk/reward)
      return a.currentPrice - b.currentPrice;
    });
  }

  /**
   * Get top signals
   */
  getTopSignals() {
    return this.topSignals;
  }

  /**
   * Get all scan results
   */
  getAllResults() {
    return this.scanResults;
  }

  /**
   * Check if a signal is still valid
   */
  isSignalValid(signal, currentTime = new Date()) {
    if (!signal || !signal.scanTime) {
      return false;
    }
    
    const signalAge = currentTime - new Date(signal.scanTime);
    const maxAge = this.config.SCAN_INTERVAL; // 5 minutes
    
    return signalAge < maxAge;
  }

  /**
   * Filter valid signals
   */
  getValidSignals() {
    const currentTime = new Date();
    return this.topSignals.filter(signal => this.isSignalValid(signal, currentTime));
  }

  /**
   * Start continuous scanning
   */
  startContinuousScanning() {
    console.log('🔄 Starting continuous scanning...');
    
    // Perform initial scan
    this.performScan();
    
    // Set up periodic scanning
    this.scanInterval = setInterval(async () => {
      await this.performScan();
    }, this.config.SCAN_INTERVAL);
    
    console.log(`✅ Continuous scanning started (${this.config.SCAN_INTERVAL / 1000}s intervals)`);
  }

  /**
   * Stop continuous scanning
   */
  stopContinuousScanning() {
    if (this.scanInterval) {
      clearInterval(this.scanInterval);
      this.scanInterval = null;
      console.log('🛑 Continuous scanning stopped');
    }
  }

  /**
   * Get scan statistics
   */
  getScanStats() {
    const validSignals = this.getValidSignals();
    
    return {
      totalScanned: this.scanResults.length,
      topSignals: this.topSignals.length,
      validSignals: validSignals.length,
      lastScanTime: toISTISOString(this.lastScanTime),
      scanInterval: this.config.SCAN_INTERVAL,
      isScanning: this.scanInterval !== null
    };
  }

  /**
   * Generate scan report
   */
  generateScanReport() {
    const stats = this.getScanStats();
    const topSignals = this.getTopSignals();
    
    const report = {
      timestamp: toISTISOString(new Date()),
      stats: stats,
      topSignals: topSignals.map(signal => ({
        symbol: signal.symbol,
        rankingScore: signal.rankingScore,
        signalStrength: signal.signal.signalStrength,
        currentPrice: signal.currentPrice,
        entryCondition: signal.signal.entryCondition,
        supertrendFlip: signal.signal.supertrendFlip,
        rsiValue: signal.signal.currentRSI,
        volumeOK: signal.signal.volumeOK,
        bullishOverride: signal.signal.bullishOverride,
        // Include signals array for top 5 extraction
        signals: signal.signals || []
      }))
    };
    
    return report;
  }

  /**
   * Display scan results in console
   */
  displayScanResults() {
    const report = this.generateScanReport();
    
    console.log('\n' + '='.repeat(80));
    console.log('🔍 BULLSWINGS SCAN RESULTS');
    console.log('='.repeat(80));
    console.log(`📊 Total Scanned: ${report.stats.totalScanned}`);
    console.log(`🎯 Top Signals: ${report.stats.topSignals}`);
    console.log(`✅ Valid Signals: ${report.stats.validSignals}`);
    console.log(`⏰ Last Scan: ${report.stats.lastScanTime?.toLocaleTimeString()}`);
    
    if (report.topSignals.length > 0) {
      console.log('\n🏆 TOP SIGNALS:');
      console.log('-'.repeat(80));
      
      report.topSignals.forEach((signal, index) => {
        const emoji = signal.entryCondition ? '🚀' : '👀';
        console.log(`${index + 1}. ${signal.symbol} ${emoji}`);
        console.log(`   Ranking Score: ${signal.rankingScore.toFixed(1)}/100`);
        console.log(`   Signal Strength: ${signal.signalStrength.toFixed(1)}/100`);
        console.log(`   Current Price: ₹${signal.currentPrice.toFixed(2)}`);
        console.log(`   Entry Condition: ${signal.entryCondition ? 'YES' : 'NO'}`);
        console.log(`   Supertrend Flip: ${signal.supertrendFlip ? 'YES' : 'NO'}`);
        console.log(`   RSI: ${signal.rsiValue?.toFixed(1) || 'N/A'}`);
        console.log(`   Volume OK: ${signal.volumeOK ? 'YES' : 'NO'}`);
        console.log(`   Bullish Override: ${signal.bullishOverride ? 'YES' : 'NO'}`);
        // Show top 5 signals if available
        if (signal.signals && Array.isArray(signal.signals)) {
          const top5 = signal.signals.slice().sort((a, b) => b.strength - a.strength).slice(0, 5);
          console.log('   Top 5 Signals:');
          top5.forEach((s, i) => {
            let details = '';
            if (s.details) details = ` | Details: ${JSON.stringify(s.details)}`;
            console.log(`     ${i + 1}. ${s.type}: ${s.signal} (${s.strength} pts)${details}`);
          });
        }
        console.log('');
      });
    } else {
      console.log('\n⚠️ No strong signals found in this scan');
    }
    
    console.log('='.repeat(80));
  }

  /**
   * Save scan report as JSON
   */
  saveScanReport() {
    try {
      const fs = require('fs');
      const path = require('path');
      const resultsDir = path.join(__dirname, 'Results');
      if (!fs.existsSync(resultsDir)) {
        fs.mkdirSync(resultsDir, { recursive: true });
      }
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const filename = `scan_report_${timestamp}.json`;
      const filepath = path.join(resultsDir, filename);
      const report = this.generateScanReport();
      // Add top 5 signals for each top signal
      report.topSignals = report.topSignals.map(signal => {
        if (signal.signals && Array.isArray(signal.signals)) {
          return {
            ...signal,
            top5Signals: signal.signals.slice().sort((a, b) => b.strength - a.strength).slice(0, 5)
          };
        }
        return signal;
      });
      fs.writeFileSync(filepath, JSON.stringify(report, null, 2));
      console.log(`💾 Scan report saved to: ${filepath}`);
    } catch (error) {
      console.error('❌ Error saving scan report:', error.message);
    }
  }
}

module.exports = Scanner; 