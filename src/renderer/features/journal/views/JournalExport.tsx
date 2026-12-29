import { useState, type JSX } from 'react';
import { reflectionFields, talkingFields, type ExportPreview } from '../../../../shared/contracts/journal';
import { Modal } from '../../../components/ui/Modal';
import { journalClient } from '../journalClient';

export function JournalExport({ preview, onClose, onNotice, onBusyChange }: { preview: ExportPreview; onClose: () => void; onNotice: (message: string) => void; onBusyChange: (busy: boolean) => void }): JSX.Element {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [used, setUsed] = useState(false);
  const input = preview.review.input;
  async function exportPdf(): Promise<void> {
    if (pending || used) return;
    setPending(true);
    onBusyChange(true);
    setError('');
    setUsed(true);
    try {
      const result = await journalClient.exportPdf({ token: preview.token });
      if (!result.ok) { setError(result.message + ' Close this dialog and open a fresh preview to retry.'); return; }
      onNotice(result.data.canceled ? 'PDF export canceled. No journal record was changed.' : result.data.cleanupWarning ?? 'PDF exported to your selected file.');
      onClose();
    } catch { setError('Could not confirm PDF export. Check your selected destination before retrying with a fresh preview. Your saved summary is unchanged.'); }
    finally { setPending(false); onBusyChange(false); }
  }
  return <Modal title="Export PDF preview" onCancel={() => { if (!pending) onClose(); }}>
    {input && <div className="journal-prose">
      <h3>Job Companion · Work Journal</h3><p>Year-end summary · {input.from} – {input.to}</p>
      <p>{[input.currentRole, input.targetRole].filter(role => role.trim()).join(' → ')}</p>
      <p>Show: {preview.filterLabel} · {preview.included.length} included · {preview.excluded} excluded</p>
      <h3>Top achievements</h3>{preview.included.map((item, index) => <section key={item.id}>
        <h4>Achievement {index + 1}</h4><p>{item.date} · {item.position?.title ?? 'Unassigned'} · Manual entry</p>
        <p><strong>Achievement: </strong>{item.achievement}</p>{item.impact && <p><strong>Impact and proof: </strong>{item.impact}</p>}{item.skill && <p><strong>Next-level skill: </strong>{item.skill}</p>}
      </section>)}
      <h3>Promotion readiness &amp; reflections — review-wide</h3>{reflectionFields.map(([key, label]) => input.reflections[key] && <p key={key}><strong>{label}: </strong>{input.reflections[key]}</p>)}
      <h3>Meeting talking points — review-wide</h3>{talkingFields.map(([key, label]) => input.talking[key] && <p key={key}><strong>{label}: </strong>{input.talking[key]}</p>)}
    </div>}
    <p>Choose a .pdf filename. Replacing an existing PDF requires confirmation and a fresh destination check. Do not modify the destination during export. Reflections and talking points are review-wide even when achievements are filtered.</p>
    {error && <p role="alert" className="journal-required">{error}</p>}
    <div className="actions"><button type="button" className="secondary" disabled={pending} onClick={onClose}>Cancel</button>
      <button type="button" disabled={pending || used} onClick={() => { void exportPdf(); }}>{pending ? 'Exporting…' : 'Choose PDF destination'}</button></div>
  </Modal>;
}
