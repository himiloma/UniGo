// Presenter tools for the live demo (public by design): reset, simulate reports, staff PIN, sign-in codes.
import { useState, type FormEvent } from 'react';
import { CROWD_LABELS, CROWD_LEVELS, DEMO_NOTE } from '../../../shared/constants';
import type { AreaSummary, CrowdLevel, DemoSimulateResponse } from '../../../shared/types';
import { api, errorMessage } from '../../api';
import { formatDateTime, formatTime } from '../../format';
import { useLive, useLiveQuery } from '../../live';
import { useSession } from '../../session';
import { Button, Chip, CrowdBadge, EmptyState, ErrorRetry, Icon, ListRow, Page, Sheet, SkeletonList, StatusPill, useToast } from '../../ui';
import './demo.css';

const COUNTS = [1, 5, 10, 20];

function ResetSection({ onDone }: { onDone: () => void }) {
  const toast = useToast();
  const live = useLive();
  const info = useLiveQuery(() => api.demo.info(), []);
  const [confirming, setConfirming] = useState(false);
  const [keepAccounts, setKeepAccounts] = useState(true);
  const [busy, setBusy] = useState(false);

  const reset = async () => {
    setBusy(true);
    try {
      await api.demo.reset({ keepAccounts });
      live.refresh();
      onDone();
      toast(keepAccounts ? 'Demo data reset. Accounts kept.' : 'Demo data reset. Everyone is signed out.', 'success');
      setConfirming(false);
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="demo-section" aria-labelledby="demo-reset">
      <h2 className="demo-section__title" id="demo-reset">Demo data</h2>
      {info.loading ? (
        <SkeletonList rows={1} />
      ) : info.error || !info.data ? (
        <ErrorRetry error={info.error} onRetry={info.reload} />
      ) : (
        <>
          <dl className="demo-stats">
            <div><dt>Accounts</dt><dd>{info.data.counts.users}</dd></div>
            <div><dt>Reports</dt><dd>{info.data.counts.reports}</dd></div>
            <div><dt>Wallet items</dt><dd>{info.data.counts.walletItems}</dd></div>
          </dl>
          <p className="demo-section__note">Last reset {formatDateTime(info.data.seededAt)}</p>
        </>
      )}
      <Button variant="danger" icon={<Icon name="refresh" size={20} />} onClick={() => setConfirming(true)}>
        Reset demo data
      </Button>

      <Sheet
        open={confirming}
        onClose={() => setConfirming(false)}
        title="Reset demo data?"
        footer={
          <>
            <Button variant="danger" loading={busy} onClick={reset}>Reset now</Button>
            <Button variant="ghost" onClick={() => setConfirming(false)}>Cancel</Button>
          </>
        }
      >
        <p className="demo-confirm__text">
          This deletes every report, point, voucher, coupon and sign-in code, then seeds fresh reports so the campus map looks
          alive. It cannot be undone.
        </p>
        <label className="demo-check">
          <input type="checkbox" checked={keepAccounts} onChange={(e) => setKeepAccounts(e.target.checked)} />
          <span>
            <strong>Keep accounts signed in</strong>
            <span>HKU accounts start again with their 110 welcome points. Untick to delete all accounts and sign everyone out.</span>
          </span>
        </label>
      </Sheet>
    </section>
  );
}

function SimulateSection() {
  const toast = useToast();
  const live = useLive();
  const areas = useLiveQuery(() => api.demo.info().then((info) => info.areas), []);
  const [areaId, setAreaId] = useState('');
  const [level, setLevel] = useState<CrowdLevel | null>(null);
  const [count, setCount] = useState(5);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<DemoSimulateResponse | null>(null);

  const buildings = new Map<string, AreaSummary[]>();
  for (const area of areas.data ?? []) buildings.set(area.buildingName, [...(buildings.get(area.buildingName) ?? []), area]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api.demo.simulate({ areaId: areaId || undefined, count, level: level ?? undefined });
      setResult(res);
      live.refresh();
      toast(`${res.created} ${res.created === 1 ? 'report' : 'reports'} added`, 'success');
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="demo-section" aria-labelledby="demo-simulate">
      <h2 className="demo-section__title" id="demo-simulate">Simulate other students</h2>
      <p className="demo-section__lead">Adds reports from made-up students right now, so the map and area pages change live.</p>
      <form className="demo-form" onSubmit={submit}>
        <div className="demo-field">
          <label className="demo-field__label" htmlFor="demo-area">Area</label>
          <div className="demo-select">
            <select id="demo-area" value={areaId} onChange={(e) => setAreaId(e.target.value)}>
              <option value="">Random areas across campus</option>
              {[...buildings].map(([building, list]) => (
                <optgroup key={building} label={building}>
                  {list.map((area) => (
                    <option key={area.id} value={area.id}>{area.name} · {area.floorLabel}</option>
                  ))}
                </optgroup>
              ))}
            </select>
            <Icon name="chevron-down" size={20} />
          </div>
        </div>

        <fieldset className="demo-field">
          <legend className="demo-field__label">Crowd level they report</legend>
          <div className="demo-chips">
            <Chip selected={level === null} onClick={() => setLevel(null)}>Around typical</Chip>
            {CROWD_LEVELS.map((l) => (
              <Chip key={l} selected={level === l} onClick={() => setLevel(l)}>
                {l} {CROWD_LABELS[l]}
              </Chip>
            ))}
          </div>
        </fieldset>

        <fieldset className="demo-field">
          <legend className="demo-field__label">Number of reports</legend>
          <div className="demo-chips">
            {COUNTS.map((n) => (
              <Chip key={n} selected={count === n} onClick={() => setCount(n)}>{n}</Chip>
            ))}
          </div>
        </fieldset>

        <Button type="submit" loading={busy} icon={<Icon name="group" size={20} />}>
          Add {count} {count === 1 ? 'report' : 'reports'}
        </Button>
      </form>

      {result && (
        <div className="demo-result" role="status">
          <p className="demo-result__title">
            {result.created} {result.created === 1 ? 'report' : 'reports'} added · levels now
          </p>
          <ul>
            {result.areas.map((area) => (
              <li key={area.id} className="demo-result__row">
                <span className="demo-result__name">
                  {area.name}
                  <span>{area.buildingShortName} · {area.floorLabel}</span>
                </span>
                <CrowdBadge level={area.crowd.level} typical={area.crowd.source === 'typical'} size="sm" />
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function CodesSection({ nonce }: { nonce: number }) {
  const codes = useLiveQuery(() => api.demo.codes(), [nonce]);
  return (
    <section className="demo-section" aria-labelledby="demo-codes">
      <div className="demo-section__head">
        <h2 className="demo-section__title" id="demo-codes">Recent sign-in codes</h2>
        <button type="button" className="demo-refresh" onClick={codes.reload} aria-label="Refresh sign-in codes">
          <Icon name="refresh" size={20} />
        </button>
      </div>
      {codes.loading ? (
        <SkeletonList rows={2} />
      ) : codes.error || !codes.data ? (
        <ErrorRetry error={codes.error} onRetry={codes.reload} />
      ) : codes.data.codes.length === 0 ? (
        <EmptyState icon="clock" title="No codes yet" message="Codes appear here when someone asks to sign in." />
      ) : (
        <ul className="demo-codes">
          {codes.data.codes.map((code) => {
            const expired = !code.used && new Date(code.expiresAt).getTime() < Date.now();
            return (
              <li key={`${code.email}-${code.createdAt}`} className="demo-codes__row">
                <span className="demo-codes__text">
                  <span className="demo-codes__email">{code.email}</span>
                  <span className="demo-codes__when">Sent {formatTime(code.createdAt)}</span>
                </span>
                <span className="demo-codes__side">
                  <span className="demo-codes__code">{code.code}</span>
                  {code.used ? <StatusPill>Used</StatusPill> : expired ? <StatusPill tone="danger">Expired</StatusPill> : <StatusPill tone="success">Valid</StatusPill>}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function PinSection() {
  const info = useLiveQuery(() => api.demo.info(), []);
  return (
    <section className="demo-section" aria-labelledby="demo-pin">
      <h2 className="demo-section__title" id="demo-pin">Staff PIN</h2>
      <div className="demo-pin">
        <div>
          <p className="demo-pin__label">For the staff page</p>
          <p className="demo-pin__value" aria-label={`PIN ${info.data?.staffPin.split('').join(' ') ?? ''}`}>
            {info.data?.staffPin ?? '····'}
          </p>
        </div>
        <Button size="sm" to="/staff">Open staff page</Button>
      </div>
      <p className="demo-section__note">Staff scan a pass QR code or type its code to mark a coupon or voucher as used.</p>
    </section>
  );
}

export default function DemoPage() {
  const { user } = useSession();
  const [resets, setResets] = useState(0);
  return (
    <Page title="Demo tools" back="/home" className="demo">
      <p className="demo__notice">
        <Icon name="info" size={20} />
        <span>For the presenter. Anyone with this link can use these tools. {DEMO_NOTE}</span>
      </p>

      <SimulateSection />
      <PinSection />
      <CodesSection nonce={resets} />
      <ResetSection onDone={() => setResets((n) => n + 1)} />

      <section className="demo-section" aria-labelledby="demo-links">
        <h2 className="demo-section__title" id="demo-links">Quick links</h2>
        <ul>
          {user ? (
            <>
              <li><ListRow to="/campus" leading={<Icon name="map" />} title="Campus map" subtitle="Watch levels change after a simulation" /></li>
              <li><ListRow to="/report" leading={<Icon name="report" />} title="Report & Earn" subtitle="Submit a report as yourself" /></li>
              <li><ListRow to="/wallet" leading={<Icon name="wallet" />} title="Wallet" subtitle="Open a pass and show its QR code" /></li>
            </>
          ) : (
            <li><ListRow to="/signin" leading={<Icon name="user" />} title="Sign in" subtitle="The code shows up above and on the next screen" /></li>
          )}
          <li><ListRow to="/staff" leading={<Icon name="qr" />} title="Staff page" subtitle="Redeem a coupon or voucher" /></li>
          <li><ListRow to="/about" leading={<Icon name="info" />} title="About UniGo" subtitle="How it works and the demo-data notice" /></li>
        </ul>
      </section>
    </Page>
  );
}
