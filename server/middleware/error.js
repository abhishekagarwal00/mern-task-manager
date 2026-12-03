// 404 for unknown API routes
function notFound(req, res) {
  res.status(404).json({ message: 'Route not found' });
}

// Central error handler: converts known errors into clean HTTP responses and never leaks
// internals (stack traces, Mongoose cast details) for unexpected failures.
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  let status = err.status || err.statusCode || 500;
  let message = status < 500 ? err.message : 'Server error';

  if (err.type === 'entity.parse.failed') {
    status = 400;
    message = 'Request body is not valid JSON';
  } else if (err.type === 'entity.too.large') {
    status = 413;
    message = 'Request body is too large';
  } else if (err.name === 'ValidationError') {
    status = 400;
    message = Object.values(err.errors).map((e) => e.message).join(', ');
  } else if (err.name === 'CastError') {
    status = 400;
    message = 'Invalid ID or value format';
  } else if (err.code === 11000) {
    status = 409;
    message = 'That email is already registered';
  }

  if (status >= 500) console.error(err);
  res.status(status).json({ message });
}

module.exports = { notFound, errorHandler };
