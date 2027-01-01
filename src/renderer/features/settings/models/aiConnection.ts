import type { AiSnapshot } from '../../../../shared/contracts/aiSettings';

export function isAiConnectionReady(snapshot: AiSnapshot | null | undefined): boolean {
  if (!snapshot || snapshot.demoMode) return false;

  const active = snapshot.configurations.find((configuration) => configuration.id === snapshot.activeId);
  if (!active?.model) return false;

  if (active.kind === 'cloud') {
    return snapshot.protectionAvailable && Boolean(snapshot.credentials[active.id]);
  }

  return !active.requiresToken || Boolean(snapshot.credentials[active.id]);
}
