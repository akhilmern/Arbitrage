/**
 * 🔄 UPSTOX TOKEN REFRESHER
 * 
 * This script helps refresh the Upstox access token for the backtesting scanner.
 * You'll need to get a fresh token from the Upstox developer console.
 */

const fs = require('fs');
const path = require('path');

// Function to update the access token in config
function updateAccessToken(newToken) {
  const configPath = path.join(__dirname, 'config.js');
  
  if (!fs.existsSync(configPath)) {
    console.error('❌ config.js not found!');
    return false;
  }
  
  try {
    let configContent = fs.readFileSync(configPath, 'utf8');
    
    // Replace the ACCESS_TOKEN line
    const tokenRegex = /ACCESS_TOKEN:\s*"[^"]*"/;
    if (tokenRegex.test(configContent)) {
      configContent = configContent.replace(tokenRegex, `ACCESS_TOKEN: "${newToken}"`);
    } else {
      console.error('❌ ACCESS_TOKEN not found in config.js');
      return false;
    }
    
    fs.writeFileSync(configPath, configContent);
    console.log('✅ Access token updated successfully!');
    return true;
    
  } catch (error) {
    console.error('❌ Error updating config:', error.message);
    return false;
  }
}

// Function to validate token format
function validateToken(token) {
  if (!token || typeof token !== 'string') {
    return false;
  }
  
  // Basic JWT format validation (3 parts separated by dots)
  const parts = token.split('.');
  if (parts.length !== 3) {
    return false;
  }
  
  return true;
}

// Function to decode and display token info
function decodeToken(token) {
  try {
    const parts = token.split('.');
    const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString());
    
    console.log('\n📋 TOKEN INFORMATION:');
    console.log('='.repeat(50));
    console.log(`Subject (User ID): ${payload.sub}`);
    console.log(`Issued At: ${new Date(payload.iat * 1000).toLocaleString()}`);
    console.log(`Expires At: ${new Date(payload.exp * 1000).toLocaleString()}`);
    console.log(`Is Multi Client: ${payload.isMultiClient}`);
    console.log(`Is Plus Plan: ${payload.isPlusPlan}`);
    
    const now = Math.floor(Date.now() / 1000);
    const isExpired = payload.exp < now;
    const timeLeft = payload.exp - now;
    
    console.log(`\n⏰ STATUS:`);
    if (isExpired) {
      console.log(`❌ TOKEN EXPIRED ${Math.abs(timeLeft)} seconds ago`);
    } else {
      console.log(`✅ TOKEN VALID - Expires in ${Math.floor(timeLeft / 3600)} hours`);
    }
    
    return { isExpired, timeLeft };
    
  } catch (error) {
    console.error('❌ Error decoding token:', error.message);
    return { isExpired: true, timeLeft: 0 };
  }
}

// Main function
function main() {
  console.log('🔄 UPSTOX TOKEN REFRESHER');
  console.log('='.repeat(50));
  console.log('This script helps you update your Upstox access token.');
  console.log('\n📝 INSTRUCTIONS:');
  console.log('1. Go to https://developer.upstox.com/');
  console.log('2. Log in to your account');
  console.log('3. Navigate to your application');
  console.log('4. Generate a new access token');
  console.log('5. Copy the token and paste it below');
  console.log('\n⚠️  IMPORTANT: Tokens expire after 24 hours');
  console.log('='.repeat(50));
  
  // Check current token
  const configPath = path.join(__dirname, 'config.js');
  if (fs.existsSync(configPath)) {
    try {
      const config = require('./config.js');
      if (config.ACCESS_TOKEN) {
        console.log('\n🔍 CURRENT TOKEN STATUS:');
        decodeToken(config.ACCESS_TOKEN);
      }
    } catch (error) {
      console.log('❌ Could not read current config');
    }
  }
  
  console.log('\n📋 TO GET A NEW TOKEN:');
  console.log('1. Visit: https://developer.upstox.com/');
  console.log('2. Go to "My Apps" → Your App → "Generate Token"');
  console.log('3. Select required permissions (market data, historical data)');
  console.log('4. Copy the generated token');
  console.log('\n💡 TIP: You can also use the Upstox API to refresh tokens programmatically');
  
  console.log('\n' + '='.repeat(50));
  console.log('🔗 USEFUL LINKS:');
  console.log('• Upstox Developer Console: https://developer.upstox.com/');
  console.log('• API Documentation: https://docs.upstox.com/');
  console.log('• Token Management: https://developer.upstox.com/apps');
  console.log('='.repeat(50));
}

// Export functions for use in other scripts
module.exports = {
  updateAccessToken,
  validateToken,
  decodeToken
};

// Run if called directly
if (require.main === module) {
  main();
} 