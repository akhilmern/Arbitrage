import React, { useEffect, useState } from "react";
import proto from "./marketDataFeed.proto";
import { Buffer } from "buffer";
const protobuf = require("protobufjs");

// Initialize Protobuf root
let protobufRoot = null;
const initProtobuf = async () => {
  protobufRoot = await protobuf.load(proto);
  console.log("Protobuf part initialization complete");
};

// Function to get WebSocket URL
const getUrl = async (token) => {
  const apiUrl = "https://api.upstox.com/v2/feed/market-data-feed/authorize";
  let headers = {
    "Content-type": "application/json",
    Authorization: "Bearer " + token,
  };
  const response = await fetch(apiUrl, {
    method: "GET",
    headers: headers,
  });
  if (!response.ok) {
    throw new Error("Network response was not ok");
  }
  const res = await response.json();
  return res.data.authorizedRedirectUri;
};

// Helper functions for handling Blob and ArrayBuffer
const blobToArrayBuffer = async (blob) => {
  if ("arrayBuffer" in blob) return await blob.arrayBuffer();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject();
    reader.readAsArrayBuffer(blob);
  });
};

// Decode Protobuf messages
const decodeProfobuf = (buffer) => {
  if (!protobufRoot) {
    console.warn("Protobuf part not initialized yet!");
    return null;
  }
  const FeedResponse = protobufRoot.lookupType(
    "com.upstox.marketdatafeeder.rpc.proto.FeedResponse"
  );
  return FeedResponse.decode(buffer);
};

// MarketDataFeed component
function MarketDataFeed({ token }) {
  const [isConnected, setIsConnected] = useState(false);
  const [feedData, setFeedData] = useState([]);

  // Helper to extract and format feed data
  const parseFeed = (feedObj) => {
    if (!feedObj || !feedObj.feeds) return null;
    // Get the first instrument key
    const instrumentKey = Object.keys(feedObj.feeds)[0];
    const ff = feedObj.feeds[instrumentKey]?.ff;
    const marketFF = ff?.marketFF;
    if (!marketFF) return null;
    // LTP and related info
    const ltpc = marketFF.ltpc || {};
    // Bid/Ask
    const bidAsk = marketFF.marketLevel?.bidAskQuote || [];
    // OHLC
    const ohlc = marketFF.marketOHLC?.ohlc || [];
    // Other feed details
    const eFeedDetails = marketFF.eFeedDetails || {};
    return { instrumentKey, ltpc, bidAsk, ohlc, eFeedDetails };
  };

  // Establish WebSocket connection
  useEffect(() => {
    const connectWebSocket = async (token) => {
      try {
        const wsUrl = await getUrl(token);
        const ws = new WebSocket(wsUrl);

        ws.onopen = () => {
          setIsConnected(true);
          console.log("Connected");
          const data = {
            guid: "someguid",
            method: "sub",
            data: {
              mode: "full",
              instrumentKeys: ["NSE_EQ|INE669E01016"],
            },
          };
          ws.send(Buffer.from(JSON.stringify(data)));
        };

        ws.onclose = () => {
          setIsConnected(false);
          console.log("Disconnected");
        };

        ws.onmessage = async (event) => {
          const arrayBuffer = await blobToArrayBuffer(event.data);
          let buffer = Buffer.from(arrayBuffer);
          let response = decodeProfobuf(buffer);
          setFeedData((currentData) => [
            ...currentData,
            response,
          ]);
        };

        ws.onerror = (error) => {
          setIsConnected(false);
          console.log("WebSocket error:", error);
        };

        return () => ws.close();
      } catch (error) {
        console.error("WebSocket connection error:", error);
      }
    };

    initProtobuf();
    connectWebSocket(token);
  }, [token]);

  // Render tables for the latest feed
  const latestFeed = feedData.length > 0 ? parseFeed(feedData[feedData.length - 1]) : null;

  return (
    <div className="feed-container">
      <div className="header-section">
        <h1>Market Feed</h1>
        <h3 className={`status ${isConnected ? "connected" : "not-connected"}`}>
          Status: <span>{isConnected ? "Connected" : "Not Connected"}</span>
        </h3>
      </div>
      {isConnected && latestFeed && (
        <div className="feed-section">
          <div className="title">Instrument: {latestFeed.instrumentKey}</div>

          {/* LTP and related info */}
          <h4>LTP & Related Info</h4>
          <table>
            <tbody>
              <tr><td>LTP</td><td>{latestFeed.ltpc.ltp}</td></tr>
              <tr><td>Last Trade Qty</td><td>{latestFeed.ltpc.ltq}</td></tr>
              <tr><td>Change %</td><td>{latestFeed.ltpc.cp}</td></tr>
              <tr><td>Last Trade Time</td><td>{latestFeed.ltpc.ltt}</td></tr>
            </tbody>
          </table>

          {/* Bid/Ask Quotes */}
          <h4>Bid/Ask Quotes</h4>
          <table>
            <thead>
              <tr><th>#</th><th>Bid Qty</th><th>Bid Price</th><th>Bid No</th><th>BidQ</th></tr>
            </thead>
            <tbody>
              {latestFeed.bidAsk.map((b, i) => (
                <tr key={i}>
                  <td>{i + 1}</td>
                  <td>{b.bq || ''}</td>
                  <td>{b.bp || ''}</td>
                  <td>{b.bno || ''}</td>
                  <td>{b.bidQ || ''}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* OHLC Data */}
          <h4>OHLC Data</h4>
          <table>
            <thead>
              <tr><th>Interval</th><th>Open</th><th>High</th><th>Low</th><th>Close</th><th>Volume</th><th>Timestamp</th><th>Vol</th></tr>
            </thead>
            <tbody>
              {latestFeed.ohlc.map((row, idx) => (
                <tr key={idx}>
                  <td>{row.interval}</td>
                  <td>{row.open}</td>
                  <td>{row.high}</td>
                  <td>{row.low}</td>
                  <td>{row.close}</td>
                  <td>{row.volume}</td>
                  <td>{row.ts}</td>
                  <td>{row.vol}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Other Feed Details */}
          <h4>Other Feed Details</h4>
          <table>
            <tbody>
              {Object.entries(latestFeed.eFeedDetails).map(([k, v]) => (
                <tr key={k}><td>{k}</td><td>{v}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {/* Fallback for no data */}
      {isConnected && !latestFeed && (
        <div>No feed data received yet.</div>
      )}
    </div>
  );
}

export default MarketDataFeed;
