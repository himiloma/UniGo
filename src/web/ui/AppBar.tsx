import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Icon } from './Icon';

export interface AppBarProps {
  /** Large left-aligned page title (rendered as the page's <h1>). */
  title?: string;
  /** Route to go to (e.g. "/home"), `true` for browser back (falls back to "/"), or a custom handler. Omit for no back arrow. */
  back?: string | true | (() => void);
  /** Accessible name of the back button. Default "Back". */
  backLabel?: string;
  /** Right-aligned slot (icon button, chip, …). */
  right?: ReactNode;
}

export function AppBar({ title, back, backLabel = 'Back', right }: AppBarProps) {
  const navigate = useNavigate();
  const goBack = () => {
    if (typeof back === 'function') back();
    else if (back === true) {
      // React Router keeps the entry index in history.state; with nothing to go back to, go to the start.
      if ((window.history.state as { idx?: number } | null)?.idx) navigate(-1);
      else navigate('/');
    }
    else if (back) navigate(back);
  };
  return (
    <header className={`ui-appbar${back ? '' : ' ui-appbar--no-back'}`}>
      {back && (
        <button type="button" className="ui-appbar__back" onClick={goBack} aria-label={backLabel}>
          <Icon name="back" />
        </button>
      )}
      {title ? <h1 className="ui-appbar__title">{title}</h1> : <span className="ui-appbar__title" />}
      {right && <div className="ui-appbar__right">{right}</div>}
    </header>
  );
}
