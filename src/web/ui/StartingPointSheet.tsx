import { useState } from 'react';
import type { StartingPoint } from '../../shared/types';
import { api, errorMessage } from '../api';
import { useLiveQuery } from '../live';
import { useSession } from '../session';
import { Icon } from './Icon';
import { Sheet } from './Sheet';
import { SkeletonList } from './Skeleton';
import { ErrorRetry } from './States';
import { useToast } from './Toast';

const GROUPS: { id: StartingPoint['group']; label: string }[] = [
  { id: 'campus', label: 'On campus' },
  { id: 'mtr', label: 'MTR exits' },
];

/**
 * The one picker for the user's saved starting point (DECISIONS §8), used by Campus and Beyond Campus.
 * Mount it only while it is open: `{open && <StartingPointSheet onClose={…} />}`.
 */
export function StartingPointSheet({ onClose }: { onClose: () => void }) {
  const { user, setUser } = useSession();
  const toast = useToast();
  const q = useLiveQuery(() => api.startingPoints(), []);
  const [saving, setSaving] = useState<string | null>(null);
  const currentId = user?.startingPointId ?? q.data?.currentId;

  const choose = async (point: StartingPoint) => {
    if (point.id === currentId) return onClose();
    setSaving(point.id);
    try {
      setUser((await api.me.setStartingPoint(point.id)).user);
      toast(`Walking times now start from ${point.name}`, 'success');
      onClose();
    } catch (err) {
      toast(errorMessage(err), 'error');
      setSaving(null);
    }
  };

  return (
    <Sheet open onClose={onClose} title="Starting point">
      <p className="ui-start__intro">Walking times and distances are measured from here. UniGo does not use your location.</p>
      {q.loading ? (
        <SkeletonList rows={4} />
      ) : q.error || !q.data ? (
        <ErrorRetry error={q.error} onRetry={q.reload} />
      ) : (
        GROUPS.map((group) => (
          <section key={group.id} aria-labelledby={`ui-start-${group.id}`}>
            <h3 className="ui-start__group" id={`ui-start-${group.id}`}>{group.label}</h3>
            <ul>
              {q.data!.startingPoints.filter((p) => p.group === group.id).map((point) => {
                const selected = point.id === (saving ?? currentId);
                return (
                  <li key={point.id}>
                    <button
                      type="button"
                      className={`ui-start__option${selected ? ' is-selected' : ''}`}
                      aria-pressed={selected}
                      disabled={saving !== null}
                      onClick={() => choose(point)}
                    >
                      <Icon name="pin" size={20} />
                      <span className="ui-start__name">{point.name}</span>
                      {selected && <Icon name="check" size={20} />}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}
    </Sheet>
  );
}
