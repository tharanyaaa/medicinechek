import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import path from 'path';
import fs from 'fs';
import { db } from './db.js';
import { seedDatabase } from './seed.js';
import verifyRouter from './routes/verify.js';
import medicinesRouter from './routes/medicines.js';
import reportsRouter from './routes/reports.js';
import recallsRouter from './routes/recalls.js';
import inspectorRouter from './routes/inspector.js';
import aiRouter from './routes/ai.js';

// Auto-seed on very first start so demo works out of the box
seedDatabase({ force: false });

const app = express();
const PORT = Number(process.env.PORT) || 4000;

// Security headers (lightweight without extra dep)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, cb) {
      if (!origin || allowedOrigins.includes(origin) || /^http:\/\/localhost:\d+$/.test(origin)) {
        return cb(null, true);
      }
      return cb(new Error('Origin not allowed by CORS'));
    },
    credentials: true,
  })
);

app.use(express.json({ limit: '5mb' }));

// Rate limit API endpoints
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please slow down and try again shortly.' },
});

const reportLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 45,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Report rate limit reached. Please try again in a few minutes.' },
});

app.use('/api', apiLimiter);

app.get('/api/health', (_req, res) => {
  const counts = {
    medicines: db.prepare('SELECT COUNT(*) AS c FROM medicines').get().c,
    batches: db.prepare('SELECT COUNT(*) AS c FROM batches').get().c,
    recalls: db.prepare('SELECT COUNT(*) AS c FROM recalls').get().c,
    reports: db.prepare('SELECT COUNT(*) AS c FROM reports').get().c,
    scans: db.prepare('SELECT COUNT(*) AS c FROM scans').get().c,
  };
  res.json({
    status: 'ok',
    service: 'MediCheck API',
    geminiEnabled: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()),
    counts,
    time: new Date().toISOString(),
  });
});

app.use('/api/verify', verifyRouter);
app.use('/api/medicines', medicinesRouter);
app.use('/api/reports', reportLimiter, reportsRouter);
app.use('/api/recalls', recallsRouter);
app.use('/api/inspector', inspectorRouter);
app.use('/api/ai', aiRouter);

// Serve built SPA in production if dist/ exists
const distDir = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get(/^(?!\/api).*/, (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

// 404 for unknown API routes
app.use('/api/*', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Central error handler
app.use((err, _req, res, _next) => {
  const status = err.status || (err.message === 'Origin not allowed by CORS' ? 403 : 500);
  if (status >= 500) {
    console.error('[server error]', err);
  }
  res.status(status).json({
    error: status >= 500 ? 'Internal server error.' : err.message,
  });
});

app.listen(PORT, () => {
  console.log(`[medicheck] API server running on http://localhost:${PORT}`);
});
