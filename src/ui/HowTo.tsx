import { useEffect, useRef } from 'react';

export function HowTo({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    ref.current?.focus();
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="howto-title" onClick={(e) => e.stopPropagation()}>
        <h2 id="howto-title">How to Play</h2>
        <ul className="howto-list">
          <li>Play through four seasons — <b>Fall, Winter, Spring, Summer</b> — with 30 seconds each.</li>
          <li>Each season asks a different question.</li>
          <li>List as many correct answers as you can, in any order.</li>
          <li>Every correct answer earns <b>100 aura</b> and grows your farm.</li>
          <li>Every <b>5 correct answers</b> (500 aura) across the four seasons earns a new rank, up to <b>The Chosen One</b> at 40.</li>
        </ul>
        <div className="howto-example">
          <span className="ex-label">Example</span>
          <span className="ex-prompt">Name something that has a handle</span>
          <span className="ex-answers">Mug · Suitcase · Frying pan · Door…</span>
        </div>
        <p className="howto-small">
          Small spelling mistakes are corrected automatically, and “mugs” or “a red mug” counts as mug. Duplicate and
          incorrect answers earn nothing, and cost nothing. Some answers take a moment to check; keep typing while they do. See how much aura you can farm before Summer ends.
        </p>
        <button ref={ref} className="btn btn-primary" onClick={onClose}>Got it</button>
      </div>
    </div>
  );
}
