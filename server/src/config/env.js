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
  whatsappSessionPath: '.wwebjs_auth',
  whatsappMediaPath: '.wwebjs_media',
};

const SERVER_ROOT = path.resolve(__dirname, '../..');

// Relative WhatsApp paths are resolved against server/ so the process can be
// started from anywhere without scattering session files.
const resolveFromServer = (value) =>
  path.isAbsolute(value) ? value : path.resolve(SERVER_ROOT, value);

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

  // WhatsApp bot (Member 3). Empty owner number = every sender is ignored.
  // Stored as digits only, so "+91 88698 60656" and "918869860656" behave alike.
  whatsappOwnerNumber: read('WHATSAPP_OWNER_NUMBER', '').replace(/\D/g, ''),
  // The one Owner account the bot records to. When unset, processing is allowed
  // only if there is exactly one owner account.
  whatsappOwnerId: read('WHATSAPP_OWNER_ID', ''),
  whatsappSessionPath: resolveFromServer(
    read('WHATSAPP_SESSION_PATH', DEFAULTS.whatsappSessionPath),
  ),
  whatsappMediaPath: resolveFromServer(
    read('WHATSAPP_MEDIA_PATH', DEFAULTS.whatsappMediaPath),
  ),
  // Set WHATSAPP_AUTO_START=false to run the API without launching Puppeteer.
  whatsappAutoStart: read('WHATSAPP_AUTO_START', 'true') !== 'false',
});

module.exports = { config };
module.exports.config = config;
