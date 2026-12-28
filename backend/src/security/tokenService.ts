import jwt from 'jsonwebtoken';

export interface AuthTokenPayload {
  userId: string;
  email: string;
}

const JWT_ALGORITHM = 'HS256' as const;
const DEFAULT_TOKEN_EXPIRY: jwt.SignOptions['expiresIn'] = '1h';
const DEV_FALLBACK_SECRET = 'dev-only-secret-change-in-production';

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (secret) {
    return secret;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Brak zmiennej środowiskowej JWT_SECRET w trybie produkcyjnym');
  }
  return DEV_FALLBACK_SECRET;
}

export function signAuthToken(
  payload: AuthTokenPayload,
  options?: { expiresIn?: number | jwt.SignOptions['expiresIn'] }
): string {
  return jwt.sign({ userId: payload.userId, email: payload.email }, getJwtSecret(), {
    algorithm: JWT_ALGORITHM,
    expiresIn: options?.expiresIn ?? DEFAULT_TOKEN_EXPIRY,
  });
}

export function verifyAuthToken(token: string): AuthTokenPayload {
  if (!token) {
    throw new Error('Brak tokenu autoryzacji');
  }

  const decoded = jwt.verify(token, getJwtSecret(), {
    algorithms: [JWT_ALGORITHM],
  });

  if (
    typeof decoded !== 'object' ||
    decoded === null ||
    typeof decoded.userId !== 'string' ||
    typeof decoded.email !== 'string' ||
    !decoded.userId ||
    !decoded.email
  ) {
    throw new Error('Nieprawidłowa struktura payloadu tokenu JWT');
  }

  return {
    userId: decoded.userId,
    email: decoded.email,
  };
}
