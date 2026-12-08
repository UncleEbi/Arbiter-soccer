// Vercel serverless entry point.
//
// The Express app is mounted as the whole function; vercel.json rewrites the API
// prefixes here. Importing the app does not start a listener — src/index.ts only
// calls app.listen when it is the main module.
const express = require('express');
const { app } = require('../dist/index.js');

// Vercel forwards the original request path, so the app's routes (/health,
// /matches/...) match directly. Some rewrite setups deliver the destination
// path instead, so normalise a leading /api prefix first. /api/feed is a real
// route prefix in the app and must not be stripped.
//
// The real app is mounted underneath this wrapper so the normalisation runs
// before any route matching.
const handler = express();
handler.use((req, res, next) => {
  if (req.url.startsWith('/api/') && !req.url.startsWith('/api/feed')) {
    req.url = req.url.slice(4);
  }
  next();
});
handler.use(app);

module.exports = handler;
