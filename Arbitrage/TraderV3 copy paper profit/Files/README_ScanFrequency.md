# Optimal Scan Frequency Configuration

## Overview

The arbitrage trading system now uses **intelligent scan frequency** that adapts based on WebSocket connection status and market conditions.

## Configuration Constants

```javascript
const SCAN_INTERVAL_WEBSOCKET = 0; // No periodic scan when WebSockets are working
const SCAN_INTERVAL_REST = 300000; // 5 minutes when using REST API only (market closed)
```

## How It Works

### 🟢 **WebSocket Mode (Market Hours)**

- **Scan Interval**: `0` (disabled)
- **Updates**: Real-time via WebSocket (milliseconds)
- **Behavior**: 
  - No periodic scanning
  - Continuous real-time price updates
  - Immediate arbitrage detection
  - Maximum responsiveness

### 🔴 **REST API Mode (Market Closed/Holidays)**

- **Scan Interval**: `300000` (5 minutes)
- **Updates**: Periodic REST API calls
- **Behavior**:
  - Periodic scanning every 5 minutes
  - Slower but still functional
  - Used when WebSockets fail or markets are closed

## Why This Configuration?

### ✅ **WebSocket Mode (0 seconds)**

- **Real-time updates**: WebSockets provide instant price changes
- **No redundancy**: Periodic scans are unnecessary when real-time data is available
- **Better performance**: Reduces API calls and system load
- **Faster execution**: Immediate arbitrage detection and execution

### ⚠️ **REST API Mode (5 minutes)**

- **Fallback mechanism**: When WebSockets fail
- **Market closed**: No real opportunities anyway
- **Resource efficient**: Longer intervals reduce API usage
- **Still functional**: Can detect opportunities when markets reopen

## Dynamic Switching

The system automatically switches between modes:

```javascript
function updateWebSocketStatus() {
  const portfolioConnected = portfolioStreamer && portfolioStreamer.readyState === WebSocket.OPEN;
  const marketDataConnected = marketDataStreamer && marketDataStreamer.readyState === WebSocket.OPEN;
  
  websocketsConnected = portfolioConnected && marketDataConnected;
  
  if (websocketsConnected) {
    currentScanInterval = SCAN_INTERVAL_WEBSOCKET; // 0 seconds
  } else {
    currentScanInterval = SCAN_INTERVAL_REST; // 5 minutes
  }
}
```

## Performance Benefits

### 🚀 **WebSocket Mode**

- **Latency**: < 100ms (real-time)
- **API Calls**: Minimal (only for order placement)
- **CPU Usage**: Low (no periodic scanning)
- **Memory Usage**: Efficient (real-time data only)

### 📊 **REST API Mode**

- **Latency**: 5 minutes (periodic)
- **API Calls**: Every 5 minutes
- **CPU Usage**: Low (infrequent scanning)
- **Memory Usage**: Minimal (no real-time data)

## Configuration Options

### For Aggressive Trading

```javascript
const SCAN_INTERVAL_REST = 60000; // 1 minute (more frequent)
```

### For Conservative Trading

```javascript
const SCAN_INTERVAL_REST = 600000; // 10 minutes (less frequent)
```

### For Testing

```javascript
const SCAN_INTERVAL_REST = 30000; // 30 seconds (quick testing)
```

## Monitoring

The system logs the current mode:

```
🔌 WebSockets connected - switching to real-time mode (no periodic scans)
🔌 WebSockets disconnected - switching to REST API mode with periodic scans
```

## Best Practices

1. **Market Hours**: Let WebSockets handle real-time updates
2. **Holidays/Sundays**: Use longer intervals (5-10 minutes)
3. **Testing**: Use shorter intervals for quick feedback
4. **Production**: Default to 0 seconds for WebSocket, 5 minutes for REST

## Summary

- **WebSocket Enabled**: No periodic scanning needed (0 seconds)
- **WebSocket Disabled**: Use 5-minute intervals for efficiency
- **System automatically adapts** based on connection status
- **Optimal performance** in both scenarios 