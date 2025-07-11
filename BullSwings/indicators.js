/**
 * 📊 TECHNICAL INDICATORS - BullSwings Strategy
 * 
 * Implementation of all technical indicators used in the Pine Script strategy:
 * - Supertrend (ATR-based trend following)
 * - RSI (Relative Strength Index)
 * - ATR (Average True Range)
 * - Volume analysis
 * - Bullish candle detection
 */

const CONFIG = require('./config.js');

class TechnicalIndicators {
  constructor() {
    this.config = CONFIG.STRATEGY;
  }

  /**
   * Calculate True Range
   */
  calculateTrueRange(high, low, prevClose) {
    const tr1 = high - low;
    const tr2 = Math.abs(high - prevClose);
    const tr3 = Math.abs(low - prevClose);
    return Math.max(tr1, tr2, tr3);
  }

  /**
   * Calculate ATR (Average True Range)
   */
  calculateATR(highs, lows, closes, period = null) {
    const atrPeriod = period || this.config.ATR_PERIOD;
    
    if (highs.length < atrPeriod + 1) {
      return null;
    }

    const trueRanges = [];
    for (let i = 1; i < highs.length; i++) {
      const tr = this.calculateTrueRange(highs[i], lows[i], closes[i - 1]);
      trueRanges.push(tr);
    }

    // Calculate ATR using simple moving average
    const atrValues = [];
    for (let i = atrPeriod - 1; i < trueRanges.length; i++) {
      const sum = trueRanges.slice(i - atrPeriod + 1, i + 1).reduce((a, b) => a + b, 0);
      atrValues.push(sum / atrPeriod);
    }

    return atrValues;
  }

  /**
   * Calculate Supertrend indicator
   * Returns [supertrend, direction]
   */
  calculateSupertrend(highs, lows, closes) {
    const atrValues = this.calculateATR(highs, lows, closes);
    if (!atrValues || atrValues.length === 0) {
      return { supertrend: null, direction: null };
    }

    const factor = this.config.SUPERTREND_FACTOR;
    const supertrend = [];
    const direction = [];

    // Calculate basic upper and lower bands
    const basicUpper = [];
    const basicLower = [];

    for (let i = 0; i < closes.length; i++) {
      const hl2 = (highs[i] + lows[i]) / 2;
      const atr = atrValues[Math.min(i, atrValues.length - 1)];
      
      basicUpper.push(hl2 + (factor * atr));
      basicLower.push(hl2 - (factor * atr));
    }

    // Calculate final upper and lower bands
    const finalUpper = [];
    const finalLower = [];

    for (let i = 0; i < closes.length; i++) {
      if (i === 0) {
        finalUpper.push(basicUpper[i]);
        finalLower.push(basicLower[i]);
      } else {
        const prevUpper = finalUpper[i - 1];
        const prevLower = finalLower[i - 1];
        const currentUpper = basicUpper[i];
        const currentLower = basicLower[i];

        finalUpper.push(
          currentUpper < prevUpper || closes[i - 1] > prevUpper
            ? currentUpper
            : prevUpper
        );

        finalLower.push(
          currentLower > prevLower || closes[i - 1] < prevLower
            ? currentLower
            : prevLower
        );
      }
    }

    // Calculate Supertrend and direction
    for (let i = 0; i < closes.length; i++) {
      if (i === 0) {
        supertrend.push(finalLower[i]);
        direction.push(1); // Bullish
      } else {
        const prevSupertrend = supertrend[i - 1];
        const prevDirection = direction[i - 1];
        const currentClose = closes[i];

        if (prevDirection === 1) {
          // Previous trend was bullish
          if (currentClose <= finalLower[i]) {
            supertrend.push(finalUpper[i]);
            direction.push(-1); // Bearish
          } else {
            supertrend.push(finalLower[i]);
            direction.push(1); // Bullish
          }
        } else {
          // Previous trend was bearish
          if (currentClose >= finalUpper[i]) {
            supertrend.push(finalLower[i]);
            direction.push(1); // Bullish
          } else {
            supertrend.push(finalUpper[i]);
            direction.push(-1); // Bearish
          }
        }
      }
    }

    return {
      supertrend: supertrend,
      direction: direction,
      upper: finalUpper,
      lower: finalLower
    };
  }

  /**
   * Calculate RSI (Relative Strength Index)
   */
  calculateRSI(prices, period = null) {
    const rsiPeriod = period || this.config.RSI_PERIOD;
    
    if (prices.length < rsiPeriod + 1) {
      return null;
    }

    const gains = [];
    const losses = [];

    // Calculate price changes
    for (let i = 1; i < prices.length; i++) {
      const change = prices[i] - prices[i - 1];
      gains.push(change > 0 ? change : 0);
      losses.push(change < 0 ? Math.abs(change) : 0);
    }

    // Calculate RSI
    const rsiValues = [];
    for (let i = rsiPeriod; i < prices.length; i++) {
      const avgGain = gains.slice(i - rsiPeriod, i).reduce((a, b) => a + b, 0) / rsiPeriod;
      const avgLoss = losses.slice(i - rsiPeriod, i).reduce((a, b) => a + b, 0) / rsiPeriod;

      if (avgLoss === 0) {
        rsiValues.push(100);
      } else {
        const rs = avgGain / avgLoss;
        const rsi = 100 - (100 / (1 + rs));
        rsiValues.push(rsi);
      }
    }

    return rsiValues;
  }

  /**
   * Calculate Volume SMA
   */
  calculateVolumeSMA(volumes, period = null) {
    const smaPeriod = period || this.config.VOLUME_SMA_PERIOD;
    
    if (volumes.length < smaPeriod) {
      return null;
    }

    const smaValues = [];
    for (let i = smaPeriod - 1; i < volumes.length; i++) {
      const sum = volumes.slice(i - smaPeriod + 1, i + 1).reduce((a, b) => a + b, 0);
      smaValues.push(sum / smaPeriod);
    }

    return smaValues;
  }

  /**
   * Detect volume spike
   */
  detectVolumeSpike(volume, avgVolume) {
    return volume > avgVolume;
  }

  /**
   * Detect bullish candle
   */
  detectBullishCandle(open, high, low, close) {
    const bodySize = close - open;
    const candleRange = high - low;
    
    if (candleRange === 0) {
      return false;
    }

    const bodyRatio = bodySize / candleRange;
    const isBullish = close > open;
    const meetsSizeRequirement = bodyRatio > this.config.BULL_CANDLE_SIZE;

    return isBullish && meetsSizeRequirement;
  }

  /**
   * Calculate VWAP (Volume Weighted Average Price)
   * Returns array of VWAP values for each candle
   */
  calculateVWAP(candles) {
    if (!candles || candles.length === 0) return null;
    let cumulativePV = 0;
    let cumulativeVolume = 0;
    const vwapArr = [];
    for (let i = 0; i < candles.length; i++) {
      const typicalPrice = (candles[i].high + candles[i].low + candles[i].close) / 3;
      cumulativePV += typicalPrice * candles[i].volume;
      cumulativeVolume += candles[i].volume;
      vwapArr.push(cumulativeVolume > 0 ? cumulativePV / cumulativeVolume : typicalPrice);
    }
    return vwapArr;
  }

  /**
   * Calculate all indicators for a given instrument
   */
  calculateAllIndicators(candles) {
    if (!candles || candles.length < this.config.ATR_PERIOD + 1) {
      return null;
    }

    // Extract OHLCV data
    const opens = candles.map(c => c.open);
    const highs = candles.map(c => c.high);
    const lows = candles.map(c => c.low);
    const closes = candles.map(c => c.close);
    const volumes = candles.map(c => c.volume);

    // Calculate indicators
    const supertrend = this.calculateSupertrend(highs, lows, closes);
    const rsi = this.calculateRSI(closes);
    const atr = this.calculateATR(highs, lows, closes);
    const volumeSMA = this.calculateVolumeSMA(volumes);
    const vwapArr = this.calculateVWAP(candles);

    // Get current values
    const currentIndex = candles.length - 1;
    const currentSupertrend = supertrend && supertrend.supertrend && supertrend.supertrend.length > 0 ? supertrend.supertrend[supertrend.supertrend.length - 1] : null;
    const currentDirection = supertrend && supertrend.direction && supertrend.direction.length > 0 ? supertrend.direction[supertrend.direction.length - 1] : null;
    const previousDirection = supertrend && supertrend.direction && supertrend.direction.length > 1 ? supertrend.direction[supertrend.direction.length - 2] : null;
    const currentRSI = rsi && rsi.length > 0 ? rsi[rsi.length - 1] : null;
    const currentATR = atr && atr.length > 0 ? atr[atr.length - 1] : null;
    const currentVolumeSMA = volumeSMA && volumeSMA.length > 0 ? volumeSMA[volumeSMA.length - 1] : null;
    const currentVWAP = vwapArr && vwapArr.length > 0 ? vwapArr[vwapArr.length - 1] : null;
    const prevVWAP = vwapArr && vwapArr.length > 1 ? vwapArr[vwapArr.length - 2] : null;

    // Current candle analysis
    const currentCandle = candles[currentIndex];
    const previousCandle = candles.length > 1 ? candles[currentIndex - 1] : null;
    const volumeSpike = this.detectVolumeSpike(currentCandle.volume, currentVolumeSMA);
    const bullishCandle = this.detectBullishCandle(
      currentCandle.open,
      currentCandle.high,
      currentCandle.low,
      currentCandle.close
    );

    // VWAP Reclaim logic: price crosses above VWAP with volume surge
    let vwapReclaim = false;
    if (
      previousCandle &&
      prevVWAP !== null &&
      currentVWAP !== null &&
      previousCandle.close < prevVWAP && // was below VWAP
      currentCandle.close > currentVWAP && // now above VWAP
      currentCandle.volume >= 2 * (currentVolumeSMA || 0) // 2x avg volume
    ) {
      vwapReclaim = true;
    }

    return {
      // Current values
      supertrend: currentSupertrend,
      direction: currentDirection,
      previousDirection: previousDirection,
      rsi: currentRSI,
      atr: currentATR,
      volumeSMA: currentVolumeSMA,
      vwap: currentVWAP,
      prevVWAP: prevVWAP,
      vwapReclaim: vwapReclaim,
      // Current candle analysis
      volumeSpike: volumeSpike,
      bullishCandle: bullishCandle,
      // Full arrays for analysis
      supertrendArray: supertrend ? supertrend.supertrend : null,
      directionArray: supertrend ? supertrend.direction : null,
      rsiArray: rsi,
      atrArray: atr,
      volumeSMAArray: volumeSMA,
      vwapArray: vwapArr,
      // Raw data
      candles: candles
    };
  }

  /**
   * Check if Supertrend flipped from bearish to bullish
   */
  isSupertrendFlip(indicators) {
    if (!indicators.direction || !indicators.previousDirection) {
      return false;
    }
    return indicators.previousDirection < 0 && indicators.direction > 0;
  }

  /**
   * Check RSI conditions for entry
   */
  checkRSIConditions(indicators) {
    if (!indicators.rsi) {
      return { rsiOK: false, rsiStrongBuy: false };
    }

    const rsiOK = indicators.rsi < this.config.RSI_LIMIT;
    const rsiStrongBuy = indicators.rsi < this.config.RSI_STRONG_BUY;

    return { rsiOK, rsiStrongBuy };
  }

  /**
   * Check volume conditions
   */
  checkVolumeConditions(indicators) {
    const volOK = indicators.volumeSpike || (indicators.rsi && indicators.rsi < this.config.RSI_STRONG_BUY);
    return volOK;
  }

  /**
   * Check bullish override conditions
   */
  checkBullishOverride(indicators, symbol = '') {
    if (!this.config.ENABLE_BULL_OVERRIDE) {
      return false;
    }
    let failed = [];
    if (!indicators.bullishCandle) failed.push('bullishCandle');
    if (!indicators.volumeSpike) failed.push('volumeSpike');
    if (!indicators.rsi) failed.push('rsi');
    else if (!(indicators.rsi < this.config.BULL_OVERRIDE_RSI_MAX)) failed.push(`rsi<${this.config.BULL_OVERRIDE_RSI_MAX}`);
    if (failed.length > 0 && symbol) {
      console.log(`    ↳ BullishOverride fail for ${symbol}: ${failed.join(', ')}`);
    }
    return indicators.bullishCandle && 
           indicators.volumeSpike && 
           indicators.rsi && 
           indicators.rsi < this.config.BULL_OVERRIDE_RSI_MAX;
  }

  /**
   * Calculate signal strength (0-100)
   */
  calculateSignalStrength(indicators) {
    let strength = 0;

    // Supertrend flip (40 points)
    if (this.isSupertrendFlip(indicators)) {
      strength += 40;
    }

    // RSI strength (25 points)
    const rsiConditions = this.checkRSIConditions(indicators);
    if (rsiConditions.rsiOK) {
      strength += 15;
      if (rsiConditions.rsiStrongBuy) {
        strength += 10;
      }
    }

    // Volume confirmation (20 points)
    if (this.checkVolumeConditions(indicators)) {
      strength += 20;
    }

    // Bullish candle strength (15 points)
    if (indicators.bullishCandle) {
      strength += 15;
    }

    return Math.min(strength, 100);
  }

  /**
   * Generate complete signal analysis
   * ENTRY: Price crosses above VWAP with 2x avg volume, RSI between 45–60
   */
  generateSignal(indicators, symbol = '') {
    // VWAP Reclaim + Volume + RSI logic
    const rsiOK = indicators.rsi !== null && indicators.rsi >= 45 && indicators.rsi <= 60;
    const vwapReclaim = indicators.vwapReclaim;
    const volumeOK = indicators.volumeSMA && indicators.candles[indicators.candles.length - 1].volume >= 2 * indicators.volumeSMA;
    const mainEntry = vwapReclaim && rsiOK && volumeOK;
    // Exit: momentum candle highs or trailing stop (handled elsewhere)
    return {
      vwapReclaim,
      rsiOK,
      volumeOK,
      mainEntry,
      entryCondition: mainEntry,
      // Current values
      currentPrice: indicators.candles[indicators.candles.length - 1].close,
      currentRSI: indicators.rsi,
      currentATR: indicators.atr,
      currentVWAP: indicators.vwap,
      // Timestamp
      timestamp: new Date().toISOString()
    };
  }
}

module.exports = TechnicalIndicators; 