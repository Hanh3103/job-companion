import { safeStorage } from 'electron';
import type { CloudProtection } from './aiSettingsStorage';
import { AiSettingsError } from './aiSettingsError';

async function withinProtectionDeadline<T>(operation: Promise<T>): Promise<T> {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      operation,
      new Promise<never>((_resolve, reject) => {
        timeout = setTimeout(() => reject(new AiSettingsError('PROTECTION', 'OS key protection is temporarily unavailable. No plaintext fallback was used.')), 5000);
      }),
    ]);
  } finally {
    if (timeout) clearTimeout(timeout);
  }
}

export const electronCloudProtection: CloudProtection = {
  async available() {
    try {
      if (typeof safeStorage.isAsyncEncryptionAvailable !== 'function'
        || typeof safeStorage.encryptStringAsync !== 'function'
        || typeof safeStorage.decryptStringAsync !== 'function') return false;
      // Windows is the supported target. A sync Linux backend flag does not
      // attest the async provider, so Linux remains fail-closed for now.
      if (process.platform === 'linux') return false;
      if (process.platform !== 'win32') return false;
      return await withinProtectionDeadline(safeStorage.isAsyncEncryptionAvailable());
    } catch {
      return false;
    }
  },
  async encrypt(value) {
    if (!await this.available()) throw new AiSettingsError('PROTECTION', 'OS-backed async key protection is unavailable. No cloud key was saved.');
    try {
      const encrypted = await withinProtectionDeadline(safeStorage.encryptStringAsync(value));
      if (!Buffer.isBuffer(encrypted) || encrypted.length === 0) throw new Error('Unsupported result');
      return encrypted.toString('base64');
    } catch {
      throw new AiSettingsError('PROTECTION', 'The cloud key could not be encrypted. Your prior key is unchanged.');
    }
  },
  async decrypt(value) {
    if (!await this.available()) throw new AiSettingsError('PROTECTION', 'OS-backed key protection is unavailable.');
    try {
      const decrypted = await withinProtectionDeadline(safeStorage.decryptStringAsync(Buffer.from(value, 'base64')));
      if (!decrypted || typeof decrypted.result !== 'string' || typeof decrypted.shouldReEncrypt !== 'boolean') throw new Error('Unsupported result');
      if (decrypted.shouldReEncrypt) throw new AiSettingsError('PROTECTION', 'OS key protection changed. Replace the key to save it with current protection.');
      return decrypted.result;
    } catch (error) {
      if (error instanceof AiSettingsError) throw error;
      throw new AiSettingsError('PROTECTION', 'The saved key cannot be opened by this OS account. Replace or delete it.');
    }
  },
};
