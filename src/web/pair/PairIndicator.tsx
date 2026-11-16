// The "Paired" pill: a slim strip at the top of the phone frame while two devices mirror each
// other, with the way out (Unpair). Marked data-pair-ignore: using it is not mirrored.
import { useEffect, useRef, useState } from 'react';
import { usePair } from './PairProvider';
import './indicator.css';

export function PairIndicator() {
  const { status, peerOnline, leave } = usePair();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);

  if (status !== 'paired') return null;
  return (
    <div className="pair-bar" data-pair-ignore ref={ref}>
      <button type="button" className={`pair-bar__pill${peerOnline ? '' : ' is-away'}`} onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="pair-bar__dot" aria-hidden="true" />
        {peerOnline ? 'Paired' : 'Paired · other device away'}
      </button>
      {open && (
        <div className="pair-bar__menu" role="dialog" aria-label="Paired devices">
          <p>What you do here also happens on the other device.</p>
          <button type="button" className="pair-bar__unpair" onClick={() => void leave()}>Unpair</button>
        </div>
      )}
    </div>
  );
}
