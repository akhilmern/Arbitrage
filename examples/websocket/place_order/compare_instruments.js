// Import required modules
const fs = require("fs");
const path = require("path");
const { parse } = require("csv-parse/sync");

// === CONFIGURATION ===
const NSE_CSV = path.join(__dirname, "NSE.csv");
const BSE_CSV = path.join(__dirname, "BSE.csv");

// === Main Script ===
async function compareInstruments() {
  console.log("Reading NSE and BSE instrument files...\n");

  // Read NSE CSV
  let nseContent = fs.readFileSync(NSE_CSV, "utf8");
  let nseRecords = parse(nseContent, {
    columns: true,
    skip_empty_lines: true,
  });

  // Read BSE CSV
  let bseContent = fs.readFileSync(BSE_CSV, "utf8");
  let bseRecords = parse(bseContent, {
    columns: true,
    skip_empty_lines: true,
  });

  console.log(`NSE instruments: ${nseRecords.length}`);
  console.log(`BSE instruments: ${bseRecords.length}\n`);

  // Create sets for faster lookup
  let nseInstruments = new Set();
  let bseInstruments = new Set();
  let nseInstrumentMap = new Map(); // instrument_key -> tradingsymbol

  // Process NSE instruments
  nseRecords.forEach(row => {
    if (row.instrument_key && row.instrument_key.startsWith('NSE_EQ')) {
      nseInstruments.add(row.instrument_key);
      nseInstrumentMap.set(row.instrument_key, row.tradingsymbol || row.instrument_key);
    }
  });

  // Process BSE instruments
  bseRecords.forEach(row => {
    if (row.instrument_key && row.instrument_key.startsWith('BSE_EQ')) {
      bseInstruments.add(row.instrument_key);
    }
  });

  console.log(`NSE_EQ instruments: ${nseInstruments.size}`);
  console.log(`BSE_EQ instruments: ${bseInstruments.size}\n`);

  // Find matching instruments
  let matchingInstruments = [];
  let nseOnlyInstruments = [];

  nseInstruments.forEach(nseKey => {
    const bseKey = nseKey.replace(/^NSE/, "BSE");
    if (bseInstruments.has(bseKey)) {
      // Check if nseKey has two numbers (like NSE_EQ|IN0020130079)
      const hasTwoNumbers = /\d.*\d/.test(nseKey);
      if (!hasTwoNumbers) {
        matchingInstruments.push({
          nseKey: nseKey,
          bseKey: bseKey,
          symbol: nseInstrumentMap.get(nseKey)
        });
      }
    } else {
      nseOnlyInstruments.push({
        nseKey: nseKey,
        symbol: nseInstrumentMap.get(nseKey)
      });
    }
  });

  // === Results ===
  console.log("=".repeat(60));
  console.log("=== INSTRUMENT COMPARISON RESULTS ===");
  console.log("=".repeat(60));

  console.log(`\n✅ Instruments available on both NSE and BSE: ${matchingInstruments.length}`);
  if (matchingInstruments.length > 0) {
    console.log("\nFirst 10 matching instruments:");
    matchingInstruments.slice(0, 10).forEach((item, index) => {
      console.log(`${index + 1}. ${item.symbol} -> NSE: ${item.nseKey}, BSE: ${item.bseKey}`);
    });
    if (matchingInstruments.length > 10) {
      console.log(`... and ${matchingInstruments.length - 10} more`);
    }
  }

  console.log(`\n❌ NSE-only instruments (no BSE equivalent): ${nseOnlyInstruments.length}`);
  if (nseOnlyInstruments.length > 0) {
    console.log("\nFirst 10 NSE-only instruments:");
    nseOnlyInstruments.slice(0, 10).forEach((item, index) => {
      console.log(`${index + 1}. ${item.symbol} -> ${item.nseKey}`);
    });
    if (nseOnlyInstruments.length > 10) {
      console.log(`... and ${nseOnlyInstruments.length - 10} more`);
    }
  }

  // Save results to files
  const matchingFile = path.join(__dirname, "matching_instruments.json");
  const nseOnlyFile = path.join(__dirname, "nse_only_instruments.json");

  fs.writeFileSync(matchingFile, JSON.stringify(matchingInstruments, null, 2));
  fs.writeFileSync(nseOnlyFile, JSON.stringify(nseOnlyInstruments, null, 2));

  console.log(`\n💾 Results saved to:`);
  console.log(`   - ${matchingFile}`);
  console.log(`   - ${nseOnlyFile}`);

  console.log("\n" + "=".repeat(60));
}

// === Run ===
(async () => {
  try {
    await compareInstruments();
  } catch (error) {
    console.error("An error occurred:", error);
  }
})(); 