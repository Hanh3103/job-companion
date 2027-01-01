import type { JSX } from 'react';
import { Icon } from '../../../components/ui/Icon';
import './aiConnectionBanner.css';

export function AiDisconnectedBanner(): JSX.Element {
  return (
    <div className="ai-disconnected-banner" role="note" aria-label="AI disconnected">
      <Icon name="sparkles" size={18} />
      <div>
        <strong>AI is disconnected</strong>
        <p>No active AI model is ready. Configure and activate a model in Settings to use AI tailoring.</p>
      </div>
    </div>
  );
}
