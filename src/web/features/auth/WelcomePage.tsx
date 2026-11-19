import { Link } from 'react-router-dom';
import { Button } from '../../ui';
import './auth.css';

export default function WelcomePage() {
  return (
    <div className="auth-welcome">
      <main className="auth-welcome__main">
        <div className="auth-welcome__logo">
          <img src="/assets/logo-symbol.png" alt="" width={112} height={113} />
          <img src="/assets/logo-wordmark.png" alt="UniGo" width={144} height={41} />
        </div>
        <h1 className="auth-welcome__headline">
          Find your place
          <br />
          on campus.
        </h1>
        <p className="auth-welcome__lead">See how busy study spots and canteens are right now, share what you see and earn rewards.</p>
      </main>
      <footer className="auth-welcome__footer">
        <Button to="/signin">Get started</Button>
        <p className="auth-welcome__about">
          <Link to="/about">How UniGo works</Link>
          <span aria-hidden="true">·</span>
          <Link to="/pair">Pair with another device</Link>
        </p>
      </footer>
    </div>
  );
}
