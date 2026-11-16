import { useState } from 'react';
import { Button, Chip, Icon, Sheet } from '../../ui';
import { BUDGET_OPTIONS, NO_FILTERS, WALK_OPTIONS, countFilters, type PlaceFilters } from './filters';

interface Props {
  value: PlaceFilters;
  onApply: (filters: PlaceFilters) => void;
  onClose: () => void;
}

/** Edits a draft; nothing changes in the list until "Show places". Mount it only while open. */
export function FiltersSheet({ value, onApply, onClose }: Props) {
  const [draft, setDraft] = useState(value);
  const set = (patch: Partial<PlaceFilters>) => setDraft((d) => ({ ...d, ...patch }));
  const count = countFilters(draft);

  return (
    <Sheet
      open
      onClose={onClose}
      title="Filters"
      footer={
        <>
          <Button onClick={() => onApply(draft)}>Show places</Button>
          <Button variant="ghost" disabled={count === 0} onClick={() => setDraft(NO_FILTERS)}>
            Clear all
          </Button>
        </>
      }
    >
      <fieldset className="beyond-filter">
        <legend>Walking time</legend>
        <div className="beyond-filter__chips">
          {WALK_OPTIONS.map((minutes) => (
            <Chip
              key={minutes}
              selected={draft.maxWalk === minutes}
              onClick={() => set({ maxWalk: draft.maxWalk === minutes ? undefined : minutes })}
            >
              Up to {minutes} min
            </Chip>
          ))}
        </div>
      </fieldset>

      <fieldset className="beyond-filter">
        <legend>Budget per person</legend>
        <div className="beyond-filter__chips">
          {BUDGET_OPTIONS.map((max) => (
            <Chip key={max} selected={draft.budget === max} onClick={() => set({ budget: draft.budget === max ? undefined : max })}>
              Up to HK${max}
            </Chip>
          ))}
        </div>
      </fieldset>

      <fieldset className="beyond-filter">
        <legend>Must have</legend>
        <div className="beyond-filter__chips">
          <Chip selected={draft.offer} onClick={() => set({ offer: !draft.offer })} icon={<Icon name="gift" size={18} />}>
            Student offer
          </Chip>
          <Chip selected={draft.wifi} onClick={() => set({ wifi: !draft.wifi })} icon={<Icon name="wifi" size={18} />}>
            Wi-Fi
          </Chip>
          <Chip selected={draft.power} onClick={() => set({ power: !draft.power })} icon={<Icon name="power" size={18} />}>
            Power outlets
          </Chip>
        </div>
      </fieldset>
    </Sheet>
  );
}
