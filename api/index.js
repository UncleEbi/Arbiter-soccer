// Vercel serverless entry point.
//
// The Express app is mounted as the whole function; Vercel rewrites every API
// path here (see vercel.json). Importing the app does not start a listener —
// src/index.ts only calls app.listen when it is the main module.
const { app } = require('../dist/index.js');

module.exports = app;
