const WebSocket = require('ws');

// Replace with your actual access token
const ACCESS_TOKEN = 'eyJ0eXAiOiJKV1QiLCJrZXlfaWQiOiJza192MS4wIiwiYWxnIjoiSFMyNTYifQ.eyJzdWIiOiIzUUM4REsiLCJqdGkiOiI2ODZiNDNlMDU3MGU3MDNhYTY0MzBjMTAiLCJpc011bHRpQ2xpZW50IjpmYWxzZSwiaXNQbHVzUGxhbiI6ZmFsc2UsImlhdCI6MTc1MTg2MDE5MiwiaXNzIjoidWRhcGktZ2F0ZXdheS1zZXJ2aWNlIiwiZXhwIjoxNzUxOTI1NjAwfQ.-gCbUYGeK_3AbTzhJ1jczl6UmRfwzJFVjNlzMn3os_o';

// Use a valid FNO instrument key (RELIANCE)
const instrumentKey = 'NSE_EQ|INE002A01018';

const wsUrl = 'wss://api.upstox.com/v2/feed/market-data-socket';

const ws = new WebSocket(wsUrl, {
  headers: {
    Authorization: `Bearer ${ACCESS_TOKEN}`
  }
});

ws.on('open', () => {
  console.log('✅ WebSocket connected');
  // Subscribe to one instrument
  const subscribeMsg = {
    guid: 'TEST-' + Date.now(),
    method: 'sub',
    data: {
      mode: 'full',
      instrumentKeys: [instrumentKey]
    }
  };
  ws.send(JSON.stringify(subscribeMsg));
  console.log('📨 Subscription message sent:', subscribeMsg);
});

ws.on('message', (data) => {
  console.log('📩 Message received:', data.toString());
});

ws.on('close', () => {
  console.log('❌ WebSocket disconnected');
});

ws.on('error', (err) => {
  console.error('❌ WebSocket error:', err.message);
}); 