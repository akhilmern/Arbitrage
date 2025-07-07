const fs = require('fs');
const path = require('path');

// Configuration
const MIN_PRICE = 50.0; // Minimum price threshold in rupees
const NSE_CSV_PATH = path.join(__dirname, 'NSE.csv');
const INPUT_FILE = path.join(__dirname, 'FilteredInstruments.json');
const OUTPUT_FILE = path.join(__dirname, 'FilteredInstruments_Above50.json');

console.log(`🔍 Filtering stocks with price >= ₹${MIN_PRICE}...`);

// Read NSE CSV and create price lookup
function createPriceLookup() {
  console.log('📖 Reading NSE.csv file...');
  
  if (!fs.existsSync(NSE_CSV_PATH)) {
    throw new Error(`NSE.csv file not found at ${NSE_CSV_PATH}`);
  }
  
  const csvContent = fs.readFileSync(NSE_CSV_PATH, 'utf8');
  const lines = csvContent.split('\n');
  
  const priceLookup = {};
  let processedCount = 0;
  
  // Skip header line
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    
    const columns = line.split(',');
    if (columns.length >= 5) {
      const instrumentKey = columns[0];
      const symbol = columns[2];
      const lastPrice = parseFloat(columns[4]);
      
      if (!isNaN(lastPrice) && lastPrice > 0) {
        priceLookup[instrumentKey] = {
          symbol: symbol,
          price: lastPrice
        };
      }
    }
    
    processedCount++;
    if (processedCount % 1000 === 0) {
      console.log(`   Processed ${processedCount} lines...`);
    }
  }
  
  console.log(`✅ Created price lookup for ${Object.keys(priceLookup).length} instruments`);
  return priceLookup;
}

// Filter instruments based on price
function filterInstrumentsByPrice(instruments, priceLookup) {
  console.log(`🔍 Filtering ${instruments.length} instruments...`);
  
  const filtered = [];
  const excluded = [];
  const notFound = [];
  
  instruments.forEach(instrument => {
    const nseKey = instrument.nseKey;
    const symbol = instrument.symbol;
    
    if (priceLookup[nseKey]) {
      const price = priceLookup[nseKey].price;
      
      if (price >= MIN_PRICE) {
        filtered.push(instrument);
      } else {
        excluded.push({
          symbol: symbol,
          price: price,
          reason: `Price ₹${price} < ₹${MIN_PRICE}`
        });
      }
    } else {
      notFound.push({
        symbol: symbol,
        nseKey: nseKey,
        reason: 'Not found in NSE.csv'
      });
    }
  });
  
  console.log(`✅ Filtering results:`);
  console.log(`   📈 Included: ${filtered.length} stocks (price >= ₹${MIN_PRICE})`);
  console.log(`   ❌ Excluded: ${excluded.length} stocks (price < ₹${MIN_PRICE})`);
  console.log(`   🔍 Not found: ${notFound.length} stocks (missing from NSE.csv)`);
  
  // Show some examples of excluded stocks
  if (excluded.length > 0) {
    console.log(`\n📋 Examples of excluded stocks (price < ₹${MIN_PRICE}):`);
    excluded.slice(0, 10).forEach(item => {
      console.log(`   ❌ ${item.symbol}: ₹${item.price} - ${item.reason}`);
    });
    if (excluded.length > 10) {
      console.log(`   ... and ${excluded.length - 10} more`);
    }
  }
  
  // Show some examples of not found stocks
  if (notFound.length > 0) {
    console.log(`\n🔍 Examples of stocks not found in NSE.csv:`);
    notFound.slice(0, 5).forEach(item => {
      console.log(`   ❓ ${item.symbol}: ${item.reason}`);
    });
    if (notFound.length > 5) {
      console.log(`   ... and ${notFound.length - 5} more`);
    }
  }
  
  return {
    filtered: filtered,
    excluded: excluded,
    notFound: notFound
  };
}

// Main execution
try {
  // Read input instruments
  if (!fs.existsSync(INPUT_FILE)) {
    throw new Error(`Input file not found: ${INPUT_FILE}`);
  }
  
  const instruments = JSON.parse(fs.readFileSync(INPUT_FILE, 'utf8'));
  console.log(`📁 Loaded ${instruments.length} instruments from ${INPUT_FILE}`);
  
  // Create price lookup from NSE.csv
  const priceLookup = createPriceLookup();
  
  // Filter instruments
  const results = filterInstrumentsByPrice(instruments, priceLookup);
  
  // Save filtered results
  fs.writeFileSync(OUTPUT_FILE, JSON.stringify(results.filtered, null, 2));
  console.log(`\n💾 Filtered instruments saved to: ${OUTPUT_FILE}`);
  
  // Save detailed report
  const now = new Date();
  const timestamp = now.toTimeString().split(' ')[0].replace(/:/g, '-'); // Format: HH-MM-SS
  const reportFile = path.join(__dirname, `price_filter_report_${timestamp}.json`);
  const report = {
    timestamp: new Date().toISOString(),
    minPrice: MIN_PRICE,
    totalInstruments: instruments.length,
    included: results.filtered.length,
    excluded: results.excluded.length,
    notFound: results.notFound.length,
    excludedStocks: results.excluded,
    notFoundStocks: results.notFound
  };
  
  fs.writeFileSync(reportFile, JSON.stringify(report, null, 2));
  console.log(`📊 Detailed report saved to: ${reportFile}`);
  
  // Summary
  console.log(`\n🎯 SUMMARY:`);
  console.log(`   Original instruments: ${instruments.length}`);
  console.log(`   After price filter (>= ₹${MIN_PRICE}): ${results.filtered.length}`);
  console.log(`   Reduction: ${((1 - results.filtered.length / instruments.length) * 100).toFixed(1)}%`);
  
} catch (error) {
  console.error('❌ Error:', error.message);
  process.exit(1);
} 