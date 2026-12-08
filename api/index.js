// Vercel catch-all serverless function.
//
// Every /api/* request lands here automatically, so no rewrites are needed.
// The /api prefix is stripped before the Express app sees the path, matching the
// routes in src/index.ts (/health, /matches/..., etc.). req.url may arrive with
// or without the prefix depending on how the function is mounted, so strip it
// only once. /api/feed is a real route in the app and must be preserved.
const express = require('express');
const { app } = require('../dist/index.js');

const handler = express();
handler.use((req, _res, next) => {
  if (req.url.startsWith('/api/') && !req.url.startsWith('/api/feed')) {
    req.url = req.url.slice(4);
  }
  next();
});
handler.use(app);

module.exports = handler;
