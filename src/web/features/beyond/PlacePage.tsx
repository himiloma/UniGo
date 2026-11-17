import { Link, useParams } from 'react-router-dom';
import type { DayHours, PlaceDetail } from '../../../shared/types';
import { api } from '../../api';
import { useLiveQuery } from '../../live';
import { useSession } from '../../session';
import { Button, Chip, ErrorRetry, Icon, Page, Skeleton, SkeletonGroup, StatusPill } from '../../ui';
import { OpenLine, PhotoGallery, useBack } from './bits';
import './beyond.css';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** Index of today in Hong Kong, 0 = Monday. */
function todayIndex(): number {
  const name = new Date().toLocaleDateString('en-GB', { timeZone: 'Asia/Hong_Kong', weekday: 'long' });
  return DAYS.indexOf(name);
}

/** "1630" -> "4:30 pm", "1200" -> "12 pm" */
function formatHm(hm: string): string {
  const hour = Number(hm.slice(0, 2)) % 24;
  const minutes = hm.slice(2);
  return `${hour % 12 || 12}${minutes === '00' ? '' : `:${minutes}`} ${hour >= 12 ? 'pm' : 'am'}`;
}

/** One line per opening period, so a split day (lunch and dinner) never wraps mid-time. */
function DayPeriods({ day }: { day: DayHours }) {
  if (day.length === 0) return <>Closed</>;
  return (
    <>
      {day.map(([open, close]) => (
        <span key={open} className="beyond-hours__period">{formatHm(open)} – {formatHm(close)}</span>
      ))}
    </>
  );
}

/** Search keywords double as "known for" labels: drop spelling variants ("café" / "cafe") and cap the list. */
function displayTags(tags: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const tag of tags) {
    const key = tag.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(tag.charAt(0).toUpperCase() + tag.slice(1));
  }
  return out.slice(0, 6);
}

function PlaceBody({ place, from }: { place: PlaceDetail; from: string }) {
  const today = todayIndex();
  const offer = place.offerDetail;
  return (
    <>
      <PhotoGallery photos={place.photos} label={`Photos of ${place.name}`} className="beyond-place__photo" />

      <p className="beyond-place__meta">
        {place.category} <span aria-hidden="true">·</span> {place.priceBand.label}
      </p>

      <ul className="beyond-place__facts">
        <li>
          <Icon name="clock" size={20} />
          <span><OpenLine open={place.open} /></span>
        </li>
        <li>
          <Icon name="walk" size={20} />
          <span>{place.walk.label} from {from}</span>
        </li>
        <li>
          <Icon name="pin" size={20} />
          <span>{place.address}</span>
        </li>
      </ul>

      {offer && (
        <Link className="beyond-offer-card" to={`/offers/${offer.id}`}>
          <span className="beyond-offer-card__text">
            <span className="beyond-offer-card__kicker">
              Student offer
              {offer.state === 'in_wallet' && <StatusPill tone="brand">In your Wallet</StatusPill>}
              {offer.state === 'used' && <StatusPill>Used</StatusPill>}
              {offer.state === 'ended' && <StatusPill>Ended</StatusPill>}
            </span>
            <span className="beyond-offer-card__title">{offer.title}</span>
          </span>
          <Icon name="chevron" size={20} />
        </Link>
      )}

      <section className="beyond-section">
        <h2 className="beyond-section__title">About</h2>
        <p className="beyond-place__description">{place.description}</p>
        <div className="beyond-place__tags">
          {place.wifi && <Chip tone="brand" icon={<Icon name="wifi" size={16} />}>Wi-Fi</Chip>}
          {place.powerOutlets && <Chip tone="brand" icon={<Icon name="power" size={16} />}>Power outlets</Chip>}
          {displayTags(place.tags).map((tag) => (
            <Chip key={tag}>{tag}</Chip>
          ))}
        </div>
      </section>

      <section className="beyond-section">
        <h2 className="beyond-section__title">Opening hours</h2>
        <table className="beyond-hours">
          <tbody>
            {DAYS.map((day, i) => (
              <tr key={day} className={i === today ? 'is-today' : undefined}>
                <th scope="row">
                  {day}
                  {i === today && <span className="beyond-hours__today">Today</span>}
                </th>
                <td><DayPeriods day={place.hours[i] ?? []} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        {place.hoursNote && <p className="beyond-hours__note">{place.hoursNote}</p>}
      </section>

      {place.menuPhotos.length > 0 && (
        <Link className="beyond-menu-link" to={`/beyond/places/${place.id}/menu`}>
          Preview menu
          <Icon name="chevron" size={18} />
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

  const links = [
    { label: 'Open in Maps', href: place?.mapsUrl },
    { label: 'Menu on OpenRice', href: place?.openriceUrl },
    { label: 'Visit website', href: place?.websiteUrl },
  ].filter((link): link is { label: string; href: string } => Boolean(link.href));
  const footer = links.length > 0 && (
    <>
      {links.map((link, i) => (
        <Button key={link.label} href={link.href} variant={i === 0 ? 'primary' : 'secondary'}>{link.label}</Button>
      ))}
    </>
  );

  return (
    <Page title={place?.name ?? (q.loading ? undefined : 'Place')} back={back} backLabel="Back to places" footer={footer} className="beyond-place">
      {q.loading ? (
        <SkeletonGroup label="Loading place">
          <Skeleton height={200} radius={16} />
          <Skeleton width="60%" height={18} />
          <Skeleton width="80%" height={16} />
          <Skeleton width="70%" height={16} />
          <Skeleton height={72} radius={16} />
        </SkeletonGroup>
      ) : q.error || !q.data ? (
        <ErrorRetry error={q.error} onRetry={q.reload} />
      ) : (
        <PlaceBody place={q.data.place} from={q.data.startingPoint.name} />
      )}
    </Page>
  );
}
