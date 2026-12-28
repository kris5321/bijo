import { describe, it, expect } from 'vitest';
import { signAuthToken, verifyAuthToken } from '../../src/security/tokenService.js';

describe('tokenService', () => {
  it('generuje token JWT i poprawnie odczytuje userId oraz email', () => {
    const token = signAuthToken({ userId: 'user-123', email: 'jan.kowalski@gmail.com' });
    expect(typeof token).toBe('string');
    expect(token.split('.')).toHaveLength(3);

    const payload = verifyAuthToken(token);
    expect(payload.userId).toBe('user-123');
    expect(payload.email).toBe('jan.kowalski@gmail.com');
  });

  it('odrzuca zmodyfikowany lub niepoprawny token', () => {
    const token = signAuthToken({ userId: 'user-123', email: 'jan.kowalski@gmail.com' });
    const tampered = token.slice(0, -4) + 'xxxx';

    expect(() => verifyAuthToken(tampered)).toThrow();
    expect(() => verifyAuthToken('not.a.valid.token')).toThrow();
  });

  it('odrzuca wygasły token', () => {
    const expiredToken = signAuthToken(
      { userId: 'user-123', email: 'jan.kowalski@gmail.com' },
      { expiresIn: -1 }
    );
    expect(() => verifyAuthToken(expiredToken)).toThrow();
  });
});
