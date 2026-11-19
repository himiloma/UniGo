// /report/:areaId — report form: crowd 1-5, noise, optional note.
import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  CROWD_LABELS, CROWD_LEVELS, DAILY_REPORT_POINTS_CAP, NOISE_LABELS, POINTS_PER_REPORT, REPORT_NOTE_MAX, TYPICAL_LABEL,
} from '../../../shared/constants';
import { describeReports } from '../../../shared/crowd';
import type { AreaSummary, CrowdLevel, Noise } from '../../../shared/types';
import { ApiError, api, errorMessage } from '../../api';
import { useLive, useLiveQuery } from '../../live';
import { Button, Card, CrowdBadge, ErrorRetry, Icon, Page, Skeleton, SkeletonGroup } from '../../ui';
import { reportAgainText } from './cooldown';
import './report.css';

const NOISES = Object.keys(NOISE_LABELS) as Noise[];
const FORM_ID = 'report-form';

export function AreaCard({ area }: { area: AreaSummary }) {
  const typical = area.crowd.source === 'typical';
  return (
    <Card tone="surface" className="report-area">
      <h2 className="report-area__name">{area.name}</h2>
      <p className="report-area__place">{area.buildingName} · {area.floorLabel}</p>
      <p className="report-area__now">
        <CrowdBadge level={area.crowd.level} typical={typical} size="sm" />
        <span>{typical ? TYPICAL_LABEL : describeReports(area.crowd)}</span>
      </p>
    </Card>
  );
}

export default function ReportFormPage() {
  const { areaId = '' } = useParams();
  const navigate = useNavigate();
  const { refresh } = useLive();
  const q = useLiveQuery(() => api.campus.area(areaId), [areaId]);

  const [level, setLevel] = useState<CrowdLevel | null>(null);
  const [noise, setNoise] = useState<Noise | null>(null);
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // When the 30-minute cooldown ends while this screen is open, ask the server again.
  const nextAllowedAt = q.data?.myReport?.nextAllowedAt ?? null;
  const reload = q.reload;
  useEffect(() => {
    if (!nextAllowedAt) return;
    const timer = setTimeout(reload, Math.max(1000, new Date(nextAllowedAt).getTime() - Date.now() + 1000));
    return () => clearTimeout(timer);
  }, [nextAllowedAt, reload]);

  if (q.loading) {
    return (
      <Page title="Report" back="/report">
        <SkeletonGroup>
          <Skeleton height={112} radius={16} />
          <Skeleton width={170} height={22} />
          <Skeleton height={84} radius={12} />
          <Skeleton width={150} height={22} />
          <Skeleton height={48} radius={12} />
          <Skeleton height={96} radius={12} />
        </SkeletonGroup>
      </Page>
    );
  }
  if (q.error || !q.data) {
    return (
      <Page title="Report" back="/report">
        <ErrorRetry error={q.error} onRetry={q.reload} />
      </Page>
    );
  }

  const { area, myReport } = q.data;
  const dailyCap = myReport?.dailyCap ?? DAILY_REPORT_POINTS_CAP;
  const capReached = (myReport?.pointsFromReportsToday ?? 0) >= dailyCap;
  // Back returns to the building picker with this area still selected.
  const back = `/report/b/${area.buildingId}?floor=${area.floorId}&area=${area.id}`;

  if (nextAllowedAt) {
    return (
      <Page
        title="Report"
        back={back}
        footer={
          <>
            <Button to="/report">Report another area</Button>
            <Button variant="secondary" to={`/campus/area/${area.id}`}>View this area</Button>
          </>
        }
      >
        <AreaCard area={area} />
        <div className="report-notice" role="status">
          <Icon name="clock" size={22} className="report-notice__icon" />
          <div>
            <p className="report-notice__title">You reported this area recently</p>
            <p>One report per area every 30 minutes. {reportAgainText(nextAllowedAt)}</p>
          </div>
        </div>
      </Page>
    );
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!level || !noise || sending) return;
    setSending(true);
    setError(null);
    try {
      const result = await api.reports.submit({ areaId: area.id, level, noise, note: note.trim() || undefined });
      refresh();
      navigate(`/report/${area.id}/done`, { replace: true, state: result });
    } catch (err) {
      setSending(false);
      if (err instanceof ApiError && err.code === 'REPORT_TOO_SOON') {
        const at = err.details?.nextAllowedAt;
        setError(`${err.message}. ${typeof at === 'string' ? reportAgainText(at) : 'Try again later.'}`);
        q.reload(); // switches to the cooldown notice above
      } else {
        setError(errorMessage(err));
      }
    }
  };

  return (
    <Page
      title="Report"
      back={back}
      footer={
        <>
          {error && <p className="report-form__error" role="alert">{error}</p>}
          <Button type="submit" form={FORM_ID} disabled={!level || !noise} loading={sending}>
            {capReached ? 'Submit report' : `Submit report · +${POINTS_PER_REPORT} pts`}
          </Button>
        </>
      }
    >
      <AreaCard area={area} />

      <form id={FORM_ID} className="report-form" onSubmit={submit}>
        <fieldset className="report-form__group">
          <legend className="report-form__legend">How crowded is it?</legend>
          <div className="report-levels">
            {CROWD_LEVELS.map((n) => (
              <label key={n} className="report-level" style={{ '--crowd': `var(--c-crowd-${n})` } as React.CSSProperties}>
                <input
                  className="visually-hidden"
                  type="radio"
                  name="level"
                  value={n}
                  checked={level === n}
                  onChange={() => setLevel(n)}
                />
                <span className="report-level__face">
                  <span className="report-level__num">{n}</span>
                  <span className="report-level__word">{CROWD_LABELS[n]}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="report-form__group">
          <legend className="report-form__legend">How noisy is it?</legend>
          <div className="report-noises">
            {NOISES.map((n) => (
              <label key={n} className="report-noise">
                <input
                  className="visually-hidden"
                  type="radio"
                  name="noise"
                  value={n}
                  checked={noise === n}
                  onChange={() => setNoise(n)}
                />
                <span className="report-noise__face">{NOISE_LABELS[n]}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="report-form__group">
          <label className="report-form__legend" htmlFor="report-note">
            Note <span className="report-form__optional">(optional)</span>
          </label>
          <textarea
            id="report-note"
            className="report-note"
            rows={3}
            maxLength={REPORT_NOTE_MAX}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g. Power socket near the window is not working"
            aria-describedby="report-note-count"
          />
          <p className="report-note__count" id="report-note-count">{note.length}/{REPORT_NOTE_MAX}</p>
        </div>

        {capReached && (
          <div className="report-notice">
            <Icon name="info" size={22} className="report-notice__icon" />
            <div>
              <p className="report-notice__title">Daily points limit reached</p>
              <p>You’ve earned today’s {dailyCap} points from reports. This report still counts, but earns 0 points.</p>
            </div>
          </div>
        )}
      </form>
    </Page>
  );
}
