import { Link } from 'react-router-dom';
import { LogoSymbol, LogoWordmark } from './Logo';
import './auth.css';

export default function WelcomePage() {
  return (
    <div className="auth-screen auth-screen--welcome">
      <main className="auth-screen__frame auth-welcome">
        <div className="auth-welcome__logo">
          <LogoSymbol width={138} height={129.6} />
          <LogoWordmark width={176} height={52} />
        </div>
        <h1 className="auth-welcome__headline">
          Find your place
          <br />
          on campus.
        </h1>
        <Link className="auth-btn" to="/signin">
          Get started
        </Link>
      </main>
    </div>
  );
}
