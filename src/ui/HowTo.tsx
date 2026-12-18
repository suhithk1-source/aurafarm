import { useEffect, useRef } from 'react';
import { RANKS } from '../config';

export function HowTo({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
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
          <li>
            Your <b>rank</b> comes from your total correct answers across all four seasons, compared with everyone who
            finished the same Daily Harvest. It’s your percentile among today’s farmers, so a hard day is hard for everyone.
          </li>
          <li>When the harvest ends, your farm transforms to match your rank.</li>
        </ul>
        <table className="howto-ranks" aria-label="Ranks by percentile">
          <tbody>
            {[...RANKS].reverse().map((r) => (
              <tr key={r.level}>
                <th scope="row">{r.name}</th>
                <td>{r.level === 0 ? 'Zero correct' : r.minPercentile === 0 ? 'Below 10th' : r.level === RANKS.length - 1 ? '99th and above' : r.range.replace(' percentile', '')}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="howto-example">
          <span className="ex-label">Example</span>
          <span className="ex-prompt">Name something that has a handle</span>
          <span className="ex-answers">Mug · Suitcase · Frying pan · Door…</span>
        </div>
        <p className="howto-small">
          Small spelling mistakes are corrected automatically, and “mugs” or “a red mug” counts as mug. Duplicate and
          incorrect answers earn nothing, and cost nothing. Equal scores share a rank. Rankings are provisional while
          farmers are still playing and become final when the harvest closes at midnight New York time.
        </p>
        <button ref={ref} className="btn btn-primary" onClick={onClose}>Got it</button>
      </div>
    </div>
  );
}
