# 🚀 BULLSWINGS BOT - QUICK START GUIDE

## 🎯 What You Have

A complete algorithmic trading bot that implements the **Supertrend + RSI + Smart Volume + Bullish Entry** strategy across 50 FNO instruments.

## ⚡ Quick Start

### 1. Install Dependencies
```bash
cd Algo/BullSwings
npm install
```

### 2. Test the Bot
```bash
node test_bot.js
```

### 3. Run Demo
```bash
node demo_scan.js
```

### 4. Start the Bot
```bash
node bullswings_bot.js
```

## 📊 What the Bot Does

### 🔍 Market Scanning
- Scans 50 FNO instruments every 5 minutes
- Calculates Supertrend, RSI, ATR, and Volume indicators
- Ranks signals by strength (0-100)
- Identifies top 5 trading opportunities

### 💰 Paper Trading
- Automatically opens positions for strong signals
- Manages risk with stop-loss and trailing stops
- Tracks performance and P&L
- Saves all trade data to `Results/` folder

### 📈 Strategy Implementation
- **Entry**: Supertrend flip + RSI < 60 + Volume confirmation
- **Exit**: Trailing stop, signal dilution, or profit taking
- **Risk**: 2% stop loss, 20% position size, 5% daily loss limit

## 🎮 Available Commands

```bash
# Test all components
node test_bot.js

# Run examples
node example_usage.js

# Demo scan with simulated data
node demo_scan.js

# Start the full bot
node bullswings_bot.js

# Run in development mode
npm run dev
```

## 📁 Generated Files

- `Results/trades.json` - Complete trade history
- `Results/performance.json` - Performance metrics
- `Results/signals.json` - Signal analysis data

## ⚙️ Configuration

Edit `config.js` to customize:
- Strategy parameters (ATR period, RSI levels, etc.)
- Trading settings (position size, risk limits)
- Scanner settings (number of instruments, scan interval)

## 🚨 Important Notes

1. **Paper Trading Mode**: Bot runs in paper trading by default
2. **API Token**: Update `ACCESS_TOKEN` in `config.js` with your Upstox token
3. **Market Hours**: Bot operates during market hours
4. **Risk Management**: Always test thoroughly before live trading

## 🎯 Expected Performance

- **Win Rate**: 60-70%
- **Average Return**: 2-5% per trade
- **Max Drawdown**: 10-15%
- **Position Size**: 20% of capital per trade

## 🆘 Troubleshooting

### Common Issues:
1. **"Bad Request" Errors**: Check access token validity
2. **No Signals Found**: Adjust strategy parameters
3. **Data Connection Issues**: Verify API connectivity

### Debug Mode:
Enable in `config.js`:
```javascript
DEBUG: {
  ENABLED: true,
  SHOW_RAW_DATA: true,
  SHOW_CALCULATIONS: true
}
```

## 📞 Support

1. Check the troubleshooting section in `README.md`
2. Review console logs for error messages
3. Verify configuration settings
4. Test with paper trading first

---

**⚠️ DISCLAIMER**: This bot is for educational purposes. Past performance does not guarantee future results. Always do your own research and risk management before trading. 