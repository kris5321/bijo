export interface ValidationResult {
  valid: boolean;
  error?: string;
}

const MAX_EMAIL_LENGTH = 254;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 128;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const PASSWORD_RULES: Array<{ test: (value: string) => boolean; message: string }> = [
  {
    test: (v) => v.length >= MIN_PASSWORD_LENGTH,
    message: `Hasło musi mieć co najmniej ${MIN_PASSWORD_LENGTH} znaków`,
  },
  {
    test: (v) => v.length <= MAX_PASSWORD_LENGTH,
    message: `Hasło może mieć maksymalnie ${MAX_PASSWORD_LENGTH} znaków`,
  },
  { test: (v) => /[A-Z]/.test(v), message: 'Hasło musi zawierać wielką literę' },
  { test: (v) => /[a-z]/.test(v), message: 'Hasło musi zawierać małą literę' },
  { test: (v) => /\d/.test(v), message: 'Hasło musi zawierać cyfrę' },
  { test: (v) => /[^A-Za-z0-9]/.test(v), message: 'Hasło musi zawierać znak specjalny' },
];

export function validateEmail(rawEmail: string): ValidationResult {
  const email = rawEmail.trim();
  if (!email || email.length > MAX_EMAIL_LENGTH || !EMAIL_PATTERN.test(email)) {
    return { valid: false, error: 'Nieprawidłowy adres email' };
  }
  return { valid: true };
}

export function validatePassword(password: string): ValidationResult {
  if (!password) {
    return { valid: false, error: 'Hasło jest wymagane' };
  }
  for (const rule of PASSWORD_RULES) {
    if (!rule.test(password)) {
      return { valid: false, error: rule.message };
    }
  }
  return { valid: true };
}
