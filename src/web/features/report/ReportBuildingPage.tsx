// /report/b/:buildingId — pick the area to report on the building's floor plan (or from the list under it).
// Floor and chosen area live in the URL (?floor=…&area=…), so a paired device shows the same choice.
import { useParams, useSearchParams } from 'react-router-dom';
import { api } from '../../api';
import { useLiveQuery } from '../../live';
import { Button, CrowdBadge, EmptyState, ErrorRetry, Icon, Page, Skeleton, SkeletonGroup, SkeletonList, Tabs } from '../../ui';
import { FloorPlan } from '../campus/FloorPlan';
import { Legend } from '../campus/parts';
import './report.css';

export default function ReportBuildingPage() {
  const { buildingId = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const q = useLiveQuery(() => api.campus.building(buildingId), [buildingId]);
  const building = q.data?.building;

  if (q.loading) {
    return (
      <Page title="Report" back="/report">
        <SkeletonGroup>
          <Skeleton width="50%" height={28} />
          <Skeleton height={260} radius={16} />
        </SkeletonGroup>
        <SkeletonList rows={3} />
      </Page>
    );
  }
  if (q.error || !building) {
    return (
      <Page title="Report" back="/report">
        <ErrorRetry error={q.error} onRetry={q.reload} />
      </Page>
    );
  }

  const areaParam = params.get('area');
  const floor =
    building.floorPlans.find((f) => f.id === params.get('floor')) ??
    building.floorPlans.find((f) => f.areas.some((a) => a.id === areaParam)) ??
    building.floorPlans[0];
  const selected = floor?.areas.find((a) => a.id === areaParam) ?? null;
  const missed = !selected && params.get('miss') === '1';
  const show = (next: { floor: string; area?: string; miss?: '1' }) => setParams(next, { replace: true });

  return (
    <Page
      title={building.name}
      back="/report"
      backLabel="Back to Report & Earn"
      className="report-building"
      footer={
        floor &&
        (selected ? (
          <Button to={`/report/${selected.id}`}>Report {selected.name}</Button>
        ) : (
          <Button disabled>Confirm location</Button>
        ))
      }
    >
      {!floor ? (
        <EmptyState icon="map" title="No areas here yet" message="This building has no study or eating areas to report." />
      ) : (
        <>
          {building.floorPlans.length > 1 ? (
            <Tabs
              tabs={building.floorPlans.map((f) => ({ id: f.id, label: f.label }))}
              value={floor.id}
              onChange={(id) => show({ floor: id })}
              label="Floor"
            />
          ) : (
            <h2 className="report-building__floor">{floor.label}</h2>
          )}

          <FloorPlan
            floor={floor}
            pick={{
              selectedId: selected?.id ?? null,
              onPick: (id) => show({ floor: floor.id, area: id }),
              onMiss: () => show({ floor: floor.id, miss: '1' }),
            }}
          />

          <p className={`report-spot${selected ? ' is-selected' : missed ? ' is-missed' : ''}`} role="status">
            <span className="report-spot__dot" aria-hidden="true" />
            <span className="report-spot__name">
              {selected ? selected.name : missed ? 'Not a reportable area' : 'Tap a coloured area on the plan'}
            </span>
            {selected && (
              <span className="report-spot__state">
                <Icon name="check" size={16} />
                Selected
              </span>
            )}
            {missed && <span className="report-spot__state">Tap a coloured area</span>}
          </p>
          <Legend />

          <fieldset className="report-areas">
            <legend className="report-areas__legend">Areas on {floor.label}</legend>
            {floor.areas.map((a) => (
              <label key={a.id} className="report-arearow">
                <input
                  className="report-arearow__input"
                  type="radio"
                  name="area"
                  value={a.id}
                  checked={selected?.id === a.id}
                  onChange={() => show({ floor: floor.id, area: a.id })}
                />
                <span className="report-arearow__name">{a.name}</span>
                <CrowdBadge level={a.crowd.level} typical={a.crowd.source === 'typical'} size="sm" />
              </label>
            ))}
          </fieldset>
        </>
      )}
    </Page>
  );
}
