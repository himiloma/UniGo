import { DAILY_REPORT_POINTS_CAP, DEMO_NOTE, POINTS_PER_REPORT, WELCOME_POINTS } from '../../../shared/constants';
import { Page } from '../../ui';
import './about.css';

export default function AboutPage() {
  return (
    <Page title="About UniGo" back={true}>
      <p className="about__notice" role="note">{DEMO_NOTE}</p>

      <section className="about__section">
        <h2>How UniGo works</h2>
        <ol className="about__steps">
          <li><strong>See how busy it is.</strong> Every study area and canteen shows a crowd level from 1 Empty to 5 Full, based on student reports from the last 30 minutes. With no recent report you see what is typical for the time of day.</li>
          <li><strong>Report what you see.</strong> HKU members earn {POINTS_PER_REPORT} points per report, up to {DAILY_REPORT_POINTS_CAP} points a day. Newer reports count more, and a report far from the others counts less.</li>
          <li><strong>Use your points.</strong> Redeem points for vouchers, or claim free student offers near campus. Both go to your Wallet as a QR pass that staff scan once.</li>
        </ol>
      </section>

      <section className="about__section">
        <h2>This is a course demo</h2>
        <ul className="about__list">
          <li>UniGo is a student course project. It is not an official HKU service.</li>
          <li>Rewards, offers and partner venues are illustrative. Vouchers and coupons have no real value and cannot be used in shops.</li>
          <li>No email is sent: the sign-in code is shown on screen as a “Simulated email”.</li>
          <li>New HKU accounts start with {WELCOME_POINTS} points so redemption can be shown.</li>
          <li>Crowd levels come from seeded and simulated reports, and all data can be reset at any time.</li>
        </ul>
      </section>

      <section className="about__section">
        <h2>Terms of use</h2>
        <ul className="about__list">
          <li>Report honestly, and only for places you are in.</li>
          <li>One account per person. Points have no cash value.</li>
          <li>Crowd levels are estimates from other students and may be wrong.</li>
        </ul>
      </section>

      <section className="about__section">
        <h2>Privacy</h2>
        <ul className="about__list">
          <li>We store your email address, the display name you choose, your reports, points and wallet items.</li>
          <li>Reports are shown to others only as a combined level, never with your name.</li>
          <li>We do not use GPS; your starting point is a preset you pick.</li>
          <li>One cookie keeps you signed in for 30 days. There is no tracking or advertising.</li>
        </ul>
      </section>
    </Page>
  );
}
