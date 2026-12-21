import type { JSX } from 'react';
import './demo.css';

interface DemoBannerProps {
  enabled: boolean;
}

export function DemoBanner({ enabled }: DemoBannerProps): JSX.Element | null {
  if (!enabled) return null;
  return (
    <div className="demo-banner" role="status">
      <strong>Demo data</strong>
      <span>Isolated from your real applications and resume. Changes stay in this demo profile.</span>
      <span>Close this window and start normally to return to your real data.</span>
    </div>
  );
}
