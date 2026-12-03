const app = require('./app');
const { config } = require('./config/env');
const {
  connectDatabase,
  disconnectDatabase,
  getDatabaseStatus,
  supportsTransactions,
} = require('./config/db');

// The bot is optional: if whatsapp-web.js is missing the REST API still runs.
let whatsapp = null;
try {
  whatsapp = require('./bot/wa.client');
} catch (error) {
  console.warn(`  ⚠ WhatsApp bot unavailable: ${error.message}`);
}

/**
 * Starts WhatsApp alongside the API. Deliberately not awaited: Puppeteer takes
 * seconds to boot and the HTTP server must answer immediately.
 */
const startWhatsApp = () => {
  if (!whatsapp) return;

  if (!config.whatsappAutoStart) {
    console.log('  → WhatsApp disabled (WHATSAPP_AUTO_START=false)');
    return;
  }

  console.log('  ◇ Starting WhatsApp client (QR appears when Puppeteer is ready)...');

  whatsapp.initializeWhatsApp().catch((error) => {
    console.error(`  ✖ WhatsApp init failed: ${error.message}`);
  });
};

const startServer = async () => {
  await connectDatabase();

  const { isConnected, database } = getDatabaseStatus();

  const server = app.listen(config.port, () => {
    console.log('');
    console.log('  Munim AI backend');
    console.log(`  → API      http://localhost:${config.port}/api/v1`);
    console.log(`  → Health   http://localhost:${config.port}/api/v1/health`);
    console.log(`  → Database ${isConnected ? `connected (${database})` : 'not connected'}`);
    console.log(
      `  → Ledger   ${
        supportsTransactions()
          ? 'MongoDB transactions (replica set)'
          : 'compensating writes (standalone mongod)'
      }`,
    );
    console.log(`  → Mode     ${config.nodeEnv}`);
    console.log('');

    startWhatsApp();
  });

  server.on('error', (error) => {
    if (error.code === 'EADDRINUSE') {
      console.error(
        `\n  ✖ Port ${config.port} is already in use. Stop the other process or change PORT in server/.env.\n`,
      );
    } else {
      console.error(`\n  ✖ Server error: ${error.message}\n`);
    }
    process.exit(1);
  });

  const shutdown = (signal) => {
    console.log(`\n  ${signal} received. Shutting down...`);
    server.close(async () => {
      if (whatsapp) await whatsapp.shutdownWhatsApp();
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
};

startServer();
