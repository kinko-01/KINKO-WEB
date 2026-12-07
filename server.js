// KINKO MULTIBIZ - Render Web Service entry point.
// The API handlers retain their existing Vercel-compatible req/res interface;
// Express provides the HTTP server when deployed to Render.
const express = require('express');
const path = require('path');
const fs = require('fs');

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
  '/api/auth-register': require('./api/auth-register'),
  '/api/auth-config': require('./api/auth-config'),
  '/api/auth-password-reset': require('./api/auth-password-reset'),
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

// Inject reusable public-site partials into HTML pages. The admin area remains separate.
const publicPartials = {
  header: fs.readFileSync(path.join(__dirname, 'partials/header.html'), 'utf8'),
  footer: fs.readFileSync(path.join(__dirname, 'partials/footer.html'), 'utf8'),
  ai: fs.readFileSync(path.join(__dirname, 'partials/ai.html'), 'utf8')
};
app.use(async (req, res, next) => {
  if (req.method !== 'GET' || !(req.path === '/' || /\.html$/i.test(req.path)) || req.path.startsWith('/admin/')) return next();
  const requestedPath = req.path === '/' ? '/index.html' : decodeURIComponent(req.path);
  const requested = path.resolve(__dirname, '.' + requestedPath);
  if (!requested.startsWith(path.resolve(__dirname) + path.sep)) return res.status(404).end();
  try {
    const html = await fs.promises.readFile(requested, 'utf8');
    const rendered = html.replace('<!-- KINKO_HEADER -->', publicPartials.header)
      .replace('<!-- KINKO_FOOTER -->', publicPartials.footer)
      .replace('<!-- KINKO_AI -->', publicPartials.ai)
      .replace('<!-- KINKO_CANONICAL -->', (() => { const base = String(process.env.SITE_URL || process.env.APP_URL || '').replace(/\/$/, ''); return base ? `<link rel="canonical" href="${base}${requestedPath}">` : ''; })());
    res.type('html').set('Cache-Control', 'no-cache').send(rendered);
  } catch (error) { if (error.code === 'ENOENT') return next(); next(error); }
});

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
