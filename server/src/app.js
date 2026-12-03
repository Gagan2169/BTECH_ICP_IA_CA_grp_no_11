const cors = require('cors');
const express = require('express');
const helmet = require('helmet');
const { config } = require('./config/env');
const errorHandler = require('./middleware/errorHandler');
const notFound = require('./middleware/notFound');
const apiRoutes = require('./routes');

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

app.use('/api/v1', apiRoutes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
