/**
 * Wraps an async Express route handler so rejected promises are forwarded to next(err).
 * @param {Function} fn
 */
export const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};
