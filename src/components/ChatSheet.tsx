import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';
import { useStore } from '../lib/store';
import { useToast } from '../lib/toast';
import { Icon } from './Icons';
import { Sheet } from './Sheet';

interface Msg {
  id: string;
  senderId: string;
  body: string;
  createdAt: number;
  mine: boolean;
}

interface ConvInfo {
  id: string;
  workId: string;
  workTitle: string;
  workPrice: number;
  buyerId: string;
  sellerId: string;
  otherId: string;
  otherName: string;
  otherColor: string;
  isBuyer: boolean;
}

interface Props {
  conversationId: string;
  onClose: () => void;
  onMarkPaid?: (orderId: string) => void;
  orderId?: string | null;
  isSeller?: boolean;
}

export function ChatSheet({ conversationId, onClose, orderId, isSeller }: Props) {
  const store = useStore();
  const { toast } = useToast();
  const [conv, setConv] = useState<ConvInfo | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const endRef = useRef<HTMLDivElement>(null);

  async function load() {
    try {
      const r = await api<{ conversation: ConvInfo; messages: Msg[] }>(
        `/api/conversations/${conversationId}`,
      );
      if (r.conversation) setConv(r.conversation);
      setMsgs(r.messages || []);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not load chat.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    const t = setInterval(load, 6000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [msgs.length]);

  async function send() {
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    try {
      const r = await api<{ message: Msg }>(`/api/conversations/${conversationId}/messages`, {
        method: 'POST',
        body: JSON.stringify({ body: text }),
      });
      if (r.message) setMsgs((m) => [...m, r.message]);
      setDraft('');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not send.');
    } finally {
      setSending(false);
    }
  }

  async function markPaid() {
    if (!orderId) return;
    try {
      await api(`/api/orders/${orderId}/mark-paid`, { method: 'POST' });
      toast('Marked as paid. Buyer can now open the work.');
      await store.refresh();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not mark paid.');
    }
  }

  return (
    <Sheet onClose={onClose}>
      <div className="sheet-head">
        <div>
          <h2 className="h2">{conv?.otherName || 'Chat'}</h2>
          <p className="caption" style={{ margin: 0 }}>
            {conv?.workTitle || ''}{conv?.workPrice ? ` · $${(conv.workPrice / 100).toFixed(2)}` : ''}
          </p>
        </div>
        <button className="icon-btn sm plain" onClick={onClose} aria-label="Close">
          <Icon name="close" size={19} />
        </button>
      </div>

      {loading ? (
        <p className="caption" style={{ padding: 16 }}>Loading…</p>
      ) : (
        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '8px 4px',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            minHeight: 200,
            maxHeight: '50vh',
          }}
        >
          {msgs.length === 0 && (
            <p className="caption center" style={{ color: 'var(--faint)', marginTop: 24 }}>
              Say hi and agree on payment details (eSewa, Khalti, bank transfer).
            </p>
          )}
          {msgs.map((m) => (
            <div
              key={m.id}
              style={{
                alignSelf: m.mine ? 'flex-end' : 'flex-start',
                maxWidth: '78%',
                background: m.mine ? 'var(--accent)' : 'var(--card)',
                color: m.mine ? 'var(--accent-ink)' : 'var(--text)',
                padding: '8px 12px',
                borderRadius: 14,
                fontSize: 14,
                lineHeight: 1.4,
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
              }}
            >
              {m.body}
            </div>
          ))}
          <div ref={endRef} />
        </div>
      )}

      <div style={{ display: 'flex', gap: 8, marginTop: 10, alignItems: 'flex-end' }}>
        <textarea
          className="input"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Message…"
          rows={2}
          style={{ flex: 1, resize: 'none' }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
        />
        <button className="btn primary sm" onClick={send} disabled={sending || !draft.trim()}>
          Send
        </button>
      </div>

      {isSeller && orderId && (
        <button className="btn primary block" style={{ marginTop: 10 }} onClick={markPaid}>
          Mark as paid · unlock work for buyer
        </button>
      )}
      <p className="caption center" style={{ marginTop: 8, color: 'var(--faint)' }}>
        Payments happen outside the app. The seller marks the order paid once received.
      </p>
    </Sheet>
  );
}
