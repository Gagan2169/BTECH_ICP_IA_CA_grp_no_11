
const app = require('./app');

const { config } = require('./config/env');

const {
  connectDatabase,
  disconnectDatabase,
  getDatabaseStatus,
  supportsTransactions,
} = require('./config/db');


// --------------------------------------------------
// OPTIONAL WHATSAPP BOT INTEGRATION
// --------------------------------------------------

/**
 * WhatsApp is an optional feature of the backend.
 *
 * It uses whatsapp-web.js and Puppeteer.
 *
 * If these dependencies are missing or the WhatsApp
 * module cannot be loaded, the REST API should still run.
 */

let whatsapp = null;

try {

  // Import the WhatsApp client module.
  whatsapp = require('./bot/wa.client');

} catch (error) {

  // Display a warning without stopping the server.
  console.warn(
    `  ⚠ WhatsApp bot unavailable: ${error.message}`,
  );

}


// --------------------------------------------------
// OPTIONAL AI PROCESSING INTEGRATION
// --------------------------------------------------

/**
 * The AI bridge connects incoming WhatsApp messages
 * to the application's ledger service.
 *
 * It is loaded separately so that an issue in the
 * AI processing pipeline does not prevent the API
 * or WhatsApp client from starting.
 */

let processing = null;

try {

  // Import the WhatsApp processing service.
  processing = require('./services/whatsappProcessing.service');

} catch (error) {

  // Display a warning if the AI bridge cannot load.
  console.warn(
    `  ⚠ AI bridge unavailable: ${error.message}`,
  );

}


// --------------------------------------------------
// START WHATSAPP CLIENT
// --------------------------------------------------

/**
 * Starts the WhatsApp client alongside the REST API.
 *
 * WhatsApp initialization is deliberately not awaited.
 *
 * Puppeteer may take several seconds to start, so
 * the HTTP server should become available immediately.
 */

const startWhatsApp = () => {

  // Do nothing if the WhatsApp module is unavailable.
  if (!whatsapp) {
    return;
  }


  // Check whether automatic WhatsApp startup is enabled.
  if (!config.whatsappAutoStart) {

    console.log(
      '  → WhatsApp disabled (WHATSAPP_AUTO_START=false)',
    );

    return;

  }


  // Log that the WhatsApp client is starting.
  console.log(
    '  ◇ Starting WhatsApp client (QR appears when Puppeteer is ready)...',
  );


  // Start WhatsApp without blocking the HTTP server.
  whatsapp.initializeWhatsApp().catch((error) => {

    console.error(
      `  ✖ WhatsApp init failed: ${error.message}`,
    );

  });

};


// --------------------------------------------------
// HANDLE UNHANDLED PROMISE REJECTIONS
// --------------------------------------------------

/**
 * Puppeteer and whatsapp-web.js can sometimes reject
 * promises internally.
 *
 * For example, an authentication timeout can occur
 * when the phone does not respond.
 *
 * We log these errors so that an unexpected WhatsApp
 * failure does not unnecessarily take down the REST API.
 */

process.on('unhandledRejection', (reason) => {

  // Extract a readable error message.
  const message = reason instanceof Error
    ? reason.message
    : String(reason);


  // Log the rejection while keeping the API running.
  console.error(
    `  ✖ Unhandled promise rejection (API kept running): ${message}`,
  );

});


// --------------------------------------------------
// START MAIN SERVER
// --------------------------------------------------

/**
 * Starts the complete Munim AI backend.
 *
 * Startup sequence:
 *
 * 1. Connect to MongoDB.
 * 2. Get database connection information.
 * 3. Register AI processors with the WhatsApp client.
 * 4. Start the Express HTTP server.
 * 5. Display server information.
 * 6. Start WhatsApp if automatic startup is enabled.
 */

const startServer = async () => {


  // ----------------------------------------------
  // STEP 1: CONNECT TO DATABASE
  // ----------------------------------------------

  /**
   * Establish the MongoDB connection before
   * starting the HTTP server.
   */

  await connectDatabase();


  // Retrieve the current database connection status.
  const {
    isConnected,
    database,
  } = getDatabaseStatus();


  // ----------------------------------------------
  // STEP 2: REGISTER AI PROCESSORS
  // ----------------------------------------------

  /**
   * Connect the AI processing service to WhatsApp.
   *
   * This must happen before WhatsApp starts receiving
   * messages so that incoming messages can be handled
   * by the correct text and voice processors.
   */

  if (whatsapp && processing) {

    // Create and register the text and voice processors.
    whatsapp.configureProcessors(
      processing.createWhatsAppProcessors(),
    );


    console.log(
      '  → Bot      AI bridge wired (text + voice → ledger)',
    );

  }


  // ----------------------------------------------
  // STEP 3: START EXPRESS HTTP SERVER
  // ----------------------------------------------

  /**
   * Start listening for incoming HTTP requests
   * on the port configured in the environment.
   */

  const server = app.listen(
    config.port,
    () => {


      // ------------------------------------------
      // SERVER STARTUP INFORMATION
      // ------------------------------------------

      console.log('');

      console.log('  Munim AI backend');


      // API base URL.
      console.log(
        `  → API      http://localhost:${config.port}/api/v1`,
      );


      // Health-check endpoint.
      console.log(
        `  → Health   http://localhost:${config.port}/api/v1/health`,
      );


      // MongoDB connection status.
      console.log(
        `  → Database ${isConnected ? `connected (${database})` : 'not connected'}`,
      );


      // Display the ledger transaction strategy.
      console.log(
        `  → Ledger   ${
          supportsTransactions()
            ? 'MongoDB transactions (replica set)'
            : 'compensating writes (standalone mongod)'
        }`,
      );


      // Current application environment.
      console.log(
        `  → Mode     ${config.nodeEnv}`,
      );


      console.log('');


      // ------------------------------------------
      // STEP 4: START WHATSAPP
      // ------------------------------------------

      /**
       * Start WhatsApp after the HTTP server
       * has successfully started listening.
       */

      startWhatsApp();

    },
  );


  // ----------------------------------------------
  // HANDLE HTTP SERVER ERRORS
  // ----------------------------------------------

  /**
   * Listen for errors generated by the HTTP server.
   *
   * A common example is EADDRINUSE, which occurs
   * when another process is already using the port.
   */

  server.on('error', (error) => {


    // Handle the port-already-in-use error.
    if (error.code === 'EADDRINUSE') {

      console.error(
        `\n  ✖ Port ${config.port} is already in use. Stop the other process or change PORT in server/.env.\n`,
      );

    } else {

      // Handle other server errors.
      console.error(
        `\n  ✖ Server error: ${error.message}\n`,
      );

    }


    // Exit the process when the server cannot operate.
    process.exit(1);

  });


  // ----------------------------------------------
  // GRACEFUL SERVER SHUTDOWN
  // ----------------------------------------------

  /**
   * Handles application shutdown signals.
   *
   * Shutdown sequence:
   *
   * 1. Stop accepting new HTTP connections.
   * 2. Close the WhatsApp client.
   * 3. Disconnect from MongoDB.
   * 4. Exit the Node.js process.
   */

  const shutdown = (signal) => {

    console.log(
      `\n  ${signal} received. Shutting down...`,
    );


    // Stop the HTTP server gracefully.
    server.close(async () => {


      // Close WhatsApp if the module is available.
      if (whatsapp) {

        await whatsapp.shutdownWhatsApp();

      }


      // Disconnect from MongoDB.
      await disconnectDatabase();


      // Exit after cleanup is complete.
      process.exit(0);

    });

  };


  // ----------------------------------------------
  // REGISTER SHUTDOWN SIGNAL LISTENERS
  // ----------------------------------------------

  /**
   * SIGINT:
   * Usually received when the user presses Ctrl + C.
   *
   * SIGTERM:
   * Usually received when the operating system
   * or deployment environment requests termination.
   */

  process.on('SIGINT', () => {

    shutdown('SIGINT');

  });


  process.on('SIGTERM', () => {

    shutdown('SIGTERM');

  });

};


// --------------------------------------------------
// START APPLICATION
// --------------------------------------------------

/**
 * Execute the server startup function.
 */

startServer();
