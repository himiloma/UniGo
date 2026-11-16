// Small pieces shared by the Beyond Campus screens.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { OpenStatus } from '../../../shared/types';
import { Icon } from '../../ui';

/** Photo cropped to its box (object-fit: cover); a tinted tile when there is none or it fails to load. */
export function PlacePhoto({ src, className }: { src: string | null; className: string }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <span className={`${className} beyond-photo beyond-photo--empty`} aria-hidden="true">
        <Icon name="pin" size={28} />
      </span>
    );
  }
  return <img className={`${className} beyond-photo`} src={src} alt="" loading="lazy" onError={() => setFailed(true)} />;
}

/** "Open · closes 10 pm": the first word carries the state (and colour), the rest is detail. */
export function OpenLine({ open }: { open: OpenStatus }) {
  const [state, ...rest] = open.label.split(' · ');
  return (
    <span className="beyond-open">
      <span className={open.isOpen ? 'beyond-open__state is-open' : 'beyond-open__state'}>{state}</span>
      {rest.length > 0 && ` · ${rest.join(' · ')}`}
    </span>
  );
}

/** Back handler: the previous screen when there is one (keeps list filters), else the parent route. */
export function useBack(fallback: string): () => void {
  const navigate = useNavigate();
  return () => {
    if ((window.history.state as { idx?: number } | null)?.idx) navigate(-1);
    else navigate(fallback, { replace: true });
  };
}
