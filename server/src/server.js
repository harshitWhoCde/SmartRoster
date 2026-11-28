import app from './app.js';
import { env } from './config/env.js';

const server = app.listen(env.PORT, () => {
  console.log(`Smart Roster Server running in ${env.NODE_ENV} mode on port ${env.PORT}`);
});

const shutdown = (signal) => {
  console.log(`${signal} received. Closing HTTP server gracefully...`);
  server.close(() => {
    process.exit(0);
  });
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
