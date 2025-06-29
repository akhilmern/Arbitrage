import OrderDataFeed from "./socket/OrderDataFeed";
import MarketDataFeed from "./socket/MarketDataFeed";
import "./App.css";

function App() {
  const auth_token = "eyJ0eXAiOiJKV1QiLCJrZXlfaWQiOiJza192MS4wIiwiYWxnIjoiSFMyNTYifQ.eyJzdWIiOiIzUUM4REsiLCJqdGkiOiI2ODVlYTUyODMzYjdhNjJiZmIxY2M1NTQiLCJpc011bHRpQ2xpZW50IjpmYWxzZSwiaXNQbHVzUGxhbiI6ZmFsc2UsImlhdCI6MTc1MTAzMzEyOCwiaXNzIjoidWRhcGktZ2F0ZXdheS1zZXJ2aWNlIiwiZXhwIjoxNzUxMDYxNjAwfQ.EVfegFJ7h4plejcmB9Rv0CXuFfIt7zSFsI4Z-8HQldg";

  return (
    <div className="app-container">
      <MarketDataFeed token={auth_token} />
      <OrderDataFeed token={auth_token} />
    </div>
  );
}

export default App;
