// Small pieces shared by the Beyond Campus screens.
import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { OpenStatus } from '../../../shared/types';
import { Icon } from '../../ui';

/** Photo cropped to its box (object-fit: cover); a tinted tile when there is none or it fails to load. */
export function PlacePhoto({ src, className, eager, alt = '' }: { src: string | null; className: string; eager?: boolean; alt?: string }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <span className={`${className} beyond-photo beyond-photo--empty`} aria-hidden="true">
        <Icon name="pin" size={28} />
      </span>
    );
  }
  return <img className={`${className} beyond-photo`} src={src} alt={alt} loading={eager ? 'eager' : 'lazy'} onError={() => setFailed(true)} />;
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

/**
 * Photos side by side in a scroll-snap strip: swipe, or use the previous / next buttons.
 * One photo renders as a plain picture with no controls.
 */
export function PhotoGallery({ photos, label, className }: { photos: string[]; label: string; className: string }) {
  const strip = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  if (photos.length <= 1) return <PlacePhoto src={photos[0] ?? null} className={className} />;

  const go = (to: number) => {
    const el = strip.current;
    if (!el) return;
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollTo({ left: to * el.clientWidth, behavior: smooth ? 'smooth' : 'auto' });
  };
  const onScroll = () => {
    const el = strip.current;
    if (el && el.clientWidth > 0) setIndex(Math.min(photos.length - 1, Math.max(0, Math.round(el.scrollLeft / el.clientWidth))));
  };

  return (
    <div className={`${className} beyond-gallery`} role="group" aria-roledescription="carousel" aria-label={label}>
      <div className="beyond-gallery__strip" ref={strip} onScroll={onScroll} tabIndex={0} aria-label={`${label}, photo ${index + 1} of ${photos.length}`}>
        {photos.map((src, i) => (
          <PlacePhoto key={src} src={src} className="beyond-gallery__photo" eager={i === 0} />
        ))}
      </div>
      {index > 0 && (
        <button type="button" className="beyond-gallery__nav beyond-gallery__nav--prev" onClick={() => go(index - 1)} aria-label="Previous photo">
          <Icon name="chevron" size={20} />
        </button>
      )}
      {index < photos.length - 1 && (
        <button type="button" className="beyond-gallery__nav beyond-gallery__nav--next" onClick={() => go(index + 1)} aria-label="Next photo">
          <Icon name="chevron" size={20} />
        </button>
      )}
      <span className="beyond-gallery__count" aria-hidden="true">{index + 1} / {photos.length}</span>
    </div>
  );
}
