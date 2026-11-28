export class ApiError extends Error {
  /**
   * @param {number} statusCode
   * @param {string} message
   * @param {Array<object>|object|null} [errors]
   */
  constructor(statusCode, message, errors = null) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.errors = errors;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}
