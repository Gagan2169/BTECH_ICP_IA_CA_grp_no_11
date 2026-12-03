const path = require('node:path');
const dotenv = require('dotenv');

// Load server/.env no matter which directory the process was started from.
dotenv.config({ path: path.resolve(__dirname, '../../.env'), quiet: true });

const DEFAULTS = {
  port: 5000,
  clientUrl: 'http://localhost:5173',
  jwtExpiresIn: '7d',
  ollamaUrl: 'http://localhost:11434',
  ollamaModel: 'qwen2.5:3b',
};

const read = (key, fallback) => {
  const value = process.env[key];
  return value === undefined || value === '' ? fallback : value;
};

const fail = (message) => {
  console.error(`\n  ✖ ${message}\n`);
  process.exit(1);
};

const mongoUri = read('MONGO_URI');
if (!mongoUri) {
  fail(
    'MONGO_URI is missing. Copy server/.env.example to server/.env and set it, e.g. mongodb://127.0.0.1:27017/munim',
  );
}

const jwtSecret = read('JWT_SECRET');
if (!jwtSecret || jwtSecret === 'replace_with_secure_secret') {
  fail('JWT_SECRET is missing or still the placeholder. Put a long random string in server/.env');
}

const port = Number(read('PORT', DEFAULTS.port));
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  fail(`PORT "${process.env.PORT}" is not a number between 1 and 65535.`);
}

const config = Object.freeze({
  nodeEnv: read('NODE_ENV', 'development'),
  isProduction: read('NODE_ENV', 'development') === 'production',
  port,
  mongoUri,
  jwtSecret,
  jwtExpiresIn: read('JWT_EXPIRES_IN', DEFAULTS.jwtExpiresIn),
  clientUrl: read('CLIENT_URL', DEFAULTS.clientUrl),
  ollamaUrl: read('OLLAMA_URL', DEFAULTS.ollamaUrl),
  ollamaModel: read('OLLAMA_MODEL', DEFAULTS.ollamaModel),
});

module.exports = { config };
module.exports.config = config;
