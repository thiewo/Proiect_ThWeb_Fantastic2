export class AppError extends Error {
  constructor(message, statusCode = 500, code = 'INTERNAL_ERROR', details = null) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function badRequest(message, details = null) {
  return new AppError(message, 400, 'BAD_REQUEST', details);
}

export function unauthorized(message = 'Autentificare necesară.') {
  return new AppError(message, 401, 'UNAUTHORIZED');
}

export function forbidden(message = 'Nu aveți permisiunea pentru această operație.') {
  return new AppError(message, 403, 'FORBIDDEN');
}

export function notFound(message = 'Resursa nu a fost găsită.') {
  return new AppError(message, 404, 'NOT_FOUND');
}

export function conflict(message, code = 'CONFLICT', details = null) {
  return new AppError(message, 409, code, details);
}

export function errorHandler(err, _req, res, _next) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
      },
    });
  }

  if (err?.name === 'SequelizeUniqueConstraintError') {
    return res.status(409).json({
      error: {
        code: 'UNIQUE_CONSTRAINT',
        message: 'Înregistrarea încalcă o constrângere de unicitate (posibil bilet sau rezervare duplicată).',
      },
    });
  }

  if (err?.name === 'SequelizeValidationError') {
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: err.errors.map((e) => e.message).join('; '),
      },
    });
  }

  console.error('Unhandled error:', err);
  return res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'A apărut o eroare internă pe server.',
    },
  });
}
