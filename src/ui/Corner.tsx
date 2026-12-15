import { useEffect, useRef, useState } from 'react';
import type { Prefs } from '../game/storage';

export function Corner(props: {
  prefs: Prefs;
  reducedPref: 'system' | 'on';
  compact: boolean;
  onPrefs: (p: Prefs) => void;
  onReduced: (v: 'system' | 'on') => void;
  onHowTo: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { prefs } = props;
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('pointerdown', close);
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('pointerdown', close);
      window.removeEventListener('keydown', esc);
    };
  }, [open]);
  const set = (p: Partial<Prefs>) => props.onPrefs({ ...prefs, ...p });
  return (
    <div className={`corner${props.compact ? ' compact' : ''}`} ref={ref}>
      <button
        className="icon-btn"
        onClick={() => set({ muted: !prefs.muted })}
        aria-label={prefs.muted ? 'Unmute sound' : 'Mute sound'}
        aria-pressed={prefs.muted}
        title={prefs.muted ? 'Sound off' : 'Sound on'}
      >
        {prefs.muted ? <SpeakerOff /> : <SpeakerOn />}
      </button>
      <button className="icon-btn" onClick={() => setOpen((o) => !o)} aria-label="Settings" aria-expanded={open} title="Settings">
        <Gear />
      </button>
      {open && (
        <div className="settings" role="dialog" aria-label="Settings">
          <Toggle label="Music & ambience" on={prefs.music} onChange={(v) => set({ music: v, muted: false })} />
          <Toggle label="Sound effects" on={prefs.sfx} onChange={(v) => set({ sfx: v, muted: false })} />
          <Toggle label="Reduce motion" on={props.reducedPref === 'on'} onChange={(v) => props.onReduced(v ? 'on' : 'system')} />
          <Toggle label="High-quality graphics" on={prefs.quality === 'high'} onChange={(v) => set({ quality: v ? 'high' : 'low' })} />
          <button className="link-btn small" onClick={() => { setOpen(false); props.onHowTo(); }}>How to Play</button>
        </div>
      )}
    </div>
  );
}

function Toggle(props: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="toggle">
      <span>{props.label}</span>
      <input type="checkbox" role="switch" checked={props.on} onChange={(e) => props.onChange(e.target.checked)} />
      <span className="track" aria-hidden="true"><span className="thumb" /></span>
    </label>
  );
}

const SpeakerOn = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" /><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="round" /></svg>
);
const SpeakerOff = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" /><path d="M16.5 9.5l5 5m0-5l-5 5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
);
const Gear = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="12" cy="12" r="3.2" stroke="currentColor" strokeWidth="1.6" fill="none" /><path d="M12 2.8v2.4M12 18.8v2.4M4.2 7.5l2.1 1.2M17.7 15.3l2.1 1.2M4.2 16.5l2.1-1.2M17.7 8.7l2.1-1.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /><circle cx="12" cy="12" r="7" stroke="currentColor" strokeWidth="1.6" fill="none" /></svg>
);
