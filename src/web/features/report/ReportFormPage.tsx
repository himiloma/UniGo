// /report/:areaId — report form (prototype P2-3): crowd level 1–5, noise level, optional facility issue.
// When the server refuses the report (one report per area every 30 minutes) the same route shows the
// "Report not accepted" screen (P2-4) at ?rejected=1.
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  CROWD_LEVELS, DAILY_REPORT_POINTS_CAP, NOISE_LABELS, POINTS_PER_REPORT, REPORT_COOLDOWN_MINUTES, REPORT_NOTE_MAX,
} from '../../../shared/constants';
import type { AreaSummary, CrowdLevel, Noise } from '../../../shared/types';
import { ApiError, api, errorMessage } from '../../api';
import { useLive, useLiveQuery } from '../../live';
import { ErrorRetry, Skeleton, SkeletonGroup } from '../../ui';
import { reportAgainText } from './cooldown';
import { OCCUPANCY, VoteButton, VotePage, VoteResult, splitAreaName } from './kit';
import './report.css';

const NOISES = Object.keys(NOISE_LABELS) as Noise[];
const FORM_ID = 'report-form';
const crowdVars = (level: CrowdLevel) =>
  ({
    '--crowd': `var(--vr-crowd-${level})`,
    '--crowd-soft': `var(--vr-crowd-${level}-soft)`,
    '--crowd-strong': `var(--vr-crowd-${level}-strong)`,
  }) as React.CSSProperties;

/** "Zone F · 1/F, Chi Wah Learning Commons" */
function placeLine(area: AreaSummary): string {
  const { zone } = splitAreaName(area.name);
  return `${zone ? `${zone} · ` : ''}${area.floorLabel}, ${area.buildingName}`;
}

/** P2-4: the server refused the report. */
function Rejected({ area, nextAllowedAt, back }: { area: AreaSummary; nextAllowedAt: string; back: string }) {
  const { short } = splitAreaName(area.name);
  return (
    <VotePage
      title="Report"
      back={back}
      footer={
        <>
          <VoteButton to={`/report/${area.id}`} replace>Revise report</VoteButton>
          <VoteButton variant="secondary" to="/home" replace>Done</VoteButton>
        </>
      }
    >
      <VoteResult
        tone="warning"
        title="Report not accepted"
        message={`We accept one report per area from each student every ${REPORT_COOLDOWN_MINUTES} minutes.`}
      >
        <div className="report-reason">
          <h3 className="report-reason__label">REASON</h3>
          <p className="report-reason__text">
            You already reported {short} in the last {REPORT_COOLDOWN_MINUTES} minutes. {reportAgainText(nextAllowedAt)}
          </p>
        </div>
      </VoteResult>
    </VotePage>
  );
}

export default function ReportFormPage() {
  const { areaId = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { refresh } = useLive();
  const q = useLiveQuery(() => api.campus.area(areaId), [areaId]);

  const [level, setLevel] = useState<CrowdLevel | null>(null);
  const [noise, setNoise] = useState<Noise | null>(null);
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** `nextAllowedAt` from the refusal, until the reloaded area carries it. */
  const [refusedUntil, setRefusedUntil] = useState<string | null>(null);

  if (q.loading) {
    return (
      <VotePage title="Report" back="/report">
        <div className="report-state">
          <SkeletonGroup>
            <Skeleton height={70} radius={12} />
            <Skeleton width={120} height={16} />
            <Skeleton height={40} radius={20} />
            <Skeleton width={120} height={16} />
            <Skeleton height={40} radius={20} />
            <Skeleton height={88} radius={8} />
          </SkeletonGroup>
        </div>
      </VotePage>
    );
  }
  if (q.error || !q.data) {
    return (
      <VotePage title="Report" back="/report">
        <div className="report-state"><ErrorRetry error={q.error} onRetry={q.reload} /></div>
      </VotePage>
    );
  }

  const { area, myReport } = q.data;
  const dailyCap = myReport?.dailyCap ?? DAILY_REPORT_POINTS_CAP;
  const capReached = (myReport?.pointsFromReportsToday ?? 0) >= dailyCap;
  // Back returns to the floor plan with this area still selected.
  const back = `/report/b/${area.buildingId}?floor=${area.floorId}&area=${area.id}`;

  const until = myReport?.nextAllowedAt ?? refusedUntil;
  if (params.get('rejected') === '1' && until && new Date(until).getTime() > Date.now()) {
    return <Rejected area={area} nextAllowedAt={until} back={`/report/${area.id}`} />;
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
      const at = err instanceof ApiError && err.code === 'REPORT_TOO_SOON' ? err.details?.nextAllowedAt : null;
      if (typeof at === 'string') {
        setRefusedUntil(at);
        q.reload();
        setParams({ rejected: '1' }, { replace: true });
      } else {
        setError(errorMessage(err));
      }
    }
  };

  return (
    <VotePage
      title="Report"
      back={back}
      footer={
        <>
          {error && <p className="report-form__error" role="alert">{error}</p>}
          {capReached && (
            <p className="report-form__cap">
              You’ve earned today’s {dailyCap} points from reports. This report still counts, but earns 0 points.
            </p>
          )}
          <VoteButton type="submit" form={FORM_ID} disabled={!level || !noise} loading={sending}>
            Submit report<span className="report-form__sep"> · </span>+{capReached ? 0 : POINTS_PER_REPORT} pts
          </VoteButton>
        </>
      }
    >
      <form id={FORM_ID} className="report-form" onSubmit={submit}>
        <div className="report-place">
          <h2 className="report-place__name">{splitAreaName(area.name).short}</h2>
          <p className="report-place__where">{placeLine(area)}</p>
        </div>

        <div className="report-form__group" role="radiogroup" aria-labelledby="report-crowd-label">
          <h3 className="report-form__label" id="report-crowd-label">CROWD LEVEL</h3>
          <div className="report-levels">
            {CROWD_LEVELS.map((n) => (
              <label key={n} className="report-level" style={crowdVars(n)}>
                <input
                  className="visually-hidden"
                  type="radio"
                  name="level"
                  value={n}
                  checked={level === n}
                  onChange={() => setLevel(n)}
                  aria-label={`${n} ${OCCUPANCY[n]}`}
                />
                <span className="report-level__face" aria-hidden="true">{n}</span>
              </label>
            ))}
          </div>
          <p className="report-levels__ends" aria-hidden="true">
            <span>Almost empty</span>
            <span>Very busy</span>
          </p>
          {level && (
            <p className="report-levelpill" style={crowdVars(level)} role="status">
              <span className="report-levelpill__dot" aria-hidden="true" />
              {level} · {OCCUPANCY[level]}
            </p>
          )}
        </div>

        <div className="report-form__group" role="radiogroup" aria-labelledby="report-noise-label">
          <h3 className="report-form__label" id="report-noise-label">NOISE LEVEL</h3>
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
        </div>

        <div className="report-form__group">
          <label className="report-form__label" htmlFor="report-note">FACILITY ISSUE (OPTIONAL)</label>
          <textarea
            id="report-note"
            className="report-note"
            maxLength={REPORT_NOTE_MAX}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g. Power socket near the window is not working"
          />
        </div>
      </form>
    </VotePage>
  );
}
