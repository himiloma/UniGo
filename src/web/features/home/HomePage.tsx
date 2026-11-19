import { Link } from 'react-router-dom';
import { DEMO_NOTE } from '../../../shared/constants';
import { formatPoints } from '../../format';
import { useLive } from '../../live';
import { useSession, userInitial } from '../../session';
import { Icon, type IconName } from '../../ui';
import './home.css';

function HubRow({ to, icon, title, subtitle }: { to: string; icon: IconName; title: string; subtitle: string }) {
  return (
    <li>
      <Link className="home-row" to={to}>
        <span className="home-row__tile"><Icon name={icon} /></span>
        <span className="home-row__main">
          <span className="home-row__text">
            <span className="home-row__title">{title}</span>
            <span className="home-row__subtitle">{subtitle}</span>
          </span>
          <Icon name="chevron" size={20} />
        </span>
      </Link>
    </li>
  );
}

function HubCard({ to, icon, title, caption, value }: { to: string; icon: IconName; title: string; caption: string; value: React.ReactNode }) {
  return (
    <Link className="home-card" to={to}>
      <span className="home-card__top">
        <Icon name={icon} size={22} className="home-card__icon" />
        <span className="home-card__value">{value}</span>
      </span>
      <span className="home-card__title">{title}</span>
      <span className="home-card__caption">{caption}</span>
    </Link>
  );
}

export default function HomePage() {
  const { user } = useSession();
  const { balance, walletActiveCount } = useLive();
  if (!user) return null; // guarded by the router
  const isHku = user.role === 'hku';
  const locked = <Icon name="lock" size={18} label="HKU members only" />;

  return (
    <div className="home">
      <header className="home__header">
        <h1 className="home__logo">
          <img src="/assets/logo-symbol.png" alt="" width={37} height={37} />
          <img src="/assets/logo-wordmark.png" alt="UniGo" width={85} height={24} />
        </h1>
        <Link className="home__profile" to="/profile" aria-label="Open profile">
          <span className="home__avatar" aria-hidden="true">{userInitial(user)}</span>
          Profile
        </Link>
      </header>

      <main className="home__main">
        <Link className="home-hero" to="/campus">
          <img className="home-hero__photo" src="/assets/home-hero.jpg" alt="" width={354} height={164} />
          <span className="home-hero__body">
            <span className="home-hero__text">
              <span className="home-hero__title">Campus Explorer</span>
              <span className="home-hero__subtitle">Find a place to study or eat on campus.</span>
            </span>
            <span className="home-hero__arrow"><Icon name="arrow" size={20} /></span>
          </span>
        </Link>

        <ul className="home__rows">
          <HubRow to="/report" icon="report" title="Report & Earn" subtitle="Report crowds and noise. Earn points." />
          <HubRow to="/beyond" icon="map" title="Beyond Campus" subtitle="Find nearby food, drinks and study spots." />
        </ul>

        <section aria-labelledby="home-points">
          <h2 className="home__heading" id="home-points">Points &amp; coupons</h2>
          <div className="home__cards">
            <HubCard
              to="/rewards"
              icon="gift"
              title="Rewards"
              caption="Use your points"
              value={isHku ? formatPoints(balance) : locked}
            />
            <HubCard
              to="/wallet"
              icon="wallet"
              title="Wallet"
              caption="Your saved coupons"
              value={isHku ? (walletActiveCount > 0 ? `${walletActiveCount} active` : null) : locked}
            />
          </div>
        </section>
      </main>

      <footer className="home__footer">
        <p>{DEMO_NOTE}</p>
        <p className="home__links">
          <Link to="/about">About UniGo</Link>
          <span aria-hidden="true">·</span>
          <Link to="/demo">Demo tools</Link>
          <span aria-hidden="true">·</span>
          <Link to="/pair">Pair devices</Link>
        </p>
      </footer>
    </div>
  );
}
