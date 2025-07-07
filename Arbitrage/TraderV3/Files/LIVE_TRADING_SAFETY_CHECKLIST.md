# 🚨 LIVE TRADING SAFETY CHECKLIST

## ⚠️ CRITICAL SAFETY CHECKS BEFORE ENABLING REAL TRADING

### 1. **Configuration Settings to Review**

#### Current Settings (CHECK THESE)

- `PAPER_TRADING = true` → **CHANGE TO: `false`**
- `SIMULATE_ORDER_FILLS = true` → **CHANGE TO: `false`**
- `TRADING_AMOUNT = 10000` → **₹10,000 per trade** (Consider reducing for initial testing)
- `MAX_QUANTITY_PER_ORDER = 10000` → **10,000 shares max** (Safety limit)
- `TOP_OPPORTUNITIES_PER_SCAN = 1` → **1 opportunity per scan** (Good for safety)
- `ORDER_TIMEOUT = 30000` → **30 seconds** (Good timeout)
- `ARB_THRESHOLD = 0.001` → **0.1% minimum profit** (Consider increasing to 0.2% for safety)

### 2. **Account & API Safety Checks**

#### ✅ Verify These

- [ ] **Access Token is Valid**: Check if token hasn't expired
- [ ] **Account has Sufficient Funds**: Ensure ₹50,000+ available for trading
- [ ] **Trading Account is Active**: No restrictions or suspensions
- [ ] **API Permissions**: Confirm order placement permissions
- [ ] **Market Hours**: Only trade during market hours (9:15 AM - 3:30 PM IST)

### 3. **Risk Management Settings**

#### Recommended Adjustments for Live Trading

```javascript
// SAFER SETTINGS FOR LIVE TRADING
const TRADING_AMOUNT = 5000; // Reduce to ₹5,000 per trade initially
const MAX_QUANTITY_PER_ORDER = 5000; // Reduce max shares
const ARB_THRESHOLD = 0.002; // Increase to 0.2% minimum profit
const MAX_CONCURRENT_ORDERS = 2; // Reduce concurrent orders
const TOP_OPPORTUNITIES_PER_SCAN = 1; // Keep at 1 for safety
```

### 4. **Pre-Live Trading Tests**

#### ✅ Run These Tests First

1. **Paper Trading Validation**: Run for 1-2 hours with paper trading
2. **API Connection Test**: Verify all API calls work
3. **Order Placement Test**: Test with minimal amounts
4. **Order Cancellation Test**: Verify cancellation works
5. **WebSocket Connection**: Ensure real-time data works

### 5. **Emergency Stop Procedures**

#### Have These Ready

- **Ctrl+C**: Immediate stop of the scanner
- **Order Cancellation**: Manual cancellation of pending orders
- **Account Monitoring**: Keep Upstox app open to monitor positions
- **Emergency Contact**: Upstox support number ready

### 6. **Monitoring Setup**

#### Set Up Monitoring

- [ ] **Real-time Logs**: Monitor console output
- [ ] **Order Tracking**: Track all placed orders
- [ ] **Profit/Loss Tracking**: Monitor actual P&L
- [ ] **Error Alerts**: Watch for API errors
- [ ] **Position Monitoring**: Check for unmatched positions

### 7. **Market Conditions Check**

#### ✅ Verify Before Starting

- [ ] **Market is Open**: 9:15 AM - 3:30 PM IST
- [ ] **No Major News**: Avoid trading during major announcements
- [ ] **Normal Volatility**: Avoid extreme market conditions
- [ ] **Liquidity Available**: Ensure sufficient market depth

### 8. **Step-by-Step Live Trading Activation**

#### Phase 1: Conservative Start

1. **Start with ₹1,000 per trade**
2. **Monitor first 5-10 trades closely**
3. **Verify profit calculations are accurate**
4. **Check order execution times**

#### Phase 2: Gradual Increase

1. **Increase to ₹5,000 per trade**
2. **Monitor for 1-2 hours**
3. **Verify risk management works**
4. **Check for any issues**

#### Phase 3: Full Operation

1. **Increase to desired trading amount**
2. **Enable full automation**
3. **Monitor continuously**

### 9. **Critical Warnings**

#### ⚠️ NEVER

- [ ] Trade without sufficient funds
- [ ] Ignore error messages
- [ ] Leave system unattended initially
- [ ] Trade during market holidays
- [ ] Ignore order timeouts
- [ ] Trade without stop-loss monitoring

### 10. **Configuration Changes for Live Trading**

#### Required Changes

```javascript
// CHANGE THESE SETTINGS:
const PAPER_TRADING = false; // ENABLE REAL TRADING
const SIMULATE_ORDER_FILLS = false; // DISABLE SIMULATION
const TRADING_AMOUNT = 5000; // REDUCE INITIALLY
const ARB_THRESHOLD = 0.002; // INCREASE FOR SAFETY
const MAX_CONCURRENT_ORDERS = 2; // REDUCE CONCURRENT ORDERS
```

### 11. **Backup & Recovery**

#### Have These Ready

- [ ] **Backup of current configuration**
- [ ] **Paper trading mode can be re-enabled quickly**
- [ ] **Emergency stop script ready**
- [ ] **Upstox support contact information**

---

## 🚀 READY FOR LIVE TRADING?

### Final Checklist

- [ ] All safety checks completed
- [ ] Configuration reviewed and adjusted
- [ ] Emergency procedures understood
- [ ] Monitoring setup ready
- [ ] Market conditions suitable
- [ ] Sufficient funds available
- [ ] Risk tolerance confirmed

### If ALL items are checked ✅, you can proceed with live trading

### Remember: Start small, monitor closely, and be prepared to stop immediately if issues arise
