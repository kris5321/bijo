import { describe, it, expect } from 'vitest';
import { hashPassword, verifyPassword } from '../../src/security/passwordService.js';

describe('passwordService', () => {
  it('hashuje hasło i nie zwraca tekstu jawnego', async () => {
    const hash = await hashPassword('Bezpieczne1!');
    expect(hash).not.toBe('Bezpieczne1!');
    expect(hash.length).toBeGreaterThan(20);
  });

  it('generuje różne hashe dla tego samego hasła (unikalna sól)', async () => {
    const hash1 = await hashPassword('Bezpieczne1!');
    const hash2 = await hashPassword('Bezpieczne1!');
    expect(hash1).not.toBe(hash2);
  });

  it('poprawnie weryfikuje zgodne i błędne hasło', async () => {
    const hash = await hashPassword('Bezpieczne1!');
    expect(await verifyPassword('Bezpieczne1!', hash)).toBe(true);
    expect(await verifyPassword('ZleHaslo1!', hash)).toBe(false);
  });
});
