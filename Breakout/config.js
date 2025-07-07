/**
 * Configuration file for Breakout Scanner
 * Modify these settings based on your trading strategy and market conditions
 */

module.exports = {
  // ==================== API CONFIGURATION ====================
  ACCESS_TOKEN: "eyJ0eXAiOiJKV1QiLCJrZXlfaWQiOiJza192MS4wIiwiYWxnIjoiSFMyNTYifQ.eyJzdWIiOiIzUUM4REsiLCJqdGkiOiI2ODY4ZTdhOWVlYzNmMTZiMjY5ZDlhM2IiLCJpc011bHRpQ2xpZW50IjpmYWxzZSwiaXNQbHVzUGxhbiI6ZmFsc2UsImlhdCI6MTc1MTcwNTUxMywiaXNzIjoidWRhcGktZ2F0ZXdheS1zZXJ2aWNlIiwiZXhwIjoxNzUxNzUyODAwfQ.55vQGI3nbAuKgZQLpTZbIuIgN7bmkoYaLQtTUrO8bVY", // Replace with your Upstox access token
  API_VERSION: "2.0",
  
  // ==================== BREAKOUT DETECTION PARAMETERS ====================
  
  // Price breakout settings
  RESISTANCE_LOOKBACK_DAYS: 20,
  SUPPORT_LOOKBACK_DAYS: 20,
  BREAKOUT_THRESHOLD_PERCENT: 1.5, // 1.5% above resistance
  BREAKDOWN_THRESHOLD_PERCENT: 1.5, // 1.5% below support
  
  // Volume breakout settings
  VOLUME_AVERAGE_DAYS: 10,
  VOLUME_SPIKE_THRESHOLD: 2.0, // 2x average volume
  
  // Technical indicators
  RSI_PERIOD: 14,
  RSI_OVERBOUGHT: 70,
  RSI_OVERSOLD: 30,
  MACD_FAST: 12,
  MACD_SLOW: 26,
  MACD_SIGNAL: 9,
  
  // Pattern recognition
  MIN_PATTERN_BARS: 5,
  MAX_PATTERN_BARS: 50,
  
  // ==================== RISK MANAGEMENT ====================
  
  // Liquidity filters
  MIN_LIQUIDITY_VOLUME: 100000, // Minimum daily volume
  MAX_SPREAD_PERCENT: 0.5, // Maximum bid-ask spread
  
  // Price filters
  MIN_PRICE: 50, // Minimum stock price to consider
  MAX_PRICE: 10000, // Maximum stock price to consider
  
  // Volatility filters
  MIN_VOLATILITY: 0.02, // Minimum daily volatility (2%)
  MAX_VOLATILITY: 0.15, // Maximum daily volatility (15%)
  
  // ==================== SCORING SYSTEM ====================
  
  // Breakout signal weights (total should be 100)
  SCORE_WEIGHTS: {
    PRICE_BREAKOUT: 30,
    VOLUME_BREAKOUT: 25,
    RSI_SIGNAL: 15,
    MACD_SIGNAL: 10,
    MA_SIGNAL: 10,
    PATTERN_SIGNAL: 10
  },
  
  // Minimum score required for breakout signal
  MIN_BREAKOUT_SCORE: 30,
  
  // ==================== OUTPUT SETTINGS ====================
  
  MAX_RESULTS: 20, // Maximum results to display
  SAVE_RESULTS: true, // Save results to file
  LOG_LEVEL: 'INFO', // DEBUG, INFO, WARN, ERROR
  
  // ==================== SCANNING SETTINGS ====================
  
  // Candle interval for analysis (1minute, 5minute, 15minute, 30minute, 1hour, 1day, 1week, 1month)
  CANDLE_INTERVAL: '1day',
  
  // Number of instruments to scan (0 = all instruments)
  MAX_INSTRUMENTS_TO_SCAN: 50,
  
  // Batch size for API calls (to avoid rate limiting)
  BATCH_SIZE: 5,
  
  // Delay between batches (milliseconds)
  BATCH_DELAY: 1000,
  
  // ==================== REAL-TIME MONITORING ====================
  
  // Monitoring interval (milliseconds)
  MONITORING_INTERVAL: 5 * 60 * 1000, // 5 minutes
  
  // Enable real-time alerts
  ENABLE_ALERTS: true,
  
  // Alert thresholds
  ALERT_THRESHOLDS: {
    STRONG_BREAKOUT: 70,
    MODERATE_BREAKOUT: 50,
    WEAK_BREAKOUT: 30
  },
  
  // ==================== ADVANCED FILTERS ====================
  
  // Sector filters (optional)
  SECTOR_FILTERS: {
    ENABLED: false,
    INCLUDED_SECTORS: ['BANKING', 'IT', 'PHARMA', 'AUTO', 'ENERGY'],
    EXCLUDED_SECTORS: []
  },
  
  // Market cap filters (optional)
  MARKET_CAP_FILTERS: {
    ENABLED: false,
    MIN_MARKET_CAP: 10000, // in crores
    MAX_MARKET_CAP: 100000 // in crores
  },
  
  // Time-based filters
  TIME_FILTERS: {
    ENABLED: true,
    START_TIME: "09:15", // Market open
    END_TIME: "15:30",   // Market close
    TIMEZONE: "Asia/Kolkata"
  },
  
  // ==================== PATTERN RECOGNITION ====================
  
  PATTERNS: {
    DOUBLE_TOP: {
      ENABLED: true,
      MIN_PEAK_DISTANCE: 5, // Minimum bars between peaks
      MAX_PRICE_DIFFERENCE: 0.02 // 2% maximum difference
    },
    DOUBLE_BOTTOM: {
      ENABLED: true,
      MIN_TROUGH_DISTANCE: 5,
      MAX_PRICE_DIFFERENCE: 0.02
    },
    ASCENDING_TRIANGLE: {
      ENABLED: true,
      MIN_TOUCHES: 3, // Minimum touches on each level
      MAX_RESISTANCE_VARIANCE: 0.03 // 3% maximum variance
    },
    DESCENDING_TRIANGLE: {
      ENABLED: true,
      MIN_TOUCHES: 3,
      MAX_SUPPORT_VARIANCE: 0.03
    },
    FLAG_PATTERN: {
      ENABLED: false,
      MIN_FLAG_LENGTH: 5,
      MAX_FLAG_LENGTH: 20
    }
  },
  
  // ==================== TRADING STRATEGY ====================
  
  TRADING_STRATEGY: {
    // Entry conditions
    ENTRY_SIGNALS: {
      STRONG_BREAKOUT: {
        MIN_SCORE: 70,
        MIN_VOLUME_CONFIRMATION: true,
        MIN_PATTERN_CONFIRMATION: true
      },
      MODERATE_BREAKOUT: {
        MIN_SCORE: 50,
        MIN_VOLUME_CONFIRMATION: true,
        MIN_PATTERN_CONFIRMATION: false
      },
      WEAK_BREAKOUT: {
        MIN_SCORE: 30,
        MIN_VOLUME_CONFIRMATION: false,
        MIN_PATTERN_CONFIRMATION: false
      }
    },
    
    // Risk management
    RISK_MANAGEMENT: {
      STOP_LOSS_PERCENT: 2.0, // 2% stop loss
      TAKE_PROFIT_RATIO: 2.0, // 2:1 risk-reward
      MAX_POSITION_SIZE: 0.05, // 5% of portfolio per trade
      MAX_DAILY_LOSS: 0.02, // 2% maximum daily loss
      TIME_STOP_DAYS: 3 // Exit if breakout fails within 3 days
    }
  },
  
  // ==================== PERFORMANCE OPTIMIZATION ====================
  
  PERFORMANCE: {
    // Enable caching for historical data
    ENABLE_CACHING: true,
    CACHE_DURATION: 24 * 60 * 60 * 1000, // 24 hours
    
    // Parallel processing
    ENABLE_PARALLEL_PROCESSING: true,
    MAX_CONCURRENT_REQUESTS: 3,
    
    // Data compression
    ENABLE_COMPRESSION: true,
    
    // Logging
    ENABLE_PERFORMANCE_LOGGING: false
  },
  
  // ==================== NOTIFICATIONS ====================
  
  NOTIFICATIONS: {
    // Console notifications
    CONSOLE: {
      ENABLED: true,
      SHOW_PROGRESS: true,
      SHOW_DETAILS: true
    },
    
    // File notifications
    FILE: {
      ENABLED: true,
      LOG_FILE: "breakout_scanner.log",
      RESULTS_FILE: "breakout_results.json"
    },
    
    // Email notifications (optional)
    EMAIL: {
      ENABLED: false,
      SMTP_HOST: "smtp.gmail.com",
      SMTP_PORT: 587,
      SMTP_USER: "your-email@gmail.com",
      SMTP_PASS: "your-app-password",
      TO_EMAIL: "alerts@yourdomain.com"
    },
    
    // Webhook notifications (optional)
    WEBHOOK: {
      ENABLED: false,
      URL: "https://your-webhook-url.com/breakout-alerts",
      METHOD: "POST",
      HEADERS: {
        "Content-Type": "application/json",
        "Authorization": "Bearer your-webhook-token"
      }
    }
  },
  
  // ==================== DEBUG SETTINGS ====================
  
  DEBUG: {
    // Enable detailed logging
    ENABLE_DETAILED_LOGGING: false,
    
    // Save intermediate results
    SAVE_INTERMEDIATE_RESULTS: false,
    
    // Show API response times
    SHOW_API_TIMING: false,
    
    // Validate data integrity
    VALIDATE_DATA: true,
    
    // Test mode (use sample data)
    TEST_MODE: false
  }
}; 