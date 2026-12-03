const cors = require('cors');
const express = require('express');
const helmet = require('helmet');
const { config } = require('./config/env');
const errorHandler = require('./middleware/errorHandler');
const notFound = require('./middleware/notFound');
const apiRoutes = require('./routes');

// WhatsApp pulls in Puppeteer, which is a heavy optional dependency. If it is
// missing, the REST API must still boot and serve everything else.
let whatsappRoutes = null;
try {
  whatsappRoutes = require('./bot/whatsapp.routes');
} catch (error) {
  console.warn(`  ⚠ WhatsApp routes unavailable: ${error.message}`);
}

const app = express();

// The dashboard is served from Vite in development and from the same origin
// once built, so both are allowed.
const allowedOrigins = [config.clientUrl, 'http://localhost:5173', 'http://127.0.0.1:5173'];

app.disable('x-powered-by');
app.use(helmet());
app.use(
  cors({
    origin: (origin, callback) => {
      // No origin means curl, Postman, or a server-to-server call.
      if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
      return callback(new Error(`Origin ${origin} is not allowed by CORS`));
    },
    credentials: true,
  }),
);
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

// Minimal request log so the team can watch traffic during development.
if (!config.isProduction) {
  app.use((req, res, next) => {
    const startedAt = Date.now();
    res.on('finish', () => {
      console.log(
        `  ${req.method} ${req.originalUrl} → ${res.statusCode} (${Date.now() - startedAt}ms)`,
      );
    });
    next();
  });
}

app.get('/', (req, res) =>
  res.json({
    success: true,
    data: {
      service: 'Munim AI backend',
      api: '/api/v1',
      health: '/api/v1/health',
    },
    message: 'Success',
  }),
);

// Mounted before the main router so /whatsapp never depends on route order.
if (whatsappRoutes) {
  app.use('/api/v1/whatsapp', whatsappRoutes);
}

app.use('/api/v1', apiRoutes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
