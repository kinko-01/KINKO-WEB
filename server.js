// KINKO MULTIBIZ - Render Web Service entry point.
// The API handlers retain their existing Vercel-compatible req/res interface;
// Express provides the HTTP server when deployed to Render.
const express = require('express');
const path = require('path');

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false, limit: '1mb' }));

const apiHandlers = {
  '/api/admin-data': require('./api/admin-data'),
  '/api/testimonials': require('./api/testimonials'),
  '/api/assistant': require('./api/assistant'),
  '/api/products': require('./api/products'),
  '/api/auth-login': require('./api/auth-login'),
  '/api/requests': require('./api/requests'),
  '/api/track': require('./api/track'),
  '/api/enquiries': require('./api/enquiries'),
};

for (const [route, handler] of Object.entries(apiHandlers)) {
  app.all(route, (req, res, next) => Promise.resolve(handler(req, res)).catch(next));
}

app.get('/health', (_req, res) => res.status(200).json({ status: 'ok' }));

// Never expose server-side source files or the database schema as static assets.
app.use(['/api', '/database'], (_req, res) => res.status(404).json({ error: 'Not found.' }));

// Serve the public website and admin dashboard from the repository root.
app.use(express.static(path.join(__dirname), {
  extensions: ['html'],
  index: 'index.html',
  dotfiles: 'ignore',
  setHeaders(res, filePath) {
    if (filePath.endsWith('sw.js')) res.setHeader('Cache-Control', 'no-cache');
  }
}));

app.use((err, _req, res, _next) => {
  console.error('Unhandled application error:', err && err.message ? err.message : err);
  if (res.headersSent) return;
  res.status(500).json({ error: 'The server encountered an unexpected error. Please try again.' });
});

const port = Number(process.env.PORT) || 10000;
app.listen(port, '0.0.0.0', () => {
  console.log(`KINKO MULTIBIZ server listening on port ${port}`);
});
