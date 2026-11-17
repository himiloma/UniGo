import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { StartingPoint } from '../../../shared/types';
import { api, errorMessage } from '../../api';
import { useLiveQuery } from '../../live';
import { useSession } from '../../session';
import { ErrorRetry, SkeletonList, useToast } from '../../ui';
import { Screen, TopBar } from './bits';
import './beyond-explore.css';

const AREAS = [
  { id: 'hku', name: 'HKU', note: 'The University of Hong Kong' },
  { id: 'sai-ying-pun', name: 'Sai Ying Pun', note: 'Western District' },
  { id: 'kennedy-town', name: 'Kennedy Town', note: 'Western waterfront' },
];

/** Set location (Figma "Beyond Campus / Choose area"). */
export function AreaPage() {
  const navigate = useNavigate();
  return (
    <Screen>
      <TopBar onBack={() => navigate('/beyond')} />
      <main className="beyond-pg__main">
        <h1 className="beyond-loc__title">Set location</h1>
        <p className="beyond-loc__lead">Where are you starting from?</p>
        <ul className="beyond-loc__list beyond-loc__list--current">
          <li>
            {/* UniGo does not read the device location, so this row is shown but cannot be chosen. */}
            <button type="button" className="beyond-loc__row beyond-loc__row--current" disabled>
              <span className="beyond-loc__name">Use current location</span>
              <span className="beyond-loc__sub">Use GPS to find places near you</span>
            </button>
          </li>
        </ul>
        <h2 className="beyond-loc__heading">Choose an area</h2>
        <ul className="beyond-loc__list">
          {AREAS.map((area) => (
            <li key={area.id}>
              <Link className="beyond-loc__row" to={`/beyond/location/${area.id}`}>
                <span className="beyond-loc__name">{area.name}</span>
                <span className="beyond-loc__sub">{area.note}</span>
              </Link>
            </li>
          ))}
        </ul>
      </main>
    </Screen>
  );
}

/** Choose a station exit (Figma "Beyond Campus / Choose station"). Saves the starting point and returns to Explore. */
export function StationPage() {
  const { areaId = '' } = useParams();
  const navigate = useNavigate();
  const { setUser } = useSession();
  const toast = useToast();
  const q = useLiveQuery(() => api.startingPoints(), []);
  const [saving, setSaving] = useState(false);
  const area = AREAS.find((a) => a.id === areaId);
  const exits = (q.data?.startingPoints ?? []).filter((p) => p.area === areaId && p.exit);

  const choose = async (point: StartingPoint) => {
    setSaving(true);
    try {
      setUser((await api.me.setStartingPoint(point.id)).user);
      navigate('/beyond');
    } catch (err) {
      toast(errorMessage(err), 'error');
      setSaving(false);
    }
  };

  return (
    <Screen>
      <TopBar onBack={() => navigate('/beyond/location')} />
      <main className="beyond-pg__main">
        <h1 className="beyond-loc__title beyond-loc__title--exit">Choose a station exit</h1>
        {area && <p className="beyond-loc__area">{area.name}</p>}
        <p className="beyond-loc__note">Walking estimates start at the exit you select.</p>
        {q.loading ? (
          <div className="beyond-pg__status"><SkeletonList rows={4} /></div>
        ) : q.error ? (
          <div className="beyond-pg__status"><ErrorRetry error={q.error} onRetry={q.reload} /></div>
        ) : exits.length === 0 ? (
          <div className="beyond-pg__empty">
            <p className="beyond-pg__empty-title">No exits here</p>
            <p className="beyond-pg__empty-text">Go back and choose another area.</p>
          </div>
        ) : (
          <ul className="beyond-loc__list beyond-loc__list--exits">
            {exits.map((point) => (
              <li key={point.id}>
                <button type="button" className="beyond-loc__row" disabled={saving} onClick={() => choose(point)}>
                  <span className="beyond-loc__name">Exit {point.exit}</span>
                  <span className="beyond-loc__sub">{point.exitNote}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </main>
    </Screen>
  );
}

export default AreaPage;
