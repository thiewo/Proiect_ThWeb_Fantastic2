import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';


export function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  return `${salt}:${scryptSync(password, salt, 64).toString('hex')}`;
}

export function verifyPassword(password, stored) {
  if (typeof password !== 'string' || typeof stored !== 'string') return false;

  const [salt, hash] = stored.split(':');
  if (!salt || !/^[0-9a-fA-F]{128}$/.test(hash)) return false;

  const actual = scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, 'hex');
  return timingSafeEqual(actual, expected);
}

export function tokenHash(token) {
  if (typeof token !== 'string') throw new TypeError('Token-ul trebuie sa fie de format string');
  return createHash('sha256').update(token).digest('hex');
}

export function publicUser(user) {
  return { id: user.id, email: user.email, role: user.role };
}


