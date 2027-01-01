// Central error handling: known {status, code} errors pass through with
// their message; anything else is a generic 500 (details only in server logs,
// never secrets/codes in responses).
export const httpError = (message, status = 400, code) =>
  Object.assign(new Error(message), { status, ...(code ? { code } : {}) });

export const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

export function notFound(_req, res) {
  res.status(404).json({ error: 'Route not found' });
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, _req, res, _next) {
  const status = err.status || (err.name === 'ValidationError' ? 400 : 500);
  if (status >= 500) console.error('[aureve-api]', err);
  res.status(status).json({
    error: status >= 500 ? 'Something went wrong. Please try again.' : err.message,
    ...(err.code ? { code: err.code } : {}),
    ...(err.attemptsLeft !== undefined ? { attemptsLeft: err.attemptsLeft } : {}),
  });
}
