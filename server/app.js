// Builds the Express app without connecting to the database or listening on a port,
// so the same app can be started by server.js and exercised directly by the tests.
const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');

const authRoutes = require('./routes/auth');
const taskRoutes = require('./routes/tasks');
const { notFound, errorHandler } = require('./middleware/error');

function createApp({ authRateLimitMax = Number(process.env.AUTH_RATE_LIMIT_MAX) || 20 } = {}) {
  const app = express();
  const isProd = process.env.NODE_ENV === 'production';
  const isTest = process.env.NODE_ENV === 'test';

  app.set('trust proxy', 1); // behind Cloud Run / load balancer

  // CSP limits what injected script could do, which matters because the JWT lives in localStorage.
  // Styles allow 'unsafe-inline' only because React sets inline style attributes (progress bar).
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com'],
          imgSrc: ["'self'", 'data:'],
          connectSrc: ["'self'"],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
          upgradeInsecureRequests: null, // would break running the production image over http://localhost
        },
      },
    })
  );

  // CORS is only needed when the frontend is on a different origin. If CLIENT_ORIGIN is unset
  // no CORS headers are sent (same-origin only) instead of reflecting any origin.
  const allowed = (process.env.CLIENT_ORIGIN || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (allowed.length) app.use(cors({ origin: allowed }));

  app.use(express.json({ limit: '10kb' }));
  if (!isProd && !isTest) app.use(morgan('dev'));

  // Brute-force protection on login/register (strict), plus a general limit on the whole API
  app.use('/api', rateLimit({ windowMs: 15 * 60 * 1000, max: isTest ? 10000 : 600, standardHeaders: true, legacyHeaders: false }));
  app.use('/api/auth/login', rateLimit({ windowMs: 15 * 60 * 1000, max: authRateLimitMax, standardHeaders: true, legacyHeaders: false, message: { message: 'Too many attempts, please try again later' } }));
  app.use('/api/auth/register', rateLimit({ windowMs: 15 * 60 * 1000, max: authRateLimitMax, standardHeaders: true, legacyHeaders: false, message: { message: 'Too many attempts, please try again later' } }));

  app.get('/api/health', (req, res) => res.json({ status: 'ok', uptime: process.uptime() }));
  app.use('/api/auth', authRoutes);
  app.use('/api/tasks', taskRoutes);
  app.use('/api', notFound);

  // In production the same Express server serves the built React app (single deployable unit)
  if (isProd) {
    const dist = path.join(__dirname, '..', 'client', 'dist');
    app.use(express.static(dist));
    app.get('*', (req, res) => res.sendFile(path.join(dist, 'index.html')));
  }

  app.use(errorHandler);
  return app;
}

module.exports = createApp;
