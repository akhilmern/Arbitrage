// === Debug Scanner ===
// This script helps diagnose scanning issues

const fs = require("fs");
const path = require("path");
const WebSocket = require("ws");
var UpstoxClient = require("upstox-js-sdk");

// === CONFIGURATION ===
const API_VERSION = "2.0";
const ACCESS_TOKEN = "eyJ0eXAiOiJKV1QiLCJrZXlfaWQiOiJza192MS4wIiwiYWxnIjoiSFMyNTYifQ.eyJzdWIiOiIzUUM4REsiLCJqdGkiOiI2ODYyMDNlNjFkZDVkYzRiZGY2YzkwZjQiLCJpc011bHRpQ2xpZW50IjpmYWxzZSwiaXNQbHVzUGxhbiI6ZmFsc2UsImlhdCI6MTc1MTI1Mzk5MCwiaXNzIjoidWRhcGktZ2F0ZXdheS1zZXJ2aWNlIiwiZXhwIjoxNzUxMzIwODAwfQ.pVA9wjGbHsD6CEJL82hdMyNHA7yloJWXM08VKI1tHWc";

// === SCANNING CONFIGURATION ===
const SCAN_INTERVAL = 10000; // 10 seconds for debugging
const TOP_OPPORTUNITIES_PER_SCAN = 3;
const ARB_THRESHOLD = 0.001; // 0.1%

// === Upstox SDK Setup ===
let defaultClient = UpstoxClient.ApiClient.instance;
let OAUTH2 = defaultClient.authentications["OAUTH2"];
OAUTH2.accessToken = ACCESS_TOKEN;

// === Global State ===
let isScanning = false;
let lastScanTime = 0;
let scanCount = 0;

// === Debug Functions ===
function logWithTimestamp(message) {
  const now = new Date();
  console.log(`[${now.toLocaleTimeString()}] ${message}`);
}

function checkWebSocketStatus() {
  logWithTimestamp("🔍 Checking WebSocket status...");
  logWithTimestamp(`   WebSocket.OPEN = ${WebSocket.OPEN}`);
  logWithTimestamp(`   Current scan interval: ${SCAN_INTERVAL / 1000} seconds`);
  logWithTimestamp(`   Last scan time: ${lastScanTime ? new Date(lastScanTime).toLocaleTimeString() : 'Never'}`);
  logWithTimestamp(`   Scan count: ${scanCount}`);
}

// === Simple Scanner ===
async function simpleScan() {
  if (isScanning) {
    logWithTimestamp("⚠️ Scan already in progress, skipping...");
    return;
  }
  
  const now = Date.now();
  if (now - lastScanTime < SCAN_INTERVAL) {
    logWithTimestamp(`⚠️ Scan interval not met, skipping... (${Math.floor((SCAN_INTERVAL - (now - lastScanTime)) / 1000)}s remaining)`);
    return;
  }
  
  isScanning = true;
  lastScanTime = now;
  scanCount++;
  
  logWithTimestamp(`🚀 Starting scan #${scanCount}...`);
  
  try {
    // Read filtered instruments file
    const filteredFile = path.join(__dirname, "FilteredInstruments_Top500_Nifty.json");
    if (!fs.existsSync(filteredFile)) {
      logWithTimestamp("❌ Filtered instruments file not found!");
      return;
    }
    
    const filteredData = JSON.parse(fs.readFileSync(filteredFile, "utf8"));
    logWithTimestamp(`📁 Loaded ${filteredData.length} instruments`);
    
    // Simulate some processing time
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    logWithTimestamp(`✅ Scan #${scanCount} completed successfully`);
    
  } catch (error) {
    logWithTimestamp(`❌ Error in scan #${scanCount}: ${error.message}`);
  } finally {
    isScanning = false;
  }
}

// === Main Execution ===
async function main() {
  try {
    logWithTimestamp("🚀 Starting Debug Scanner...");
    
    // Check access token
    if (ACCESS_TOKEN === "YOUR_ACCESS_TOKEN") {
      logWithTimestamp("❌ ERROR: Please set your access token!");
      return;
    }
    
    logWithTimestamp("🔄 Starting continuous scanning...");
    logWithTimestamp(`⏱️ Scan interval: ${SCAN_INTERVAL / 1000} seconds`);
    logWithTimestamp(`🎯 Arbitrage threshold: ${(ARB_THRESHOLD * 100).toFixed(3)}%`);
    logWithTimestamp(`🚀 Top opportunities per scan: ${TOP_OPPORTUNITIES_PER_SCAN}\n`);
    
    // Initial scan
    await simpleScan();
    
    // Set up continuous scanning
    const scanInterval = setInterval(async () => {
      try {
        await simpleScan();
      } catch (error) {
        logWithTimestamp(`❌ Error in periodic scan: ${error.message}`);
      }
    }, SCAN_INTERVAL);
    
    logWithTimestamp("✅ Continuous scanning started successfully!");
    
    // Status check every 30 seconds
    const statusInterval = setInterval(() => {
      checkWebSocketStatus();
    }, 30000);
    
    logWithTimestamp("🔄 System will keep running until you press Ctrl+C\n");
    
    // Keep the process running
    process.on('SIGINT', () => {
      logWithTimestamp("🛑 Shutting down debug scanner...");
      clearInterval(scanInterval);
      clearInterval(statusInterval);
      process.exit(0);
    });
    
    // Keep process alive
    process.stdin.resume();
    
  } catch (error) {
    logWithTimestamp(`❌ Error in main execution: ${error.message}`);
  }
}

// Run the debug scanner
main(); 