import { describe, it, expect } from 'vitest';
import { validateEmail, validatePassword } from '../../src/security/authValidator.js';

describe('authValidator', () => {
  describe('validateEmail', () => {
    it('akceptuje poprawny adres email', () => {
      expect(validateEmail('jan.kowalski@gmail.com').valid).toBe(true);
    });

    it('odrzuca pusty lub niepoprawny adres email', () => {
      expect(validateEmail('').valid).toBe(false);
      expect(validateEmail('niepoprawny-email').valid).toBe(false);
      expect(validateEmail('test@').valid).toBe(false);
    });
  });

  describe('validatePassword', () => {
    it('akceptuje silne hasło (min 8 znaków, duża litera, mała litera, cyfra, znak specjalny)', () => {
      expect(validatePassword('Bezpieczne1!').valid).toBe(true);
    });

    it('odrzuca zbyt krótkie hasło', () => {
      const result = validatePassword('Ab1!');
      expect(result.valid).toBe(false);
    });

    it('odrzuca hasło bez wielkiej litery, cyfry lub znaku specjalnego', () => {
      expect(validatePassword('tylkomale1!').valid).toBe(false);
      expect(validatePassword('BezCyfry!').valid).toBe(false);
      expect(validatePassword('BezZnaku123').valid).toBe(false);
    });
  });
});
