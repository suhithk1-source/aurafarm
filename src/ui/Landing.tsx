import type { RefObject } from 'react';
import { hms, useCountdown } from './util';

export function Landing(props: {
  insetRef: RefObject<HTMLDivElement>;
  leaving: boolean;
  day: number;
  done: boolean;
  resume: string | null;
  streak: number;
  onPlay: () => void;
  onHowTo: () => void;
}) {
  const left = useCountdown();
  return (
    <main className={`landing${props.leaving ? ' leaving' : ''}`}>
      <div className="landing-block" ref={props.insetRef}>
        <h1 className="logo" aria-label="AuraFarm">AuraFarm</h1>
        <div className="landing-sub">Daily Harvest <span className="dim">#{props.day}</span></div>
        <p className="descriptors">
          <span>4 Seasons</span><i aria-hidden="true">|</i>
          <span>30 Seconds Each</span><i aria-hidden="true">|</i>
          <span>List as Many as You Can</span><i aria-hidden="true">|</i>
          <span>Farm Aura</span>
        </p>
        <button className="btn btn-primary" onClick={props.onPlay} disabled={props.leaving} autoFocus>
          {props.done ? 'View Harvest' : props.resume ? `Continue · ${props.resume}` : 'Play'}
        </button>
        {props.done ? (
          <div className="landing-note">Harvest #{props.day} complete · next in {hms(left)}</div>
        ) : (
          <button className="link-btn" onClick={props.onHowTo}>How to Play</button>
        )}
        {props.streak > 1 && <div className="landing-streak">{props.streak}-day streak</div>}
      </div>
    </main>
  );
}
