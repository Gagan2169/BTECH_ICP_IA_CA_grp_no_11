const { getDatabaseStatus, supportsTransactions } = require('../config/db');

const getHealth = () => ({
  data: {
    status: 'running',
    uptimeSeconds: Math.round(process.uptime()),
  },
  message: 'Munim AI backend is running',
});

/**
 * Database detail lives on its own endpoint so /health stays a cheap liveness
 * probe that never depends on MongoDB.
 */
const getDatabaseHealth = () => {
  const data = {
    ...getDatabaseStatus(),
    transactions: supportsTransactions() ? 'replica-set' : 'compensating-writes',
  };

  const isConnected = data.isConnected;

  return {
    isConnected,
    data,
    message: isConnected
      ? 'Munim AI backend is connected to MongoDB'
      : 'Munim AI backend cannot reach MongoDB',
  };
};

module.exports = { getHealth, getDatabaseHealth };
