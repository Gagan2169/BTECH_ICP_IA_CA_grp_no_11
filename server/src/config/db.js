const mongoose = require('mongoose');
const { config } = require('./env');

mongoose.set('strictQuery', true);

const READY_STATE_LABELS = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
  99: 'uninitialized',
};

let hasConnectedOnce = false;
let transactionsSupported = false;

mongoose.connection.on('connected', () => {
  hasConnectedOnce = true;
  console.log(`  ✔ MongoDB connected → ${mongoose.connection.name}`);
});

mongoose.connection.on('disconnected', () => {
  // A first connection failure is reported by connectDatabase() with recovery
  // steps; this warning only helps after we have been connected at least once.
  if (!hasConnectedOnce) return;
  console.warn('  ⚠ MongoDB disconnected. Ledger writes will fail until it reconnects.');
});

mongoose.connection.on('error', (error) => {
  console.error(`  ✖ MongoDB error: ${error.message}`);
});

/**
 * A serialisable snapshot of the connection, used by the health routes.
 */
const getDatabaseStatus = () => {
  const { readyState, name, host, port } = mongoose.connection;

  return {
    state: READY_STATE_LABELS[readyState] || 'unknown',
    readyState,
    isConnected: readyState === 1,
    database: name || null,
    host: host ? `${host}:${port}` : null,
  };
};

/**
 * Multi-document transactions need a replica set or mongos. A default local
 * `mongod` is standalone, so the ledger service falls back to a compensating
 * write path. Detected once, right after connecting.
 */
const detectTransactionSupport = async () => {
  if (mongoose.connection.readyState !== 1) {
    transactionsSupported = false;
    return false;
  }

  try {
    const hello = await mongoose.connection.db.admin().command({ hello: 1 });
    transactionsSupported = Boolean(hello.setName || hello.msg === 'isdbgrid');
  } catch (error) {
    transactionsSupported = false;
    console.warn(`  ⚠ Could not detect replica-set support: ${error.message}`);
  }

  return transactionsSupported;
};

const supportsTransactions = () => transactionsSupported;

const MONGO_HELP = [
  '  MongoDB is not reachable. Fix one of these and restart the server:',
  '    1. Start the service:      net start MongoDB',
  '    2. Or start it manually:   mongod --dbpath "C:\\data\\db"',
  '    3. Check MONGO_URI in server/.env (default: mongodb://127.0.0.1:27017/munim)',
].join('\n');

/**
 * Connects to MongoDB. A failure is logged loudly but does not kill the API,
 * so /health keeps answering and the dashboard can report the outage.
 */
const connectDatabase = async () => {
  try {
    await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 5000 });
    await detectTransactionSupport();
    return getDatabaseStatus();
  } catch (error) {
    console.error(`\n  ✖ MongoDB connection failed: ${error.message}\n${MONGO_HELP}\n`);
    return getDatabaseStatus();
  }
};

const disconnectDatabase = async () => {
  if (mongoose.connection.readyState === 0) return;
  await mongoose.connection.close();
  console.log('  ✔ MongoDB connection closed');
};

module.exports = {
  connectDatabase,
  disconnectDatabase,
  getDatabaseStatus,
  detectTransactionSupport,
  supportsTransactions,
};
