import { useParams } from 'react-router-dom';
import { api } from '../../api';
import { useLiveQuery } from '../../live';
import { ErrorRetry, Skeleton, SkeletonGroup } from '../../ui';
import { PlacePhoto, Screen, TopBar, useBack } from './bits';
import './beyond-explore.css';
import './beyond-place.css';

/** Menu preview (Figma "Menu preview"): the venue's menu photo(s) and a link to the full menu. */
export default function MenuPage() {
  const { placeId = '' } = useParams();
  const back = useBack(`/beyond/places/${placeId}`);
  const q = useLiveQuery(() => api.beyond.place(placeId), [placeId]);
  const place = q.data?.place;
  const fullMenu = place?.openriceMenuUrl ?? place?.openriceUrl;

  return (
    <Screen>
      <TopBar onBack={back} backLabel="Back to place" title="Menu preview" titleAs="h1" />
      <main className="beyond-pg__main">
        {q.loading ? (
          <SkeletonGroup label="Loading menu">
            <div className="beyond-pg__status" style={{ display: 'grid', gap: 16 }}>
              <Skeleton width="65%" height={30} />
              <Skeleton width="45%" height={16} />
              <Skeleton height={509} radius={8} />
            </div>
          </SkeletonGroup>
        ) : q.error || !place ? (
          <div className="beyond-pg__status"><ErrorRetry error={q.error} onRetry={q.reload} /></div>
        ) : (
          <>
            <h2 className="beyond-menupg__name">{place.name}</h2>
            {place.menuPhotos.length === 0 ? (
              <div className="beyond-pg__empty">
                <p className="beyond-pg__empty-title">No menu photo yet</p>
                <p className="beyond-pg__empty-text">We do not have a photo of this menu.</p>
              </div>
            ) : (
              <>
                <p className="beyond-menupg__caption">Menu photo · OpenRice</p>
                <ul className="beyond-menupg__photos">
                  {place.menuPhotos.map((src, i) => (
                    <li key={src}>
                      <PlacePhoto
                        src={src}
                        className="beyond-menupg__photo"
                        alt={place.menuPhotos.length > 1 ? `Menu of ${place.name}, photo ${i + 1} of ${place.menuPhotos.length}` : `Menu of ${place.name}`}
                        eager={i === 0}
                      />
                    </li>
                  ))}
                </ul>
                {fullMenu && (
                  <a className="beyond-pg__cta beyond-menupg__cta" href={fullMenu} target="_blank" rel="noopener noreferrer">
                    {'Full menu on OpenRice  ↗'}
                  </a>
                )}
              </>
            )}
          </>
        )}
      </main>
    </Screen>
  );
}
