import { Icon } from '../components/Icons';
import { LEGAL_META, LEGAL_UPDATED, PRIVACY, SUPPORT_EMAIL, TERMS, type LegalKind } from '../data/legal';

/** Turns the support email inside a paragraph into a mailto link. */
function withEmail(text: string) {
  const i = text.indexOf(SUPPORT_EMAIL);
  if (i < 0) return text;
  return (
    <>
      {text.slice(0, i)}
      <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>
      {text.slice(i + SUPPORT_EMAIL.length)}
    </>
  );
}

export type { LegalKind };

/**
 * Legal page.
 * - In the app (standalone window at /privacy or /terms) no `onBack` is given,
 *   so the header and footer link back to the CreateForge app.
 * - Inside the phone shell `onBack` closes the overlay.
 */
export function LegalPage({ kind, onBack }: { kind: LegalKind; onBack?: () => void }) {
  const meta = LEGAL_META[kind];
  const sections = kind === 'privacy' ? PRIVACY : TERMS;
  return (
    <div className="legal-page" role="dialog" aria-label={meta.heading}>
      <header className="legal-bar">
        {onBack ? (
          <button className="icon-btn" onClick={onBack} aria-label="Back">
            <Icon name="back" size={19} />
          </button>
        ) : (
          <a className="icon-btn" href="/" aria-label="Back to CreateForge">
            <Icon name="back" size={19} />
          </a>
        )}
        <div className="wordmark">{meta.wordmark}</div>
        <span style={{ width: 42 }} />
      </header>
      <div className="legal-scroll">
        <div className="label">Legal</div>
        <h1 className="display sm" style={{ marginTop: 6 }}>
          {meta.heading}
        </h1>
        <p className="caption" style={{ marginTop: 8 }}>
          Last updated {LEGAL_UPDATED} · CreateForge 1.0
        </p>
        <div className="legal-body">
          {sections.map((s) => (
            <section key={s.heading}>
              <h2 className="h3">{s.heading}</h2>
              {s.body.map((p) => (
                <p key={p.slice(0, 28)}>{withEmail(p)}</p>
              ))}
            </section>
          ))}
        </div>
        {onBack ? (
          <button className="btn primary block" onClick={onBack} style={{ marginTop: 22 }}>
            Back to settings
          </button>
        ) : (
          <a className="btn primary block" href="/" style={{ marginTop: 22, textDecoration: 'none' }}>
            Open CreateForge
          </a>
        )}
      </div>
    </div>
  );
}
