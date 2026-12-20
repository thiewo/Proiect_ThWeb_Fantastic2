export class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}


export function positiveInteger(value, label = 'ID') {
  const number = typeof value === 'number' ? value : Number(value);
  if (!Number.isSafeInteger(number) || number < 1) {
    throw new ApiError(400, 'INVALID_INPUT', `${label} trebuie să fie un număr întreg pozitiv.`);
  }
  return number;
}


export function errorHandler(error, req, res, next) {
  const malformed = error.type === 'entity.parse.failed';
  const known = error instanceof ApiError;
  const status = malformed ? 400 : known ? error.status : error.status === 413 ? 413 : 500;
  res.status(status).json({ error: {
    code: malformed ? 'INVALID_JSON' : known ? error.code : status === 413 ? 'BODY_TOO_LARGE' : 'INTERNAL_ERROR',
    message: malformed ? 'Corpul cererii nu este JSON valid.' :
      known ? error.message : 'Operația nu a putut fi efectuată.'
  } });
}
