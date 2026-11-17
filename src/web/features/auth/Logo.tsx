// The UniGo symbol and wordmark, cropped out of the one logo sheet exactly as in the prototype frames.
import './logo.css';

const SHEET = '/assets/auth/logo-sprite.png';

export function LogoSymbol({ width, height }: { width: number; height: number }) {
  return (
    <span className="auth-logo auth-logo--symbol" style={{ width, height }} aria-hidden="true">
      <img src={SHEET} alt="" />
    </span>
  );
}

export function LogoWordmark({ width, height }: { width: number; height: number }) {
  return (
    <span className="auth-logo auth-logo--wordmark" style={{ width, height }} role="img" aria-label="UniGo">
      <img src={SHEET} alt="" />
    </span>
  );
}
