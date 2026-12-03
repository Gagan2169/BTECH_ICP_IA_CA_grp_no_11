
const cors = require('cors');
const express = require('express');
const helmet = require('helmet');

const { config } = require('./config/env');

const errorHandler = require('./middleware/errorHandler');
const notFound = require('./middleware/notFound');

const apiRoutes = require('./routes');


// --------------------------------------------------
// OPTIONAL WHATSAPP ROUTES
// --------------------------------------------------

/**
 * WhatsApp uses whatsapp-web.js, which depends on Puppeteer.
 *
 * Puppeteer is a heavy optional dependency.
 *
 * If WhatsApp dependencies are unavailable, the main
 * REST API should still start and serve other endpoints.
 */

let whatsappRoutes = null;

try {

  // Import WhatsApp administrative routes.
  whatsappRoutes = require('./bot/whatsapp.routes');

} catch (error) {

  // Log a warning without stopping the application.
  console.warn(
    `  ⚠ WhatsApp routes unavailable: ${error.message}`,
  );

}


// --------------------------------------------------
// EXPRESS APPLICATION INITIALIZATION
// --------------------------------------------------

/**
 * Create the main Express application.
 *
 * All middleware and API routes are registered
 * on this application.
 */

const app = express();


// --------------------------------------------------
// CORS CONFIGURATION
// --------------------------------------------------

/**
 * Define the origins allowed to access the backend.
 *
 * The dashboard runs:
 * - Through the Vite development server during development.
 * - From the same origin when the production build is served.
 *
 * The configured client URL and local development URLs
 * are allowed to make requests to the backend.
 */

const allowedOrigins = [
  config.clientUrl,
  'http://localhost:5173',
  'http://127.0.0.1:5173',
];

const isLocalDevelopmentOrigin = (origin) => {
  if (config.isProduction) return false;

  try {
    const url = new URL(origin);
    const isLoopback = ['localhost', '127.0.0.1'].includes(url.hostname);
    const port = Number(url.port);
    return url.protocol === 'http:' && isLoopback && port >= 5173 && port <= 5199;
  } catch {
    return false;
  }
};


// --------------------------------------------------
// SECURITY MIDDLEWARE
// --------------------------------------------------

/**
 * Disable the X-Powered-By response header.
 *
 * This prevents Express from unnecessarily exposing
 * information about the server technology.
 */

app.disable('x-powered-by');


/**
 * Helmet adds security-related HTTP headers
 * to Express responses.
 */

app.use(helmet());


// --------------------------------------------------
// ENABLE CORS
// --------------------------------------------------

/**
 * Configure Cross-Origin Resource Sharing.
 *
 * Only requests from allowed origins are accepted.
 *
 * Requests without an origin are also allowed.
 * These commonly include:
 * - curl
 * - Postman
 * - Server-to-server requests
 */

app.use(
  cors({

    origin: (origin, callback) => {

      // Allow requests that do not provide an origin.
      if (!origin) {
        return callback(null, true);
      }

      // Allow requests from configured frontend origins.
      if (allowedOrigins.includes(origin) || isLocalDevelopmentOrigin(origin)) {
        return callback(null, true);
      }

      // Reject requests from unauthorized origins.
      return callback(
        new Error(`Origin ${origin} is not allowed by CORS`),
      );

    },

    // Allow credentials such as cookies in cross-origin requests.
    credentials: true,

  }),
);


// --------------------------------------------------
// REQUEST BODY PARSING
// --------------------------------------------------

/**
 * Parse incoming JSON request bodies.
 *
 * The maximum JSON payload size is limited to 1 MB.
 */

app.use(
  express.json({
    limit: '1mb',
  }),
);


/**
 * Parse URL-encoded request bodies.
 *
 * extended: true allows rich objects and arrays
 * to be represented in URL-encoded data.
 */

app.use(
  express.urlencoded({
    extended: true,
  }),
);


// --------------------------------------------------
// DEVELOPMENT REQUEST LOGGER
// --------------------------------------------------

/**
 * Enable a simple request logger during development.
 *
 * It records:
 * - HTTP method
 * - Requested URL
 * - Response status code
 * - Request processing time
 *
 * This helps the development team monitor API traffic.
 *
 * The logger is disabled in production.
 */

if (!config.isProduction) {

  app.use((req, res, next) => {

    // Store the request start time.
    const startedAt = Date.now();


    // Listen for the response finish event.
    res.on('finish', () => {

      // Calculate how long the request took.
      const duration = Date.now() - startedAt;

      console.log(
        `  ${req.method} ${req.originalUrl} → ${res.statusCode} (${duration}ms)`,
      );

    });


    // Continue to the next middleware.
    next();

  });

}


// --------------------------------------------------
// ROOT API ENDPOINT
// --------------------------------------------------

/**
 * GET /
 *
 * Returns basic information about the backend service.
 *
 * This endpoint can be used to verify that
 * the Express server is running.
 */

app.get('/', (req, res) => {

  return res.json({

    success: true,

    data: {

      service: 'Munim AI backend',

      api: '/api/v1',

      health: '/api/v1/health',

    },

    message: 'Success',

  });

});


// --------------------------------------------------
// WHATSAPP ROUTES
// --------------------------------------------------

/**
 * Register WhatsApp administrative routes.
 *
 * These routes are mounted before the main API router.
 *
 * This ensures that WhatsApp endpoints are available
 * under /api/v1/whatsapp when the optional module loads.
 *
 * If WhatsApp dependencies are unavailable,
 * the remaining REST API continues working.
 */

if (whatsappRoutes) {

  app.use(
    '/api/v1/whatsapp',
    whatsappRoutes,
  );

}


// --------------------------------------------------
// MAIN API ROUTES
// --------------------------------------------------

/**
 * Register the main application API routes.
 *
 * All routes defined inside the routes module
 * are accessible under /api/v1.
 */

app.use(
  '/api/v1',
  apiRoutes,
);


// --------------------------------------------------
// NOT FOUND MIDDLEWARE
// --------------------------------------------------

/**
 * Handle requests that do not match any registered route.
 *
 * This middleware is registered after all API routes
 * so it only handles unmatched requests.
 */

app.use(notFound);


// --------------------------------------------------
// GLOBAL ERROR HANDLER
// --------------------------------------------------

/**
 * Handle errors thrown by routes and middleware.
 *
 * This is registered last so errors can be processed
 * centrally and returned in a consistent API format.
 */

app.use(errorHandler);


// --------------------------------------------------
// MODULE EXPORT
// --------------------------------------------------

/**
 * Export the configured Express application.
 *
 * The server entry point can import this application
 * and start listening on the configured port.
 */

module.exports = app;
