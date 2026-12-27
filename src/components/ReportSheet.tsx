import { useState } from 'react';
import { useStore } from '../lib/store';
import { useToast } from '../lib/toast';
import { Sheet } from './Sheet';
import { Icon } from './Icons';

export const REPORT_REASONS = [
  'AI-generated content',
  'Stolen or copied work',
  'Sexual or violent content',
  'Hate or harassment',
  'Spam or a scam',
  'Something else',
];

interface Props {
  /** what is being reported, for example "app" or "creation:lanterns" */
  target: string;
  title: string;
  onClose: () => void;
}

export function ReportSheet({ target, title, onClose }: Props) {
  const store = useStore();
  const { toast } = useToast();
  const [reason, setReason] = useState<string | null>(null);
  const [details, setDetails] = useState('');

  return (
    <Sheet onClose={onClose}>
      <div className="sheet-head">
        <h2 className="h2">{title}</h2>
        <button className="icon-btn sm plain" onClick={onClose} aria-label="Close">
          <Icon name="close" size={19} />
        </button>
      </div>
      <p className="muted" style={{ fontSize: 13.5, lineHeight: 1.5, marginBottom: 14 }}>
        Tell us what is wrong. A person will review it.
      </p>
      <div className="report-reasons" role="group" aria-label="Reason">
        {REPORT_REASONS.map((r) => (
          <button
            key={r}
            className={`reason ${reason === r ? 'active' : ''}`}
            onClick={() => setReason(r)}
            aria-pressed={reason === r}
          >
            <span>{r}</span>
            {reason === r && <Icon name="check" size={16} />}
          </button>
        ))}
      </div>
      <label className="field" style={{ marginTop: 14 }}>
        <span>Details (optional)</span>
        <textarea
          className="input"
          value={details}
          onChange={(e) => setDetails(e.target.value)}
          maxLength={400}
          placeholder="Add anything that helps us check it."
        />
      </label>
      <p className="caption" style={{ marginBottom: 12 }}>
        This version saves reports on your device only. Do not include private personal data.
      </p>
      <button
        className="btn primary block"
        disabled={!reason}
        onClick={() => {
          store.submitReport(target, reason ?? 'Something else', details.trim());
          onClose();
          toast('Report saved for review');
        }}
      >
        <Icon name="check" size={17} /> Submit report
      </button>
    </Sheet>
  );
}
