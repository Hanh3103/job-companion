export type StartupStage = 'storage' | 'session' | 'database' | 'services' | 'window' | 'renderer';

const stageLabels: Record<StartupStage, string> = {
  storage: 'configuring local storage',
  session: 'configuring the local session',
  database: 'opening or migrating the local database',
  services: 'initializing application services and handlers',
  window: 'creating the application window',
  renderer: 'loading the application screen',
};

/** Native local-only diagnostic text; no record dumps, stack traces, or telemetry. */
export function describeStartupFailure(error: unknown, stage: StartupStage): string {
  const message = error instanceof Error ? error.message : typeof error === 'string' ? error : 'An unexpected startup error occurred.';
  const normalized = message.replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
  const detail = normalized ? normalized.slice(0, 1200) : 'No error detail was provided.';
  const code = error && typeof error === 'object' && 'code' in error && typeof error.code === 'string'
    && /^[A-Z][A-Z0-9_]{0,63}$/.test(error.code) ? ' [' + error.code + ']' : '';
  return 'Startup failed while ' + stageLabels[stage] + '.\n\n' + detail + code + '\n\nNo database reset was performed.';
}
