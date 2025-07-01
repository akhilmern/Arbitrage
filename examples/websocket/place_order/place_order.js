// Import required modules
var UpstoxClient = require("upstox-js-sdk");

// Initialize the Upstox client and set the OAuth2 access token
let defaultClient = UpstoxClient.ApiClient.instance;
let apiVersion = "2.0";
let OAUTH2 = defaultClient.authentications["OAUTH2"];
OAUTH2.accessToken = "eyJ0eXAiOiJKV1QiLCJrZXlfaWQiOiJza192MS4wIiwiYWxnIjoiSFMyNTYifQ.eyJzdWIiOiIzUUM4REsiLCJqdGkiOiI2ODYyMDNlNjFkZDVkYzRiZGY2YzkwZjQiLCJpc011bHRpQ2xpZW50IjpmYWxzZSwiaXNQbHVzUGxhbiI6ZmFsc2UsImlhdCI6MTc1MTI1Mzk5MCwiaXNzIjoidWRhcGktZ2F0ZXdheS1zZXJ2aWNlIiwiZXhwIjoxNzUxMzIwODAwfQ.pVA9wjGbHsD6CEJL82hdMyNHA7yloJWXM08VKI1tHWc"; // Replace with your actual token

// Function to place an order
const buyOrder = async () => {
  let apiInstance = new UpstoxClient.OrderApi();

  // let orderRequest = new UpstoxClient.PlaceOrderRequest();
  // orderRequest.quantity = 1;
  // orderRequest.product = "D"; // e.g., "D" for Delivery
  // orderRequest.validity = "DAY";
  // orderRequest.price = 0; // For market order
  // orderRequest.tag = "test";
  // orderRequest.instrument_token = "NSE_EQ|INE528G01035"; // Replace with your instrument
  // orderRequest.order_type = "MARKET";
  // orderRequest.transaction_type = "BUY";
  // orderRequest.disclosed_quantity = 0;
  // orderRequest.trigger_price = 0;
  // orderRequest.is_amo = false;

  // apiInstance.placeOrder(apiVersion, orderRequest, (error, data, response) => {
  //   if (error) {
  //     console.error("Error placing order:", error);
  //   } else {
  //     console.log("Order placed successfully:", data);
  //   }
  // });

  let body = new UpstoxClient.PlaceOrderRequest(
    1,
    UpstoxClient.PlaceOrderRequest.ProductEnum.D,
    UpstoxClient.PlaceOrderRequest.ValidityEnum.DAY,
    0.0,
    "NSE_EQ|INE528G01035",
    UpstoxClient.PlaceOrderRequest.OrderTypeEnum.MARKET,
    UpstoxClient.PlaceOrderRequest.TransactionTypeEnum.BUY,
    0,
    0.0,
    false
  ); 

  let apiVersion = "2.0"; 

  apiInstance.placeOrder(body, apiVersion, (error, data, response) => {
    if (error) {
      console.error(error.response.text);
    } else {
      console.log('API called successfully. Returned data: ' + data);
    }
  });

};


const sellOrder = async () => {
  let apiInstance = new UpstoxClient.OrderApi();

  let body = new UpstoxClient.PlaceOrderRequest(
    1,
    UpstoxClient.PlaceOrderRequest.ProductEnum.D,
    UpstoxClient.PlaceOrderRequest.ValidityEnum.DAY,
    0.0,
    "BSE_EQ|INE528G01035",
    UpstoxClient.PlaceOrderRequest.OrderTypeEnum.MARKET,
    UpstoxClient.PlaceOrderRequest.TransactionTypeEnum.SELL,
    0,
    0.0,
    false
  ); 

  let apiVersion = "2.0"; 

  apiInstance.placeOrder(body, apiVersion, (error, data, response) => {
    if (error) {
      console.error(error.response.text);
    } else {
      console.log('API called successfully. Returned data: ' + data);
    }
  });

};
// Execute the placeOrder function
(async () => {
  try {
    await buyOrder();
    await sellOrder();
  } catch (error) {
    console.error("An error occurred:", error);
  }
})(); 