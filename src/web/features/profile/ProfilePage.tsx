import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ROLE_LABELS } from '../../../shared/constants';
import { useSession, userInitial } from '../../session';
import { loadBirthdayLabel } from '../auth/birthday';
import './profile.css';

export default function ProfilePage() {
  const { user, signOut } = useSession();
  const navigate = useNavigate();
  const [leaving, setLeaving] = useState(false);
  const [birthday] = useState(loadBirthdayLabel);
  if (!user) return null; // guarded by the router

  return (
    <div className="profile">
      <div className="profile__frame">
        <header>
          <button type="button" className="profile__back" onClick={() => navigate('/home')} aria-label="Back">
            <img src="/assets/profile/back.svg" alt="" width={48} height={44} />
          </button>
          <h1 className="profile__title">Profile</h1>
        </header>

        <main className="profile__main">
          <section className="profile-id" aria-label="Account">
            <span className="profile-id__avatar" aria-hidden="true">{userInitial(user)}</span>
            <h2 className="profile-id__name">{user.displayName}</h2>
            <p className="profile-id__role">{ROLE_LABELS[user.role]}</p>
          </section>

          <h2 className="profile__heading">Account details</h2>
          <dl className="profile__details">
            <div className="profile-detail">
              <dt>Verified email</dt>
              <dd>{user.email}</dd>
              <img className="profile-detail__check" src="/assets/profile/verified.svg" alt="Verified" width={27} height={27} />
            </div>
            <div className="profile-detail">
              <dt>Birthday</dt>
              <dd>{birthday ?? 'Not added'}</dd>
            </div>
          </dl>

          <button
            type="button"
            className="profile__signout"
            disabled={leaving}
            onClick={() => {
              setLeaving(true);
              void signOut(); // the router guard then shows Welcome
            }}
          >
            <img src="/assets/profile/signout.svg" alt="" width={19.8} height={19.8} />
            Sign out
          </button>
        </main>
      </div>

      {/* Not in the prototype frame: the presenter's way to the pages that have no frame. */}
      <nav className="profile-more" aria-labelledby="profile-more">
        <h2 id="profile-more">More</h2>
        <ul>
          <li><Link to="/pair">Pair devices</Link></li>
          <li><Link to="/demo">Demo tools</Link></li>
          <li><Link to="/about">About UniGo</Link></li>
        </ul>
      </nav>
    </div>
  );
}
