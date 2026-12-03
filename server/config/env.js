// Validates required environment variables once, at startup (fail fast instead of failing on first login).
function validateEnv(env = process.env) {
  const problems = [];
  const isProd = env.NODE_ENV === 'production';

  if (!env.MONGO_URI) problems.push('MONGO_URI is not set');
  if (!env.JWT_SECRET) {
    problems.push('JWT_SECRET is not set');
  } else if (isProd && env.JWT_SECRET.length < 32) {
    problems.push('JWT_SECRET must be at least 32 characters in production');
  }

  if (problems.length) {
    throw new Error(`Invalid environment configuration:\n - ${problems.join('\n - ')}`);
  }
}

module.exports = { validateEnv };
