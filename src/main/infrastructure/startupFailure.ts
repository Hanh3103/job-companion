export type StartupStage = 'options' | 'profile' | 'session' | 'database' | 'demo-seed' | 'services' | 'window' | 'renderer';
export type DemoResetState = 'not-requested' | 'pending' | 'completed';

const stageLabels: Record<StartupStage, string> = {
  options: 'reading startup options',
  profile: 'validating the isolated Demo profile',
  session: 'configuring the local session',
  database: 'opening or migrating the local database',
  'demo-seed': 'validating or seeding Demo records',
  services: 'initializing application services and handlers',
  window: 'creating the application window',
  renderer: 'loading the application screen',
};

/** Native local-only diagnostic text; no record dumps, stack traces, or telemetry. */
export function describeStartupFailure(error: unknown, stage: StartupStage, demoMode: boolean, reset: DemoResetState): string {
  const message = error instanceof Error ? error.message : typeof error === 'string' ? error : 'An unexpected startup error occurred.';
  const normalized = message.replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
  const detail = normalized ? normalized.slice(0, 1200) : 'No error detail was provided.';
  const code = error && typeof error === 'object' && 'code' in error && typeof error.code === 'string'
    && /^[A-Z][A-Z0-9_]{0,63}$/.test(error.code) ? ' [' + error.code + ']' : '';
  let resetMessage = 'No database reset was performed.';
  if (demoMode) {
    if (reset === 'completed') resetMessage = 'The confirmed Demo reset completed before this startup failure. Normal records are not part of Demo resets.';
    else if (reset === 'pending') resetMessage = 'The confirmed Demo reset did not finish successfully; its outcome is not confirmed. Normal records are not part of Demo resets.';
    else resetMessage = 'No Demo reset was requested. Normal records are not part of Demo resets.';
  }
  return 'Startup failed while ' + stageLabels[stage] + '.\n\n' + detail + code + '\n\n' + resetMessage;
}
