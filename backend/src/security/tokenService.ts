import jwt from 'jsonwebtoken';

export interface AuthTokenPayload {
  userId: string;
  email: string;
}

const JWT_SECRET = process.env.JWT_SECRET || 'dev-only-secret-change-in-production';

export function signAuthToken(
  payload: AuthTokenPayload,
  options?: { expiresIn?: number | jwt.SignOptions['expiresIn'] }
): string {
  return jwt.sign(payload, JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: options?.expiresIn ?? '1h',
  });
}

export function verifyAuthToken(token: string): AuthTokenPayload {
  const decoded = jwt.verify(token, JWT_SECRET, {
    algorithms: ['HS256'],
  }) as jwt.JwtPayload;

  return {
    userId: String(decoded.userId),
    email: String(decoded.email),
  };
}
