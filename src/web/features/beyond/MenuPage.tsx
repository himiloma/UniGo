import { useParams } from 'react-router-dom';
import { api } from '../../api';
import { useLiveQuery } from '../../live';
import { Button, EmptyState, ErrorRetry, Page, Skeleton, SkeletonGroup } from '../../ui';
import { PlacePhoto, useBack } from './bits';
import './beyond.css';

/** Menu preview (Figma "Menu preview"): the venue's menu photo(s) and a link to the full menu. */
export default function MenuPage() {
  const { placeId = '' } = useParams();
  const back = useBack(`/beyond/places/${placeId}`);
  const q = useLiveQuery(() => api.beyond.place(placeId), [placeId]);
  const place = q.data?.place;
  const footer = place?.openriceUrl && <Button href={place.openriceUrl}>Full menu on OpenRice</Button>;

  return (
    <Page title="Menu preview" back={back} backLabel="Back to place" footer={footer}>
      {q.loading ? (
        <SkeletonGroup label="Loading menu">
          <Skeleton width="65%" height={30} />
          <Skeleton width="45%" height={16} />
          <Skeleton height={420} radius={12} />
        </SkeletonGroup>
      ) : q.error || !place ? (
        <ErrorRetry error={q.error} onRetry={q.reload} />
      ) : (
        <>
          <h2 className="beyond-menu__name">{place.name}</h2>
          {place.menuPhotos.length === 0 ? (
            <EmptyState title="No menu photo yet" message="We do not have a photo of this menu." />
          ) : (
            <>
              <p className="beyond-menu__caption">Menu photo · OpenRice</p>
              <ul className="beyond-menu__photos">
                {place.menuPhotos.map((src, i) => (
                  <li key={src}>
                    <PlacePhoto
                      src={src}
                      className="beyond-menu__photo"
                      alt={place.menuPhotos.length > 1 ? `Menu of ${place.name}, photo ${i + 1} of ${place.menuPhotos.length}` : `Menu of ${place.name}`}
                      eager={i === 0}
                    />
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </Page>
  );
}
