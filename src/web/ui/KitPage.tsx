// Dev-only gallery of the UI kit at /kit (not included in production builds). See ui/README.md.
import { useState } from 'react';
import { CROWD_LEVELS } from '../../shared/constants';
import {
  Button, Card, Chip, CodeInput, CrowdBadge, EmptyState, ErrorRetry, Icon, KeyValueRow, ListRow, Page, Sheet, Skeleton,
  SkeletonList, StatusPill, Tabs, TextField, useToast,
} from './index';

export default function KitPage() {
  const toast = useToast();
  const [tab, setTab] = useState<'all' | 'food' | 'study'>('all');
  const [chip, setChip] = useState(true);
  const [text, setText] = useState('');
  const [code, setCode] = useState('12');
  const [sheet, setSheet] = useState(false);
  const gap = { display: 'flex', flexWrap: 'wrap', gap: 8, margin: '12px 0 24px' } as const;

  return (
    <Page title="UI kit" back="/" right={<StatusPill tone="brand">dev</StatusPill>} footer={<Button onClick={() => toast('Saved', 'success')}>Primary in footer</Button>}>
      <Tabs label="Example tabs" value={tab} onChange={setTab} tabs={[{ id: 'all', label: 'All' }, { id: 'food', label: 'Food & drink' }, { id: 'study', label: 'Study spots' }]} />
      <div style={gap}>
        {CROWD_LEVELS.map((l) => <CrowdBadge key={l} level={l} />)}
        {CROWD_LEVELS.map((l) => <CrowdBadge key={l} level={l} typical size="sm" />)}
        <CrowdBadge level={4} size="lg" />
      </div>
      <div style={gap}>
        <Chip>Neutral</Chip><Chip tone="brand">Student offer</Chip><Chip tone="warning">Ends soon</Chip>
        <Chip onClick={() => setChip(!chip)} selected={chip}>Wi-Fi</Chip><Chip onClick={() => undefined}>Power</Chip>
        <StatusPill tone="success">Active</StatusPill><StatusPill>Used</StatusPill><StatusPill tone="warning">Expires soon</StatusPill><StatusPill tone="danger">Expired</StatusPill>
      </div>
      <div style={{ display: 'grid', gap: 8, marginBottom: 24 }}>
        <Button variant="secondary">Secondary</Button>
        <Button variant="danger">Danger</Button>
        <Button disabled>Need 40 more pts</Button>
        <Button loading>Loading</Button>
        <div style={{ display: 'flex', gap: 8 }}>
          <Button size="sm" variant="secondary">Small</Button>
          <Button size="sm">Small primary</Button>
          <Button size="sm" variant="ghost" onClick={() => setSheet(true)}>Open sheet</Button>
        </div>
      </div>
      <TextField label="Text field" value={text} onChange={setText} placeholder="Placeholder" hint="Helper text" />
      <div style={{ height: 16 }} />
      <TextField label="With error" value="abc" onChange={() => undefined} error="This is not valid." />
      <div style={{ height: 16 }} />
      <CodeInput value={code} onChange={setCode} />
      <div style={{ height: 24 }} />
      <Card><strong>Surface card</strong><p>Grey fill, radius 16.</p></Card>
      <div style={{ height: 8 }} />
      <Card tone="outline" to="/kit"><strong>Outline card (link)</strong></Card>
      <ul style={{ marginTop: 16 }}>
        <li><ListRow to="/kit" leading={<Icon name="map" />} title="List row" subtitle="With tile, subtitle and chevron" /></li>
        <li><ListRow title="Plain row" trailing={<CrowdBadge level={2} size="sm" />} /></li>
      </ul>
      <dl className="ui-kv"><KeyValueRow label="Label" value="Value" trailing={<StatusPill tone="success">Open</StatusPill>} /></dl>
      <div style={{ margin: '24px 0' }}><Skeleton height={120} radius={16} /></div>
      <SkeletonList rows={2} />
      <EmptyState title="No places match" message="Try a wider walking time." action={<Button size="sm" variant="secondary">Clear filters</Button>} />
      <ErrorRetry onRetry={() => toast('Retry')} message="Can’t reach UniGo." />
      <Sheet open={sheet} onClose={() => setSheet(false)} title="Bottom sheet" footer={<Button onClick={() => setSheet(false)}>Done</Button>}>
        <p>Sheet body content.</p>
      </Sheet>
    </Page>
  );
}
