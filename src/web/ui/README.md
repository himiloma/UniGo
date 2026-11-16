# UI kit (`src/web/ui`)

Import everything from the folder: `import { Page, Button, CrowdBadge } from '../../ui';`
Styles are in `ui.css` (class prefix `ui-`) and use the variables of `../tokens.css`. Run `npm run dev` and open `/kit` to see every component (development only).

## Layout

| Component | Props | Notes |
|---|---|---|
| `Page` | `title?`, `back?`, `backLabel?`, `right?` (all passed to `AppBar`), `footer?: ReactNode`, `flush?: boolean`, `noBar?: boolean`, `className?`, `children` | The standard screen. `footer` is a sticky bottom area for the main action. `flush` removes the 24px side gutter. `noBar` hides the app bar. |
| `AppBar` | `title?: string`, `back?: string \| true \| () => void`, `backLabel?: string` (default "Back"), `right?: ReactNode` | Back arrow (44px) + large left title rendered as `<h1>`. `back="/home"` navigates there; `true` = browser back (falls back to `/`); a function is called. Normally used through `Page`. |
| `Sheet` | `open: boolean`, `onClose: () => void`, `title: string`, `footer?: ReactNode`, `children` | Modal bottom sheet. Closes on backdrop, close button, Escape; traps Tab; restores focus. |
| `StartingPointSheet` | `onClose: () => void` | The one picker for the user's saved starting point (saves through the API, updates the session). Mount only while open. |
| `ResultScreen` | `tone?: 'success' \| 'error' \| 'neutral'`, `icon?: IconName`, `title: string`, `message?: ReactNode`, `children?` (details block), `actions: ReactNode` | Full-screen outcome. Use instead of `Page`. Put `Button`s with `to` + `replace` in `actions`. |

## Actions

| Component | Props | Notes |
|---|---|---|
| `Button` | `variant?: 'primary' \| 'secondary' \| 'ghost' \| 'danger'`, `size?: 'md' \| 'sm'`, `loading?`, `disabled?`, `to?: string`, `replace?: boolean`, `href?: string`, `icon?: ReactNode`, `children`, plus native button props (`type`, `onClick`, …) | `md` = 52px, full width. `sm` = 44px pill, content width. `to` renders a router link; `href` renders an external link that opens in a new tab. `loading` shows a spinner and blocks clicks. Disabled label pattern: `Need 40 more pts`. |
| `Chip` | `children`, `tone?: 'neutral' \| 'brand' \| 'warning'`, `selected?`, `onClick?`, `icon?` | Without `onClick`: a static label ("Student offer"). With `onClick`: a 44px toggle button with `aria-pressed`. |
| `Tabs` | `tabs: { id, label }[]`, `value`, `onChange(id)`, `label: string` | Underlined tabs; generic over the id type; arrow keys move. |
| `Card` | `children`, `tone?: 'surface' \| 'outline' \| 'tint'`, `to?`, `onClick?`, `label?`, `className?` | Radius 16, padding 16. `to`/`onClick` make the whole card a link/button. |
| `ListRow` | `title`, `subtitle?`, `leading?`, `plainLeading?`, `trailing?`, `to?`, `onClick?`, `divider?` (default true) | `leading` sits in a 44px teal-tint tile unless `plainLeading`. Interactive rows get a chevron. Wrap rows in `<ul><li>`. |

## Forms

| Component | Props | Notes |
|---|---|---|
| `TextField` | `label`, `value`, `onChange(value)`, `error?: string \| null`, `hint?`, plus native input props (`type`, `placeholder`, `readOnly`, `maxLength`, `autoComplete`, …) | Label is always visible. `error` shows red text and sets `aria-invalid`. |
| `SearchField` | `label`, `value`, `onChange(value)`, `placeholder?` | 48px search box with a leading icon and a clear button; `label` is the accessible name and default placeholder. |
| `CodeInput` | `value`, `onChange(value)`, `onComplete?(value)`, `length?` (6), `label?`, `error?`, `autoFocus?`, `disabled?` | Digit boxes over one real input (paste and numeric keyboard work). |

## Status and data display

| Component | Props | Notes |
|---|---|---|
| `CrowdBadge` | `level: 1–5`, `typical?: boolean`, `size?: 'sm' \| 'md' \| 'lg'` | Always number + word + colour. Pass `typical={reading.source === 'typical'}` for the muted dashed style and show `TYPICAL_LABEL` next to it. |
| `StatusPill` | `tone?: 'success' \| 'neutral' \| 'warning' \| 'danger' \| 'brand'`, `children` | "Active", "Used", "Open", "Closed". |
| `KeyValueRow` | `label`, `value`, `trailing?` | Wrap rows in `<dl className="ui-kv">`. |
| `Icon` | `name: IconName`, `size?` (24), `label?`, `className?` | Inline SVG, `currentColor`. Decorative unless `label` is given. Names: back, chevron, chevron-down, arrow, close, check, plus, search, filter, pin, map, report, gift, wallet, clock, user, signout, info, alert, lock, wifi, power, quiet, group, external, refresh, list, qr, walk, percent, edit. |

## States (every data screen needs these)

| Component | Props | Notes |
|---|---|---|
| `Skeleton` | `width?`, `height?` (16), `radius?` (8) | One shimmer block. |
| `SkeletonGroup` | `children`, `label?` | Stacks skeletons and announces "Loading" once. |
| `SkeletonList` | `rows?` (4) | Ready-made list placeholder. |
| `EmptyState` | `title`, `message?`, `icon?: IconName`, `action?: ReactNode` | Nothing to show. |
| `ErrorRetry` | `onRetry`, `error?: unknown`, `message?` | Load failure; shows the `ApiError` message. |
| `LockedState` | `message?` | The one guest lock: "Verify your HKU email to unlock" + sign in again. Routes under `/report`, `/rewards`, `/wallet` get it from the router. |
| `ToastProvider` / `useToast()` | `toast(message, tone?: 'neutral' \| 'success' \| 'error')` | One toast at a time, 3.5 s. The provider is mounted in `App`. |

## Pattern

```tsx
export default function WalletPage() {
  const q = useLiveQuery(() => api.wallet.list(), []);
  return (
    <Page title="Wallet" back="/home">
      {q.loading ? <SkeletonList /> : q.error ? <ErrorRetry error={q.error} onRetry={q.reload} /> : /* … */ null}
    </Page>
  );
}
```
