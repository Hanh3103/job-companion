export interface DemoOptions {
  enabled: boolean;
  reset: boolean;
  error: string | null;
}

export function readDemoOptions(argv: readonly string[], isPackaged: boolean): DemoOptions {
  const requested = argv.includes('--demo');
  const reset = argv.includes('--reset-demo');
  if (isPackaged && (requested || reset)) {
    return { enabled: false, reset: false, error: 'Demo commands are available only in development builds.' };
  }
  if (reset && !requested) {
    return { enabled: false, reset: false, error: 'Reset requires --demo --reset-demo. Normal data cannot be reset with this command.' };
  }
  return { enabled: requested, reset, error: null };
}
