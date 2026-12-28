import bcrypt from 'bcryptjs';

const DEFAULT_COST_FACTOR = process.env.NODE_ENV === 'test' ? 10 : 12;

export async function hashPassword(password: string, costFactor = DEFAULT_COST_FACTOR): Promise<string> {
  if (!password) {
    throw new Error('Hasło nie może być puste');
  }
  const salt = await bcrypt.genSalt(costFactor);
  return bcrypt.hash(password, salt);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  if (!password || !hash) {
    return false;
  }
  return bcrypt.compare(password, hash);
}
