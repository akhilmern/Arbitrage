# 🚀 Breakout Scanner - Professional Algorithmic Trading Tool

A comprehensive breakout detection system for FNO instruments using the Upstox API. This tool is designed by a 35+ years algorithmic trading expert to identify high-probability breakout opportunities in real-time.

## 🎯 Features

### 1. **Multi-Algorithm Breakout Detection**
- **Price Breakout**: Detects breakouts above resistance and breakdowns below support levels
- **Volume Breakout**: Identifies unusual volume spikes that often precede price movements
- **Pattern Breakout**: Recognizes technical patterns like Double Top, Double Bottom, Ascending Triangle
- **Momentum Breakout**: Uses RSI and MACD indicators for momentum confirmation

### 2. **Advanced Technical Analysis**
- **RSI (Relative Strength Index)**: Overbought/oversold conditions
- **MACD (Moving Average Convergence Divergence)**: Trend momentum analysis
- **Moving Averages**: SMA 20, SMA 50 for trend confirmation
- **Support/Resistance Levels**: Dynamic level calculation based on recent price action

### 3. **Multi-Timeframe Analysis** 🆕
- **Multiple Intervals**: Scan across 1min, 5min, 15min, 30min, 1hour, 1day timeframes
- **Timeframe Priority**: Shorter timeframes get priority for immediate signals
- **Cross-Timeframe Confirmation**: Signals confirmed across multiple timeframes
- **Candle Frequency Analysis**: Detailed analysis of breakout candle characteristics

### 4. **Enhanced TradingView Integration** 🆕
- **Direct Chart Links**: One-click access to TradingView charts
- **Breakout Timing**: Precise date and time of breakout occurrence
- **Candle Analysis**: Detailed OHLCV data with body size, shadows, and candle type
- **Interval Mapping**: Automatic conversion to TradingView interval format

### 5. **Risk Management**
- **Liquidity Filters**: Minimum volume requirements
- **Price Range Filters**: Exclude extremely low or high-priced stocks
- **Spread Analysis**: Maximum bid-ask spread limits
- **Quality Scoring**: Breakout probability scoring system

### 6. **Real-Time Monitoring**
- **Live Market Data**: Real-time price and volume monitoring
- **Periodic Scans**: Automated scanning at configurable intervals
- **Alert System**: Immediate notifications for breakout signals

## 📋 Prerequisites

1. **Upstox Account**: Active trading account with API access
2. **Node.js**: Version 14 or higher
3. **API Token**: Valid Upstox access token
4. **FNO Instruments**: The `FNO_Instruments.json` file should be present

## 🛠️ Installation

1. **Navigate to the Algo directory**:
   ```bash
   cd Algo
   ```

2. **Install dependencies**:
   ```bash
   npm install
   ```

3. **Set your Upstox access token**:
   Edit `Algo/Breakout/breakout_scanner.js` and replace:
   ```javascript
   const ACCESS_TOKEN = "YOUR_ACCESS_TOKEN";
   ```
   with your actual Upstox access token.

## 🚀 Usage

### Basic Usage

```bash
# Run one-time breakout scan
node Breakout/breakout_scanner.js scan

# Start real-time monitoring
node Breakout/breakout_scanner.js monitor

# Show current configuration
node Breakout/breakout_scanner.js config
```

### Example Output

```
🚀 BREAKOUT SCANNER STARTING...
================================================================================
📊 Scanning FNO instruments for breakout opportunities
⚙️  Configuration: {
  "RESISTANCE_LOOKBACK_DAYS": 20,
  "BREAKOUT_THRESHOLD_PERCENT": 1.5,
  "VOLUME_SPIKE_THRESHOLD": 2.0,
  ...
}
================================================================================

📋 Loaded 1112 FNO instruments
🔍 Scanning 50 instruments...

================================================================================
🎯 BREAKOUT OPPORTUNITIES FOUND
================================================================================

1. RELIANCE (Score: 85)
================================================================================
💰 Current Price: ₹1515.40
📊 Volume: 11,117,052
📈 Breakout Score: 85/100

🕐 BREAKOUT TIMING & CANDLE INFO:
   📅 Date: 2025-01-30
   🕒 Time: 15:30:00
   ⏱️  Candle Frequency: 1 Day
   📊 Candle Interval: 1day

🕯️  BREAKOUT CANDLE ANALYSIS:
   📈 Open: ₹1500.00 | High: ₹1520.00
   📉 Low: ₹1495.00 | Close: ₹1515.40
   📊 Volume: 11,117,052
   📏 Body Size: ₹15.40
   🔝 Upper Shadow: ₹4.60
   🔻 Lower Shadow: ₹5.00
   🎯 Candle Type: 🟢 BULLISH

📈 TRADINGVIEW INTEGRATION:
   🔗 Chart URL: https://www.tradingview.com/chart/?symbol=NSE:RELIANCE&interval=1D
   📋 Symbol: RELIANCE
   ⏱️  Interval: 1day
   📅 Date: 2025-01-30
   🕒 Time: 15:30:00

🚀 Breakout Signals:
   • PRICE_BREAKOUT: RESISTANCE_BREAKOUT (30 pts)
   • VOLUME_BREAKOUT: HIGH_VOLUME (25 pts)
   • RSI_SIGNAL: OVERSOLD_BOUNCE (15 pts)
   • MACD_SIGNAL: BULLISH_CROSSOVER (10 pts)
   • PATTERN_SIGNAL: ASCENDING_TRIANGLE (5 pts)

📊 RSI: 45.23
🔺 Resistance: ₹1500.00
📐 Patterns: ASCENDING_TRIANGLE
```

## ⚙️ Configuration

The scanner is highly configurable. Edit the `CONFIG` object in `breakout_scanner.js`:

### Price Breakout Settings
```javascript
RESISTANCE_LOOKBACK_DAYS: 20,        // Days to look back for resistance
SUPPORT_LOOKBACK_DAYS: 20,           // Days to look back for support
BREAKOUT_THRESHOLD_PERCENT: 1.5,     // % above resistance for breakout
BREAKDOWN_THRESHOLD_PERCENT: 1.5,    // % below support for breakdown
```

### Volume Breakout Settings
```javascript
VOLUME_AVERAGE_DAYS: 10,             // Days for average volume calculation
VOLUME_SPIKE_THRESHOLD: 2.0,         // Volume spike multiplier
```

### Technical Indicators
```javascript
RSI_PERIOD: 14,                      // RSI calculation period
RSI_OVERBOUGHT: 70,                  // RSI overbought level
RSI_OVERSOLD: 30,                    // RSI oversold level
MACD_FAST: 12,                       // MACD fast period
MACD_SLOW: 26,                       // MACD slow period
MACD_SIGNAL: 9,                      // MACD signal period
```

### Candle Interval Settings 🆕
```javascript
CANDLE_INTERVAL: '1day',             // Candle interval for analysis
// Available intervals: 1minute, 5minute, 15minute, 30minute, 1hour, 1day, 1week, 1month
```

### Risk Management
```javascript
MIN_LIQUIDITY_VOLUME: 100000,        // Minimum daily volume
MAX_SPREAD_PERCENT: 0.5,             // Maximum bid-ask spread
MIN_PRICE: 50,                       // Minimum stock price
MAX_PRICE: 10000,                    // Maximum stock price
```

### Output Settings
```javascript
MAX_RESULTS: 20,                     // Maximum results to display
SAVE_RESULTS: true,                  // Save results to file
LOG_LEVEL: 'INFO'                    // Logging level
```

## 📊 Breakout Detection Algorithms

### 1. Price Breakout Algorithm
- **Resistance Breakout**: Price breaks above recent high with volume confirmation
- **Support Breakdown**: Price breaks below recent low with volume confirmation
- **Threshold**: Configurable percentage above/below levels

### 2. Volume Breakout Algorithm
- **Volume Spike**: Current volume > (Average volume × threshold)
- **Volume Confirmation**: High volume validates price movements
- **Liquidity Check**: Ensures sufficient market depth

### 3. Pattern Recognition Algorithm
- **Double Top/Bottom**: Identifies reversal patterns
- **Ascending Triangle**: Bullish continuation pattern
- **Pattern Confidence**: Calculates pattern reliability score

### 4. Momentum Algorithm
- **RSI Divergence**: Price vs RSI divergence signals
- **MACD Crossover**: Bullish/bearish signal line crossovers
- **Moving Average Alignment**: Trend confirmation

## 🎯 Breakout Scoring System

The scanner uses a 100-point scoring system:

- **Price Breakout**: 30 points
- **Volume Breakout**: 25 points
- **RSI Signals**: 15 points
- **MACD Signals**: 10 points
- **Moving Average Signals**: 10 points
- **Pattern Recognition**: Up to 20 points

**Minimum Score**: 30 points required for breakout signal

## 📈 Trading Strategy Integration

### Entry Signals
1. **Strong Breakout**: Score ≥ 70
2. **Moderate Breakout**: Score 50-69
3. **Weak Breakout**: Score 30-49

### Multi-Timeframe Strategy 🆕
- **Primary Timeframe**: Use 1day for trend direction
- **Secondary Timeframe**: Use 1hour for entry timing
- **Tertiary Timeframe**: Use 15minute for precise entries
- **Confirmation**: Require signals across at least 2 timeframes

### Risk Management
- **Stop Loss**: Below support level for long positions
- **Take Profit**: 2:1 or 3:1 risk-reward ratio
- **Position Sizing**: Based on volatility and liquidity
- **Time Stop**: Exit if breakout fails within 2-3 days

## 🕐 Breakout Timing & Candle Analysis 🆕

### Breakout Candle Characteristics
- **Body Size**: Measures the strength of the breakout
- **Upper/Lower Shadows**: Indicates rejection levels
- **Candle Type**: Bullish, Bearish, or Doji patterns
- **Volume Confirmation**: High volume validates the breakout

### TradingView Integration
- **Direct Chart Access**: Click the provided TradingView URL
- **Correct Timeframe**: Automatically set to the breakout timeframe
- **Precise Timing**: Exact date and time of breakout occurrence
- **Symbol Format**: NSE:SYMBOL format for Indian markets

### Multi-Timeframe Scanning
```bash
# Run multi-timeframe scan
node example_usage.js 11

# Or use the function directly
const results = await BreakoutScanner.scanBreakoutsMultiTimeframe(instruments, ['1day', '1hour', '15minute']);
```

## 🔧 Advanced Features

### Real-Time Monitoring
```javascript
// Start continuous monitoring
await startRealTimeMonitoring();
```

### Custom Filters
```javascript
// Add custom filters to CONFIG
CUSTOM_FILTERS: {
  SECTOR_FILTER: ['BANKING', 'IT', 'PHARMA'],
  MARKET_CAP_FILTER: { min: 10000, max: 100000 },
  VOLATILITY_FILTER: { min: 0.02, max: 0.10 }
}
```

### WebSocket Integration
The scanner can be extended to use WebSocket connections for real-time data:
```javascript
// WebSocket market data feed
const marketDataStreamer = new UpstoxClient.MarketDataStreamer();
```

## 📁 Output Files

The scanner generates detailed output files:

### JSON Results
```json
{
  "timestamp": "2025-01-27T10:30:00.000Z",
  "configuration": { ... },
  "totalInstrumentsScanned": 50,
  "opportunitiesFound": 5,
  "results": [
    {
      "symbol": "RELIANCE",
      "breakoutScore": 85,
      "breakoutSignals": [...],
      "technicalIndicators": {...},
      "levels": {...}
    }
  ]
}
```

### Log Files
- **Debug Logs**: Detailed analysis logs
- **Error Logs**: API errors and exceptions
- **Performance Logs**: Scan timing and performance metrics

## 🚨 Important Notes

### Market Hours
- **Best Results**: During market hours (9:15 AM - 3:30 PM IST)
- **Pre-Market**: Limited data availability
- **Post-Market**: Historical analysis only

### API Limitations
- **Rate Limits**: Respect Upstox API rate limits
- **Token Expiry**: Refresh access tokens regularly
- **Data Quality**: Verify data accuracy before trading

### Risk Disclaimer
- **Not Financial Advice**: This tool is for educational purposes
- **Backtesting**: Always backtest strategies before live trading
- **Risk Management**: Implement proper risk management
- **Market Conditions**: Results vary with market conditions

## 🔄 Updates and Maintenance

### Regular Updates
- **Market Data**: Ensure latest FNO instruments list
- **API Version**: Keep Upstox SDK updated
- **Configuration**: Adjust parameters based on market conditions

### Performance Optimization
- **Batch Processing**: Process instruments in batches
- **Caching**: Cache historical data for faster scans
- **Parallel Processing**: Use multiple API calls for efficiency

## 📞 Support

For issues and questions:
1. Check the configuration settings
2. Verify your access token is valid
3. Ensure market is open for real-time data
4. Review the log files for error details

## 📚 Additional Resources

- [Upstox API Documentation](https://api-docs.upstox.com/)
- [Technical Analysis Guide](https://www.investopedia.com/technical-analysis-4689657)
- [Breakout Trading Strategies](https://www.investopedia.com/terms/b/breakout.asp)

---

**Disclaimer**: This tool is for educational and research purposes. Always conduct your own analysis and implement proper risk management before making trading decisions. 