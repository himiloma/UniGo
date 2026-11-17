import { useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { PlaceDetail } from '../../../shared/types';
import { api } from '../../api';
import { useLiveQuery } from '../../live';
import { useSession } from '../../session';
import { ErrorRetry, Skeleton, SkeletonGroup } from '../../ui';
import { PlacePhoto, Screen, TopBar, useBack } from './bits';
import './beyond-explore.css';
import './beyond-place.css';

/** Photos side by side in a scroll-snap strip with her "1 / 3" pill and arrows; one photo is a plain picture. */
function Carousel({ photos, label }: { photos: string[]; label: string }) {
  const strip = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  if (photos.length <= 1) {
    return (
      <div className="beyond-carousel">
        <PlacePhoto src={photos[0] ?? null} className="beyond-carousel__photo" eager />
      </div>
    );
  }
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
    <div className="beyond-carousel" role="group" aria-roledescription="carousel" aria-label={label}>
      <div className="beyond-carousel__strip" ref={strip} onScroll={onScroll} tabIndex={0} aria-label={`${label}, photo ${index + 1} of ${photos.length}`}>
        {photos.map((src, i) => (
          <PlacePhoto key={src} src={src} className="beyond-carousel__photo" eager={i === 0} />
        ))}
      </div>
      <span className="beyond-carousel__count" aria-hidden="true">{index + 1} / {photos.length}</span>
      {index > 0 && (
        <button type="button" className="beyond-carousel__nav beyond-carousel__nav--prev" onClick={() => go(index - 1)} aria-label="Previous photo">
          <img src="/assets/beyond/prev-photo.svg" alt="" />
        </button>
      )}
      {index < photos.length - 1 && (
        <button type="button" className="beyond-carousel__nav beyond-carousel__nav--next" onClick={() => go(index + 1)} aria-label="Next photo">
          <img src="/assets/beyond/next-photo.svg" alt="" />
        </button>
      )}
    </div>
  );
}

/** Figma "Foodstation" / "Twenty One" / "Po Kee". */
function VenueBody({ place }: { place: PlaceDetail }) {
  const offer = place.offerDetail;
  const hasMenu = place.menuPhotos.length > 0;
  return (
    <>
      <Carousel photos={place.photos} label={`Photos of ${place.name}`} />
      <h1 className="beyond-venue__name">{place.name}</h1>
      <p className="beyond-venue__meta">
        {place.detailCategory}
        {place.detailShowPrice && `  ·  ${place.priceBand.label}`}
      </p>
      {offer && (
        <Link className="beyond-venue__offer" to={`/offers/${offer.id}`}>
          <span className="beyond-venue__offer-kicker">HKU exclusive</span>
          <span className="beyond-venue__offer-title">{offer.title}</span>
        </Link>
      )}
      <h2 className="beyond-venue__heading">Opening hours</h2>
      <dl className="beyond-venue__hours">
        {place.hoursRows.map((row) => (
          <div key={row.label}>
            <dt>{row.label}</dt>
            <dd>{row.value}</dd>
          </div>
        ))}
      </dl>
      {hasMenu && (
        <Link className={`beyond-venue__link${place.openriceUrl ? '' : ' beyond-venue__link--last'}`} to={`/beyond/places/${place.id}/menu`}>
          {'Preview menu  ›'}
        </Link>
      )}
      {place.openriceUrl && (
        <a className="beyond-venue__link beyond-venue__link--last" href={place.openriceUrl} target="_blank" rel="noopener noreferrer">
          {'View on OpenRice  ↗'}
        </a>
      )}
      <h2 className="beyond-venue__heading">Location</h2>
      <p className="beyond-venue__address">{place.address}</p>
      <p className="beyond-venue__walk">{place.walk.label}</p>
      {place.mapsUrl && (
        <a className="beyond-sketch" href={place.mapsUrl} target="_blank" rel="noopener noreferrer" aria-label="Location map — open Google Maps">
          <i /><i /><i /><i /><i />
          {place.streetName && <span className="beyond-sketch__street">{place.streetName}</span>}
          <span className="beyond-sketch__pin" />
          <span className="beyond-sketch__note">Area sketch</span>
        </a>
      )}
    </>
  );
}

/** Figma "Place" (Tori Mama): one photo and a compact Visit section. */
function SpotBody({ place }: { place: PlaceDetail }) {
  const offer = place.offerDetail;
  return (
    <>
      <Carousel photos={place.photos} label={`Photos of ${place.name}`} />
      <h1 className="beyond-spot__name">{place.name}</h1>
      <p className="beyond-spot__category">{place.detailCategory}</p>
      {place.detailShowPrice && <p className="beyond-spot__price">{place.priceBand.label}</p>}
      <section className="beyond-spot__visit" aria-labelledby="beyond-spot-visit">
        <h2 className="beyond-spot__heading" id="beyond-spot-visit">Visit</h2>
        <p className="beyond-spot__address">{place.shortAddress}</p>
        <p className="beyond-spot__line">{place.hoursText}</p>
        <p className="beyond-spot__line">{place.walk.label}</p>
      </section>
      {offer && (
        <Link className="beyond-spot__offer" to={`/offers/${offer.id}`}>
          <span className="beyond-spot__offer-kicker">HKU exclusive</span>
          <span className="beyond-spot__offer-title">{offer.title}</span>
        </Link>
      )}
    </>
  );
}

export default function PlacePage() {
  const { placeId = '' } = useParams();
  const { user } = useSession();
  const back = useBack('/beyond');
  const q = useLiveQuery(() => api.beyond.place(placeId), [placeId, user?.startingPointId]);
  const place = q.data?.place;
  const venue = place?.detailLayout !== 'place';

  return (
    <Screen
      footerLine={venue}
      footer={
        place && (
          <a className="beyond-pg__cta" href={place.directionsUrl} target="_blank" rel="noopener noreferrer">
            {'Get directions  ↗'}
          </a>
        )
      }
    >
      <TopBar onBack={back} backLabel="Back to places" title={place ? (venue ? 'Venue details' : 'Place details') : undefined} />
      <main className="beyond-pg__main">
        {q.loading ? (
          <SkeletonGroup label="Loading place">
            <div className="beyond-pg__status" style={{ display: 'grid', gap: 16, paddingTop: 6 }}>
              <Skeleton height={215} radius={13} />
              <Skeleton width="60%" height={30} />
              <Skeleton width="80%" height={16} />
              <Skeleton height={75} radius={10} />
            </div>
          </SkeletonGroup>
        ) : q.error || !place ? (
          <div className="beyond-pg__status"><ErrorRetry error={q.error} onRetry={q.reload} /></div>
        ) : venue ? (
          <VenueBody place={place} />
        ) : (
          <SpotBody place={place} />
        )}
      </main>
    </Screen>
  );
}
