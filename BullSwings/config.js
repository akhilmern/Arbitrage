/**
 * 🚀 BULLSWINGS ALGO TRADING BOT - Configuration
 * 
 * Configuration for the Supertrend + RSI + Smart Volume strategy
 * Based
 * 
 * 
 * Akhil Comments:
 * 
 * Add VOLUME_MULTIPLIER to make code more strict in picking up volume spikes signals for orders.
 * 
 */

module.exports = {
  // === API Configuration ===
  ACCESS_TOKEN: "eyJ0eXAiOiJKV1QiLCJrZXlfaWQiOiJza192MS4wIiwiYWxnIjoiSFMyNTYifQ.eyJzdWIiOiIzUUM4REsiLCJqdGkiOiI2ODZjOTU0MWJhYzIwNTAzY2EyZGRmNjciLCJpc011bHRpQ2xpZW50IjpmYWxzZSwiaXNQbHVzUGxhbiI6ZmFsc2UsImlhdCI6MTc1MTk0NjU2MSwiaXNzIjoidWRhcGktZ2F0ZXdheS1zZXJ2aWNlIiwiZXhwIjoxNzUyMDEyMDAwfQ.sSvM4lceFHgtpEZuaQG6PjFJYBpMikT6qw_F4Z5o2VQ",
  API_VERSION: "2.0",
  
  // === Instruments Universe ===
  INSTRUMENTS_FILE: 'Top50_Instruments.json', // Path to instruments file (relative to this config)
  
  // === Strategy Parameters (from Pine Script) ===
  STRATEGY: {
    // Supertrend Parameters
    ATR_PERIOD: 10,
    
    SUPERTREND_FACTOR: 3.0,
    
    // RSI Parameters
    RSI_PERIOD: 14,
    RSI_LIMIT: 60,           // Max RSI for Entry
    RSI_STRONG_BUY: 40,      // RSI Confirmed Strong Buy
    
    // Volume Parameters
    VOLUME_MULTIPLIER: 1.0,  // Volume Spike Multiplier (match Pine Script)
    VOLUME_SMA_PERIOD: 20,   // Average Volume Period
    
    // Candle Parameters
    BULL_CANDLE_SIZE: 0.6,   // Min Bull Candle % (Body/Range)
    
    // Trailing Stop
    TRAIL_MULT: 1.0,         // Trailing Stop ATR Multiple
    
    // Entry Conditions
    ENABLE_BULL_OVERRIDE: true,
    BULL_OVERRIDE_RSI_MAX: 70
  },
  
  // === Trading Configuration ===
  TRADING: {
    PAPER_TRADING: true,     // Set to false for live trading
    MAX_POSITIONS: 5,        // Maximum concurrent positions
    POSITION_SIZE_PERCENT: 20, // Position size as % of capital
    INITIAL_CAPITAL: 100000, // Initial capital in INR
    
    // Risk Management
    MAX_DAILY_LOSS: 5,       // Max daily loss percentage
    MAX_TOTAL_LOSS: 15,      // Max total loss percentage
    STOP_LOSS_PERCENT: 2,    // Stop loss percentage per position
    
    // Entry/Exit Rules
    MIN_SIGNAL_STRENGTH: 0, // Minimum signal strength to enter (match Pine Script)
    EXIT_ON_SIGNAL_DILUTION: true,
    HOLD_TIME_MINUTES: 60,   // Minimum hold time in minutes
  },
  
  // === Scanner Configuration ===
  SCANNER: {
    MAX_INSTRUMENTS: 50,     // Number of instruments to scan
    SCAN_INTERVAL: 60000,   // Scan interval in ms (1 minute, match Pine Script)
    CANDLE_INTERVAL: "1minute", // Candle interval for analysis (match Pine Script)
    
    // Ranking Criteria
    RANKING_WEIGHTS: {
      SUPERTREND_SIGNAL: 20,
      RSI_STRENGTH: 25,
      VOLUME_CONFIRMATION: 20,
      BULL_CANDLE_STRENGTH: 15
    },
    
    // Top signals to track
    TOP_SIGNALS: 50
  },
  
  // === WebSocket Configuration ===
  WEBSOCKET: {
    ENABLED: true,
    RECONNECT_INTERVAL: 5000,
    MAX_RECONNECT_ATTEMPTS: 10,
    HEARTBEAT_INTERVAL: 30000
  },
  
  // === Data Management ===
  DATA: {
    CACHE_DURATION: 300000,  // 5 minutes
    MAX_CANDLES: 100,        // Maximum candles to store per instrument
    CLEANUP_INTERVAL: 600000 // Cleanup old data every 10 minutes
  },
  
  // === Logging & Monitoring ===
  LOGGING: {
    LEVEL: "INFO",           // DEBUG, INFO, WARN, ERROR
    SAVE_TRADES: true,
    SAVE_SIGNALS: true,
    SAVE_PERFORMANCE: true,
    
    // File paths
    TRADES_FILE: "trades.json",
    SIGNALS_FILE: "signals.json",
    PERFORMANCE_FILE: "performance.json",
    LOG_FILE: "bullswings.log"
  },
  
  // === Performance Tracking ===
  PERFORMANCE: {
    TRACK_PNL: true,
    TRACK_WIN_RATE: true,
    TRACK_AVG_WIN: true,
    TRACK_AVG_LOSS: true,
    TRACK_MAX_DRAWDOWN: true,
    TRACK_SHARPE_RATIO: true,
    
    // Reporting intervals
    DAILY_REPORT: true,
    WEEKLY_REPORT: true,
    MONTHLY_REPORT: true
  },
  
  // === Notifications ===
  NOTIFICATIONS: {
    ENABLED: true,
    TRADE_ALERTS: true,
    SIGNAL_ALERTS: true,
    ERROR_ALERTS: true,
    
    // Console notifications
    CONSOLE: {
      ENABLED: true,
      SHOW_TRADES: true,
      SHOW_SIGNALS: true,
      SHOW_PERFORMANCE: true
    }
  },
  
  // === Debug & Development ===
  DEBUG: {
    ENABLED: false,
    SHOW_RAW_DATA: false,
    SHOW_CALCULATIONS: false,
    SIMULATE_DELAYS: false,
    TEST_MODE: false
  },
  
  // === Entry Condition Configuration ===
  ENTRY_CONDITIONS: {
    REQUIRE_SUPERTREND_FLIP: true,    // Require supertrend flip for entry
    REQUIRE_RSI_OK: true,             // Require RSI OK for entry
    REQUIRE_VOLUME_OK: true,          // Require volume confirmation for entry
    ALLOW_BULLISH_OVERRIDE: true      // Allow bullish override as alternative entry
  }
}; 