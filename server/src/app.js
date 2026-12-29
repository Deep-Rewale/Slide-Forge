import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import env from './config/env.js';
import apiRoutes from './routes/index.js';
import { apiRateLimiter } from './middleware/rateLimiters.js';
import requestLogger from './middleware/requestLogger.js';
import { notFoundHandler, errorHandler } from './middleware/errorHandler.js';
import ApiError from './utils/ApiError.js';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const clientDistDir = path.resolve(currentDir, '../../client/dist');

const app = express();

app.disable('x-powered-by');
app.set('trust proxy', env.security.proxyIps.length ? env.security.proxyIps : false);
app.use(requestLogger);

app.use(
  helmet({
    // CSP only matters when we serve the built SPA ourselves (production).
    // `style-src` allows 'unsafe-inline' because React sets style attributes.
    contentSecurityPolicy: env.app.isProduction
      ? {
          directives: {
            defaultSrc: ["'self'"],
            scriptSrc: ["'self'"],
            styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
            fontSrc: ["'self'", 'https://fonts.gstatic.com'],
            imgSrc: ["'self'", 'data:', 'blob:', 'https://lh3.googleusercontent.com'],
            connectSrc: ["'self'"],
            objectSrc: ["'none'"],
            frameAncestors: ["'none'"],
            baseUri: ["'self'"],
            formAction: ["'self'"],
          },
        }
      : false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    crossOriginEmbedderPolicy: false,
  }),
);

app.use(
  cors({
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    exposedHeaders: ['Content-Disposition', 'X-Request-Id'],
    origin(originHeader, callback) {
      // Non-browser clients (curl, server-to-server) send no Origin header.
      if (!originHeader) return callback(null, true);
      return callback(null, env.cors.origins.includes(originHeader));
    },
  }),
);

app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.get('Origin');
  const site = req.get('Sec-Fetch-Site');
  if (origin ? !env.cors.origins.includes(origin) : ['same-site', 'cross-site'].includes(site)) {
    return next(ApiError.forbidden('Request origin is not allowed.'));
  }
  return next();
});
app.use('/api', apiRateLimiter);
app.use('/api', express.json({ limit: '1mb' }), express.urlencoded({ extended: false, limit: '1mb' }), cookieParser());
app.use('/api', apiRoutes);

// Serve the built SPA in production and fall back to index.html for client
// routes. API routes are excluded so unknown /api paths still return 404.
if (env.app.isProduction && fs.existsSync(clientDistDir)) {
  app.use(express.static(clientDistDir));
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api')) return next();
    return res.sendFile(path.join(clientDistDir, 'index.html'));
  });
}

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
