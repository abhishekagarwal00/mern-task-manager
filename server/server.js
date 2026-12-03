require('dotenv').config();
const connectDB = require('./config/db');
const { validateEnv } = require('./config/env');
const createApp = require('./app');

try {
  validateEnv();
} catch (err) {
  console.error(err.message);
  process.exit(1);
}

const PORT = process.env.PORT || 5000;
let server;

connectDB()
  .then(() => {
    server = createApp().listen(PORT, () => console.log(`API listening on port ${PORT}`));
  })
  .catch((err) => {
    console.error('Failed to start server:', err.message);
    process.exit(1);
  });

// Cloud Run sends SIGTERM before stopping an instance: finish in-flight requests first.
process.on('SIGTERM', () => {
  console.log('SIGTERM received, shutting down');
  if (server) server.close(() => process.exit(0));
  else process.exit(0);
});
