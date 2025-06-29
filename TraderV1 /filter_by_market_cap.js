const fs = require('fs');
const path = require('path');

// Configuration
const TOP_COUNT = 500; // Number of top instruments to select
const NSE_CSV_PATH = path.join(__dirname, 'NSE.csv');
const INPUT_FILE = path.join(__dirname, 'FilteredInstruments_Above50.json');
const OUTPUT_FILE = path.join(__dirname, 'FilteredInstruments_Top500.json');

console.log(`🔍 Filtering top ${TOP_COUNT} instruments by market cap...`);

// Read NSE CSV and create market cap lookup
function createMarketCapLookup() {
  console.log('📖 Reading NSE.csv file...');
  
  if (!fs.existsSync(NSE_CSV_PATH)) {
    throw new Error(`NSE.csv file not found at ${NSE_CSV_PATH}`);
  }
  
  const csvContent = fs.readFileSync(NSE_CSV_PATH, 'utf8');
  const lines = csvContent.split('\n');
  
  const marketCapLookup = {};
  let processed = 0;
  let skipped = 0;
  
  for (let i = 1; i < lines.length; i++) { // Skip header
    const line = lines[i].trim();
    if (!line) continue;
    
    const columns = line.split(',');
    if (columns.length < 9) continue;
    
    const [
      instrumentKey,
      exchangeToken,
      tradingSymbol,
      name,
      lastPrice,
      expiry,
      strike,
      tickSize,
      lotSize,
      instrumentType
    ] = columns;
    
    // Only process equity instruments
    if (instrumentType !== 'EQUITY') continue;
    
    const price = parseFloat(lastPrice);
    const lotSizeNum = parseInt(lotSize);
    
    if (isNaN(price) || isNaN(lotSizeNum) || price <= 0 || lotSizeNum <= 0) {
      skipped++;
      continue;
    }
    
    // Calculate market cap (price * lot size)
    const marketCap = price * lotSizeNum;
    
    // Store by trading symbol for easy lookup
    marketCapLookup[tradingSymbol] = {
      instrumentKey,
      tradingSymbol,
      name,
      price,
      lotSize: lotSizeNum,
      marketCap,
      instrumentType
    };
    
    processed++;
  }
  
  console.log(`✅ Processed ${processed} instruments from NSE.csv`);
  console.log(`⚠️  Skipped ${skipped} invalid entries`);
  
  return marketCapLookup;
}

// Filter instruments by market cap
function filterByMarketCap(instruments, marketCapLookup) {
  console.log('🔍 Calculating market cap for instruments...');
  
  const instrumentsWithMarketCap = [];
  let found = 0;
  let notFound = 0;
  
  instruments.forEach(instrument => {
    const nseData = marketCapLookup[instrument.symbol];
    const bseData = marketCapLookup[instrument.symbol]; // Using same data for BSE
    
    if (nseData && bseData) {
      // Use the higher market cap between NSE and BSE
      const marketCap = Math.max(nseData.marketCap, bseData.marketCap);
      
      instrumentsWithMarketCap.push({
        ...instrument,
        nseMarketCap: nseData.marketCap,
        bseMarketCap: bseData.marketCap,
        marketCap: marketCap,
        nsePrice: nseData.price,
        bsePrice: bseData.price,
        lotSize: nseData.lotSize
      });
      found++;
    } else {
      notFound++;
    }
  });
  
  console.log(`✅ Found market cap data for ${found} instruments`);
  console.log(`❌ No market cap data for ${notFound} instruments`);
  
  // Sort by market cap (highest first)
  instrumentsWithMarketCap.sort((a, b) => b.marketCap - a.marketCap);
  
  // Take top N instruments
  const topInstruments = instrumentsWithMarketCap.slice(0, TOP_COUNT);
  
  console.log(`📊 Top ${TOP_COUNT} instruments by market cap:`);
  console.log(`   Highest: ${topInstruments[0]?.symbol} - ₹${topInstruments[0]?.marketCap?.toLocaleString()}`);
  console.log(`   Lowest: ${topInstruments[topInstruments.length - 1]?.symbol} - ₹${topInstruments[topInstruments.length - 1]?.marketCap?.toLocaleString()}`);
  
  return topInstruments;
}

// Main function
async function main() {
  try {
    // Read input file
    if (!fs.existsSync(INPUT_FILE)) {
      throw new Error(`Input file not found: ${INPUT_FILE}`);
    }
    
    const instruments = JSON.parse(fs.readFileSync(INPUT_FILE, 'utf8'));
    console.log(`📁 Loaded ${instruments.length} instruments from ${INPUT_FILE}\n`);
    
    // Create market cap lookup
    const marketCapLookup = createMarketCapLookup();
    console.log('');
    
    // Filter by market cap
    const topInstruments = filterByMarketCap(instruments, marketCapLookup);
    console.log('');
    
    // Save filtered instruments
    fs.writeFileSync(OUTPUT_FILE, JSON.stringify(topInstruments, null, 2));
    console.log(`💾 Saved top ${TOP_COUNT} instruments to: ${OUTPUT_FILE}`);
    
    // Generate summary report
    const now = new Date();
    const timestamp = now.toTimeString().split(' ')[0].replace(/:/g, '-'); // Format: HH-MM-SS
    const reportFile = path.join(__dirname, `market_cap_filter_report_${timestamp}.json`);
    
    const report = {
      timestamp: now.toISOString(),
      filters: {
        topCount: TOP_COUNT,
        inputFile: INPUT_FILE,
        outputFile: OUTPUT_FILE
      },
      summary: {
        totalInstruments: instruments.length,
        instrumentsWithMarketCap: topInstruments.length,
        highestMarketCap: topInstruments[0]?.marketCap || 0,
        lowestMarketCap: topInstruments[topInstruments.length - 1]?.marketCap || 0,
        averageMarketCap: topInstruments.reduce((sum, inst) => sum + inst.marketCap, 0) / topInstruments.length
      },
      top10ByMarketCap: topInstruments.slice(0, 10).map(inst => ({
        symbol: inst.symbol,
        marketCap: inst.marketCap,
        price: inst.nsePrice,
        lotSize: inst.lotSize,
        nseKey: inst.nseKey,
        bseKey: inst.bseKey
      }))
    };
    
    fs.writeFileSync(reportFile, JSON.stringify(report, null, 2));
    console.log(`📊 Detailed report saved to: ${reportFile}`);
    
    console.log('\n' + '='.repeat(80));
    console.log('✅ MARKET CAP FILTERING COMPLETE');
    console.log('='.repeat(80));
    console.log(`📊 Original instruments: ${instruments.length}`);
    console.log(`📊 Top ${TOP_COUNT} by market cap: ${topInstruments.length}`);
    console.log(`💰 Market cap range: ₹${topInstruments[topInstruments.length - 1]?.marketCap?.toLocaleString()} - ₹${topInstruments[0]?.marketCap?.toLocaleString()}`);
    console.log(`⏰ Completed at: ${now.toLocaleString()}`);
    
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

// Run the script
main(); 