// Import required modules
const fs = require("fs");
const path = require("path");

// === CONFIGURATION ===
const MATCHING_FILE = path.join(__dirname, "matching_instruments.json");
const FILTERED_FILE = path.join(__dirname, "filtered_matching_instruments.json");

// === Main Script ===
async function filterMatchingInstruments() {
  console.log("Reading matching instruments file...\n");

  // Read the matching instruments JSON file
  let matchingData = JSON.parse(fs.readFileSync(MATCHING_FILE, "utf8"));
  
  console.log(`Total matching instruments: ${matchingData.length}`);

  // Filter out instruments with two numbers in symbol
  let filteredInstruments = matchingData.filter(item => {
    const hasTwoNumbers = /\d.*\d/.test(item.symbol);
    return !hasTwoNumbers;
  });

  console.log(`Filtered instruments (no two numbers in symbol): ${filteredInstruments.length}`);
  console.log(`Removed instruments: ${matchingData.length - filteredInstruments.length}\n`);

  // Show some examples of what was filtered out
  let removedInstruments = matchingData.filter(item => {
    const hasTwoNumbers = /\d.*\d/.test(item.symbol);
    return hasTwoNumbers;
  });

  if (removedInstruments.length > 0) {
    console.log("Examples of removed instruments (with two numbers in symbol):");
    removedInstruments.slice(0, 5).forEach((item, index) => {
      console.log(`${index + 1}. ${item.symbol} -> ${item.nseKey}`);
    });
    if (removedInstruments.length > 5) {
      console.log(`... and ${removedInstruments.length - 5} more`);
    }
    console.log();
  }

  // Show some examples of kept instruments
  if (filteredInstruments.length > 0) {
    console.log("Examples of kept instruments (equity stocks):");
    filteredInstruments.slice(0, 5).forEach((item, index) => {
      console.log(`${index + 1}. ${item.symbol} -> ${item.nseKey}`);
    });
    if (filteredInstruments.length > 5) {
      console.log(`... and ${filteredInstruments.length - 5} more`);
    }
    console.log();
  }

  // Save filtered results
  fs.writeFileSync(FILTERED_FILE, JSON.stringify(filteredInstruments, null, 2));

  // === Results ===
  console.log("=".repeat(60));
  console.log("=== FILTERING COMPLETE ===");
  console.log("=".repeat(60));
  console.log(`✅ Kept instruments: ${filteredInstruments.length}`);
  console.log(`❌ Removed instruments: ${removedInstruments.length}`);
  console.log(`💾 Filtered results saved to: ${FILTERED_FILE}`);
  console.log("=".repeat(60));
}

// === Run ===
(async () => {
  try {
    await filterMatchingInstruments();
  } catch (error) {
    console.error("An error occurred:", error);
  }
})(); 