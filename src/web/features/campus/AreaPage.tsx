// /campus/area/:areaId — one area: level, noise, attributes, typical-day chart, actions.
import { Link, useParams } from 'react-router-dom';
import { CROWD_LABELS, LOCKED_MESSAGE, NOISE_LABELS, TYPICAL_LABEL } from '../../../shared/constants';
import { describeReports } from '../../../shared/crowd';
import type { AreaDetail, CrowdLevel } from '../../../shared/types';
import { api } from '../../api';
import { formatTime } from '../../format';
import { useLiveQuery } from '../../live';
import { useSession } from '../../session';
import { Button, CrowdBadge, ErrorRetry, Icon, KeyValueRow, Page, Skeleton, SkeletonGroup } from '../../ui';
import { AreaRow, AreaTags, crowdVar } from './parts';
import './campus.css';

/** 8 -> "8 am", 12 -> "12 pm", 22 -> "10 pm" */
function hourLabel(hour: number): string {
  return `${hour % 12 || 12} ${hour < 12 ? 'am' : 'pm'}`;
}

function TypicalChart({ area }: { area: AreaDetail }) {
  const start = area.typicalStartHour;
  const nowIndex = area.currentHour - start;
  const nowLevel: CrowdLevel | undefined = area.typical[nowIndex];
  const summary = nowLevel
    ? `Usually ${nowLevel} ${CROWD_LABELS[nowLevel]} at ${hourLabel(area.currentHour)}.`
    : `Outside ${hourLabel(start)}–${hourLabel(start + area.typical.length - 1)}.`;
  return (
    <section aria-labelledby="campus-typical">
      <h2 className="campus-heading" id="campus-typical">Typical day</h2>
      <p className="campus-chart__summary">{summary}</p>
      <div className="campus-chart" role="img" aria-label={`Typical crowd level by hour, ${hourLabel(start)} to ${hourLabel(start + area.typical.length - 1)}. ${summary}`}>
        {area.typical.map((level, i) => (
          <div key={i} className={`campus-chart__col${i === nowIndex ? ' is-now' : ''}`}>
            <span className="campus-chart__now">{i === nowIndex ? 'Now' : ''}</span>
            <span className="campus-chart__track">
              <span className="campus-chart__bar" style={{ ...crowdVar(level), height: `${level * 20}%` }} />
            </span>
            <span className="campus-chart__hour">{i % 4 === 0 ? hourLabel(start + i) : ''}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

export default function AreaPage() {
  const { areaId = '' } = useParams();
  const { user } = useSession();
  const q = useLiveQuery(() => api.campus.area(areaId), [areaId]);

  if (q.loading) {
    return (
      <Page title="Area" back="/campus">
        <SkeletonGroup>
          <Skeleton width="60%" height={18} />
          <Skeleton height={96} radius={16} />
          <Skeleton height={52} radius={12} />
          <Skeleton height={150} radius={16} />
        </SkeletonGroup>
      </Page>
    );
  }
  if (q.error || !q.data) {
    return (
      <Page title="Area" back="/campus">
        <ErrorRetry error={q.error} onRetry={q.reload} />
      </Page>
    );
  }

  const { area, myReport, lessBusy } = q.data;
  const { crowd } = area;
  const typical = crowd.source === 'typical';
  const isGuest = user?.role !== 'hku';
  const nextAllowedAt = myReport?.nextAllowedAt ?? null;

  const footer = isGuest ? (
    <>
      <Button disabled icon={<Icon name="lock" size={20} />}>Report this area</Button>
      <Link className="campus-hint campus-hint--link" to={`/report/${area.id}`}>{LOCKED_MESSAGE}</Link>
    </>
  ) : nextAllowedAt ? (
    <>
      <Button disabled>Report this area</Button>
      <p className="campus-hint">You reported this area recently. You can report it again at {formatTime(nextAllowedAt)}.</p>
    </>
  ) : (
    <Button to={`/report/${area.id}`} icon={<Icon name="report" size={20} />}>Report this area</Button>
  );

  return (
    <Page
      title={area.name}
      back={`/campus/b/${area.buildingId}?floor=${area.floorId}`}
      backLabel={`Back to ${area.buildingShortName}`}
      footer={footer}
    >
      <p className="campus-where">{area.buildingName} · {area.floorLabel}</p>

      <div className={`campus-level${typical ? ' is-typical' : ''}`} style={crowdVar(crowd.level)}>
        <CrowdBadge level={crowd.level} typical={typical} size="lg" />
        <p className="campus-level__status">
          {typical ? TYPICAL_LABEL : <><span className="campus-level__live">Live</span>{describeReports(crowd)}</>}
        </p>
      </div>

      <dl className="ui-kv">
        <KeyValueRow label="Noise" value={crowd.noise ? NOISE_LABELS[crowd.noise] : 'No recent reports'} />
      </dl>
      <AreaTags area={area} />

      <div className="campus-actions">
        <Button variant="secondary" to={`/campus/area/${area.id}/route`} icon={<Icon name="walk" size={20} />}>Directions</Button>
        <Button variant="secondary" to={`/campus?view=list&type=${area.type}`} icon={<Icon name="list" size={20} />}>See less busy places</Button>
      </div>

      <TypicalChart area={area} />

      {lessBusy.length > 0 && (
        <section aria-labelledby="campus-less-busy">
          <h2 className="campus-heading" id="campus-less-busy">Less busy right now</h2>
          <ul>
            {lessBusy.map((a) => <li key={a.id}><AreaRow area={a} /></li>)}
          </ul>
        </section>
      )}
    </Page>
  );
}
