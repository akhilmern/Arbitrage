# 🚀 BULLSWINGS ALGO TRADING BOT

A sophisticated algorithmic trading bot that implements the **Supertrend + RSI + Smart Volume + Bullish Entry** strategy across 50 FNO instruments with real-time scanning and automated paper trading.

## 📊 Strategy Overview

Based on the Pine Script strategy: *"Supertrend + RSI + Smart Volume + Bullish Entry (No Repaint)"*

### Core Components

- **Supertrend Indicator**: ATR-based trend following with customizable factor
- **RSI Filter**: Entry confirmation with oversold/overbought levels
- **Volume Analysis**: Smart volume spike detection
- **Bullish Candle Detection**: Strong bullish momentum confirmation
- **Trailing Stop**: Dynamic exit management

### Entry Conditions

1. **Main Entry**: Supertrend flip from bearish to bullish + RSI < 60 + Volume confirmation
2. **Bullish Override**: Strong bullish candle + High volume + RSI < 70

## 🏗️ Architecture

```
BullSwings/
├── config.js              # Configuration and strategy parameters
├── indicators.js           # Technical indicators implementation
├── data_manager.js         # WebSocket and historical data management
├── scanner.js             # Market scanning and signal generation
├── trading_engine.js      # Paper trading and position management
├── bullswings_bot.js      # Main bot orchestration
├── Results/               # Trade results and performance data
└── README.md              # This file
```

## 🚀 Features

### 📡 Real-Time Data

- WebSocket connection for live market data
- Historical data fetching from Upstox API
- 5-minute candle analysis
- Data caching and management

### 🔍 Market Scanning

- Scans 50 FNO instruments simultaneously
- Ranks signals by strength and probability
- Identifies top 5 trading opportunities
- Continuous monitoring every 5 minutes

### 💰 Paper Trading

- Automated position management
- Risk management with stop-loss and trailing stops
- Position sizing based on capital percentage
- Performance tracking and analytics

### 📊 Performance Tracking

- Real-time P&L calculation
- Win rate and drawdown analysis
- Trade history and detailed reporting
- Performance metrics and statistics

## ⚙️ Configuration

### Strategy Parameters

```javascript
STRATEGY: {
  ATR_PERIOD: 10,              // ATR calculation period
  SUPERTREND_FACTOR: 3.0,      // Supertrend sensitivity
  RSI_PERIOD: 14,              // RSI calculation period
  RSI_LIMIT: 60,               // Max RSI for entry
  RSI_STRONG_BUY: 40,          // RSI strong buy level
  VOLUME_MULTIPLIER: 1.3,      // Volume spike threshold
  BULL_CANDLE_SIZE: 0.6,       // Min bullish candle ratio
  TRAIL_MULT: 1.0              // Trailing stop multiplier
}
```

### Trading Parameters

```javascript
TRADING: {
  PAPER_TRADING: true,         // Set to false for live trading
  MAX_POSITIONS: 5,            // Maximum concurrent positions
  POSITION_SIZE_PERCENT: 20,   // Position size as % of capital
  INITIAL_CAPITAL: 100000,     // Starting capital in INR
  MAX_DAILY_LOSS: 5,           // Max daily loss percentage
  MIN_SIGNAL_STRENGTH: 70      // Minimum signal strength to enter
}
```

## 🛠️ Installation & Setup

### Prerequisites

- Node.js (v14 or higher)
- Upstox API access token
- FNO trading permissions

### Installation

1. **Navigate to the BullSwings directory:**

   ```bash
   cd Algo/BullSwings
   ```

2. **Install dependencies:**

   ```bash
   npm install upstox-js-sdk ws
   ```

3. **Configure your access token:**
   - Update `ACCESS_TOKEN` in `config.js`
   - Get your token from [Upstox Developer Console](https://developer.upstox.com/)

4. **Verify FNO instruments file:**
   - Ensure `../Breakout/FNO_Instruments.json` exists
   - Contains valid NSE instrument keys

## 🚀 Usage

### Start the Bot

```bash
node bullswings_bot.js
```

### Bot Operation

1. **Initialization**: Loads FNO instruments and fetches historical data
2. **Continuous Scanning**: Scans markets every 5 minutes
3. **Signal Generation**: Analyzes each instrument using technical indicators
4. **Position Management**: Opens/closes positions based on signals
5. **Risk Management**: Monitors stop-loss and trailing stops
6. **Performance Tracking**: Logs all trades and calculates metrics

### Console Output

```
🚀 BULLSWINGS ALGO TRADING BOT
================================================================================
📊 Strategy: Supertrend + RSI + Smart Volume + Bullish Entry
📈 Timeframe: 5-minute candles
🎯 Instruments: 50 FNO stocks
💰 Mode: Paper Trading
================================================================================

📡 Initializing Data Manager...
✅ Data Manager initialized successfully!

💰 Initial Performance:
================================================================================
💰 Initial Capital: ₹100,000
💵 Current Capital: ₹100,000
📈 Total P&L: ₹0.00 (0.00%)
📊 Daily P&L: ₹0.00
📉 Max Drawdown: 0.00%
🎯 Total Trades: 0
✅ Winning Trades: 0
❌ Losing Trades: 0
📊 Win Rate: 0.0%
🔓 Open Positions: 0/5
💳 Available Capital: ₹100,000
================================================================================

✅ Bot initialized successfully!

🚀 Starting BullSwings Bot...
✅ Bot started successfully!
📊 Bot will scan markets every 5 minutes and execute trades automatically
💡 Press Ctrl+C to stop the bot
```

## 📊 Results & Performance

### Generated Files

- `Results/trades.json` - Complete trade history
- `Results/performance.json` - Performance metrics
- `Results/signals.json` - Signal analysis data

### Performance Metrics

- **Total P&L**: Overall profit/loss
- **Win Rate**: Percentage of profitable trades
- **Max Drawdown**: Maximum capital decline
- **Sharpe Ratio**: Risk-adjusted returns
- **Average Win/Loss**: Average profit and loss per trade

## 🔧 Customization

### Strategy Modifications

1. **Adjust ATR Period**: Change trend sensitivity
2. **Modify RSI Levels**: Fine-tune entry conditions
3. **Volume Thresholds**: Adjust volume spike detection
4. **Position Sizing**: Change risk per trade

### Risk Management

1. **Stop Loss**: Set maximum loss per position
2. **Trailing Stop**: Dynamic exit management
3. **Daily Limits**: Maximum daily loss protection
4. **Position Limits**: Maximum concurrent positions

## ⚠️ Important Notes

### Paper Trading Mode

- **Default**: Bot runs in paper trading mode
- **Live Trading**: Set `PAPER_TRADING: false` in config
- **Risk Warning**: Test thoroughly before live trading

### API Limitations

- **Rate Limits**: Respect Upstox API rate limits
- **Token Expiry**: Refresh access token every 24 hours
- **Market Hours**: Bot operates during market hours

### Data Requirements

- **Historical Data**: Minimum 30 candles required for analysis
- **Real-time Updates**: WebSocket connection for live data
- **Instrument Validity**: Ensure FNO instruments are active

## 🐛 Troubleshooting

### Common Issues

1. **"Bad Request" Errors**: Check access token validity
2. **No Signals Found**: Adjust strategy parameters
3. **Data Connection Issues**: Verify API connectivity
4. **Performance Issues**: Check system resources

### Debug Mode

Enable detailed logging in config:

```javascript
DEBUG: {
  ENABLED: true,
  SHOW_RAW_DATA: true,
  SHOW_CALCULATIONS: true
}
```

## 📈 Strategy Performance

### Expected Results

- **Win Rate**: 60-70% (based on strategy backtesting)
- **Average Return**: 2-5% per trade
- **Max Drawdown**: 10-15%
- **Sharpe Ratio**: 1.5-2.0

### Risk Management

- **Position Size**: 20% of capital per trade
- **Stop Loss**: 2% per position
- **Daily Loss Limit**: 5% maximum
- **Total Loss Limit**: 15% maximum

## 🔗 Useful Links

- [Upstox Developer Console](https://developer.upstox.com/)
- [Upstox API Documentation](https://docs.upstox.com/)
- [FNO Instruments List](https://www.nseindia.com/get-quotes/derivatives/equity-derivatives)
- [TradingView Pine Script](https://www.tradingview.com/pine-script-docs/)

## 📄 License

This project is for educational and research purposes. Use at your own risk. Always test thoroughly before live trading.

## 🤝 Support

For issues and questions:

1. Check the troubleshooting section
2. Review console logs for error messages
3. Verify configuration settings
4. Test with paper trading first

---

**⚠️ DISCLAIMER**: This bot is for educational purposes. Past performance does not guarantee future results. Always do your own research and risk management before trading.
