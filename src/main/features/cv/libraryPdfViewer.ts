import { randomUUID } from 'node:crypto';
import { rmSync } from 'node:fs';
import { chmod, lstat, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { OperationError } from '../../infrastructure/ipc/operationError';
import type { MasterFileBytes } from './resumeLibraryRepository';
import { validateResumeFile } from './resumeFileStorage';

/** Original PDFs stay outside the renderer. The OS viewer is outside Electron's sandbox. */
export class LibraryPdfViewer {
  private session: string | null = null;
  private preparing: Promise<string> | null = null;
  private disposed = false;
  private copies = 0;
  constructor(private readonly root: string, private readonly launch: (filename: string) => Promise<string>) {}
  private async inactive(directory: string): Promise<boolean> {
    try {
      const ownerFile = path.join(directory, '.owner');
      const info = await lstat(ownerFile);
      if (!info.isFile() || info.isSymbolicLink() || info.size > 24) return false;
      const owner = await readFile(ownerFile, 'utf8');
      if (!/^[1-9][0-9]{0,9}$/.test(owner)) return false;
      const pid = Number(owner);
      if (!Number.isSafeInteger(pid) || pid > 2147483647) return false;
      try { process.kill(pid, 0); return false; }
      catch (error) { return (error as NodeJS.ErrnoException).code === 'ESRCH'; }
    } catch { return false; }
  }
  private async prepare(): Promise<string> {
    await mkdir(this.root, { recursive: true, mode: 0o700 });
    const root = await lstat(this.root);
    if (!root.isDirectory() || root.isSymbolicLink()) throw new Error('Invalid viewer directory');
    await chmod(this.root, 0o700);
    for (const name of await readdir(this.root)) {
      if (!/^session-[A-Za-z0-9]{6}$/.test(name)) continue;
      const candidate = path.join(this.root, name);
      const info = await lstat(candidate).catch(() => null);
      // Age alone is not enough: never delete copies belonging to a live or unknown process.
      if (info?.isDirectory() && !info.isSymbolicLink() && Date.now() - info.mtimeMs > 24 * 60 * 60 * 1000 && await this.inactive(candidate)) {
        await rm(candidate, { recursive: true, force: true }).catch(() => undefined);
      }
    }
    const directory = await mkdtemp(path.join(this.root, 'session-'));
    try {
      await writeFile(path.join(directory, '.owner'), String(process.pid), { flag: 'wx', mode: 0o600 });
      if (this.disposed) throw new Error('Viewer closed');
      this.session = directory;
      return directory;
    } catch (error) {
      await rm(directory, { recursive: true, force: true }).catch(() => undefined);
      throw error;
    }
  }
  async open(file: MasterFileBytes, allowed: () => boolean): Promise<null> {
    validateResumeFile(file.name, file.bytes);
    if (!/\.pdf$/i.test(file.name)) throw new OperationError('VALIDATION', 'Only saved PDFs can be opened here.');
    if (this.disposed || this.copies >= 32) throw new OperationError('VALIDATION', 'Close and reopen Job Companion to clear its temporary PDF copies before opening more.');
    this.copies += 1;
    let filename: string | undefined;
    try {
      this.preparing ??= this.prepare().catch(error => { this.preparing = null; throw error; });
      const directory = await this.preparing;
      if (this.disposed || !allowed()) throw new Error('Window changed');
      filename = path.join(directory, randomUUID() + '.pdf');
      await writeFile(filename, file.bytes, { flag: 'wx', mode: 0o600 });
      if (this.disposed || !allowed()) throw new Error('Window changed');
      const failure = await this.launch(filename);
      if (failure) throw new Error('Viewer launch failed');
      return null;
    } catch {
      this.copies -= 1;
      if (filename) await rm(filename, { force: true }).catch(() => undefined);
      throw new OperationError('VALIDATION', 'The PDF could not be opened. Check that a default PDF viewer is installed. The saved file is unchanged.');
    }
  }
  dispose(): void {
    this.disposed = true;
    if (this.session) {
      try { rmSync(this.session, { recursive: true, force: true }); } catch { /* Windows viewers may hold locks. Dead-session age cleanup retries on a later open. */ }
    }
  }
}
