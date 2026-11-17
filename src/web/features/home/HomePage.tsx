import { Link } from 'react-router-dom';
import { useSession, userInitial } from '../../session';
import { LogoSymbol, LogoWordmark } from '../auth/Logo';
import './home.css';

function HubRow({ to, icon, title, subtitle }: { to: string; icon: string; title: string; subtitle: string }) {
  return (
    <li>
      <Link className="home-row" to={to}>
        <img className="home-row__icon" src={icon} alt="" width={44} height={44} />
        <span className="home-row__title">{title}</span>
        <span className="home-row__subtitle">{subtitle}</span>
        <img className="home-row__open" src="/assets/home/open.svg" alt="" width={7.8} height={13.8} />
      </Link>
    </li>
  );
}

function HubCard({ to, icon, title, caption }: { to: string; icon: 'rewards' | 'wallet'; title: string; caption: string }) {
  return (
    <Link className="home-card" to={to}>
      <img className={`home-card__icon home-card__icon--${icon}`} src={`/assets/home/${icon}.svg`} alt="" />
      <span className="home-card__title">{title}</span>
      <span className="home-card__caption">{caption}</span>
    </Link>
  );
}

export default function HomePage() {
  const { user } = useSession();
  if (!user) return null; // guarded by the router

  return (
    <div className="home">
      <header className="home__header">
        <h1 className="home__logo">
          <LogoSymbol width={37} height={35} />
          <LogoWordmark width={85} height={26} />
        </h1>
        <Link className="home__profile" to="/profile" aria-label="Open profile">
          <span className="home__avatar" aria-hidden="true">{userInitial(user)}</span>
          Profile
        </Link>
      </header>

      <main className="home__main">
        <Link className="home-hero" to="/campus">
          <img className="home-hero__photo" src="/assets/home-hero.jpg" alt="" width={354} height={164} />
          <span className="home-hero__title">Campus Explorer</span>
          <span className="home-hero__subtitle">Find a place to study or eat on campus.</span>
          <img className="home-hero__arrow" src="/assets/home/explore.svg" alt="" width={34} height={34} />
        </Link>

        <ul className="home__rows">
          <HubRow to="/report" icon="/assets/home/report.svg" title="Report & Earn" subtitle="Report crowds and noise. Earn points." />
          <HubRow to="/beyond" icon="/assets/home/beyond.svg" title="Beyond Campus" subtitle="Find nearby food, drinks and study spots." />
        </ul>

        <section aria-labelledby="home-points">
          <h2 className="home__heading" id="home-points">Points &amp; coupons</h2>
          <div className="home__cards">
            <HubCard to="/rewards" icon="rewards" title="Rewards" caption="Use your points" />
            <HubCard to="/wallet" icon="wallet" title="Wallet" caption="Your saved coupons" />
          </div>
        </section>
      </main>
    </div>
  );
}
