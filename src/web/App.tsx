// Router: every route of DECISIONS §3 -> a lazy page component (table in docs/ROUTES.md).
import { Component, Suspense, lazy, useEffect, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { LiveProvider } from './live';
import { PairIndicator } from './pair/PairIndicator';
import { PairProvider } from './pair/PairProvider';
import { SessionProvider, useSession } from './session';
import { Button, EmptyState, LockedState, Page, SkeletonList, ToastProvider } from './ui';

// auth
const WelcomePage = lazy(() => import('./features/auth/WelcomePage'));
const SignInPage = lazy(() => import('./features/auth/SignInPage'));
const VerifyPage = lazy(() => import('./features/auth/VerifyPage'));
const SetupPage = lazy(() => import('./features/auth/SetupPage'));
// home, profile, about
const HomePage = lazy(() => import('./features/home/HomePage'));
const ProfilePage = lazy(() => import('./features/profile/ProfilePage'));
const AboutPage = lazy(() => import('./features/about/AboutPage'));
// campus
const CampusMapPage = lazy(() => import('./features/campus/CampusMapPage'));
const BuildingPage = lazy(() => import('./features/campus/BuildingPage'));
const AreaPage = lazy(() => import('./features/campus/AreaPage'));
const RoutePage = lazy(() => import('./features/campus/RoutePage'));
// report
const ReportPickPage = lazy(() => import('./features/report/ReportPickPage'));
const ReportBuildingPage = lazy(() => import('./features/report/ReportBuildingPage'));
const ReportFormPage = lazy(() => import('./features/report/ReportFormPage'));
const ReportDonePage = lazy(() => import('./features/report/ReportDonePage'));
// rewards + wallet
const RewardsPage = lazy(() => import('./features/rewards/RewardsPage'));
const RewardDetailPage = lazy(() => import('./features/rewards/RewardDetailPage'));
const WalletPage = lazy(() => import('./features/wallet/WalletPage'));
const WalletItemPage = lazy(() => import('./features/wallet/WalletItemPage'));
// beyond campus
const BeyondPage = lazy(() => import('./features/beyond/BeyondPage'));
const BeyondLocationPage = lazy(() => import('./features/beyond/LocationPage'));
const BeyondStationPage = lazy(() => import('./features/beyond/StationPage'));
const BeyondFiltersPage = lazy(() => import('./features/beyond/FiltersPage'));
const BeyondSearchPage = lazy(() => import('./features/beyond/SearchPage'));
const PlacePage = lazy(() => import('./features/beyond/PlacePage'));
const MenuPage = lazy(() => import('./features/beyond/MenuPage'));
const OfferPage = lazy(() => import('./features/beyond/OfferPage'));
// staff + demo
const StaffPage = lazy(() => import('./features/staff/StaffPage'));
const DemoPage = lazy(() => import('./features/demo/DemoPage'));
const PairPage = lazy(() => import('./features/pair/PairPage'));

// UI kit gallery, development only
const KitPage = import.meta.env.DEV ? lazy(() => import('./ui/KitPage')) : null;

function PageFallback() {
  return (
    <Page noBar>
      <div style={{ paddingTop: 96 }}>
        <SkeletonList rows={5} />
      </div>
    </Page>
  );
}

/** Welcome / sign-in / verify: signed-in users are sent on to the app. */
function SignedOutOnly() {
  const { user, loading } = useSession();
  if (loading) return <PageFallback />;
  if (user) return <Navigate to={user.displayName ? '/home' : '/setup'} replace />;
  return <Outlet />;
}

/** Any signed-in user. `allowUnnamed` is for /setup itself. */
function RequireUser({ allowUnnamed = false }: { allowUnnamed?: boolean }) {
  const { user, loading } = useSession();
  if (loading) return <PageFallback />;
  if (!user) return <Navigate to="/" replace />;
  if (!user.displayName && !allowUnnamed) return <Navigate to="/setup" replace />;
  if (user.displayName && allowUnnamed) return <Navigate to="/home" replace />;
  return <Outlet />;
}

/** HKU members only; guests see the shared locked state (DECISIONS §4). */
function HkuOnly({ title }: { title: string }) {
  const { user } = useSession();
  if (user?.role === 'hku') return <Outlet />;
  return (
    <Page title={title} back="/home">
      <LockedState />
    </Page>
  );
}

/** Last resort: a crash in any page shows a way out instead of a blank screen. */
class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <Page noBar>
        <EmptyState
          icon="alert"
          title="Something went wrong"
          message="This screen hit a problem. Reloading usually fixes it."
          action={<Button size="sm" onClick={() => window.location.assign('/')}>Reload UniGo</Button>}
        />
      </Page>
    );
  }
}

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export function App() {
  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <SessionProvider>
        <LiveProvider>
          <ToastProvider>
          <PairProvider>
            <ScrollToTop />
            <div className="phone">
              <PairIndicator />
              <ErrorBoundary>
              <Suspense fallback={<PageFallback />}>
                <Routes>
                  <Route element={<SignedOutOnly />}>
                    <Route path="/" element={<WelcomePage />} />
                    <Route path="/signin" element={<SignInPage />} />
                    <Route path="/verify" element={<VerifyPage />} />
                  </Route>

                  <Route element={<RequireUser allowUnnamed />}>
                    <Route path="/setup" element={<SetupPage />} />
                  </Route>

                  <Route element={<RequireUser />}>
                    <Route path="/home" element={<HomePage />} />
                    <Route path="/profile" element={<ProfilePage />} />

                    <Route path="/campus" element={<CampusMapPage />} />
                    <Route path="/campus/b/:buildingId" element={<BuildingPage />} />
                    <Route path="/campus/area/:areaId" element={<AreaPage />} />
                    <Route path="/campus/area/:areaId/route" element={<RoutePage />} />

                    <Route path="/beyond" element={<BeyondPage />} />
                    <Route path="/beyond/location" element={<BeyondLocationPage />} />
                    <Route path="/beyond/location/:areaId" element={<BeyondStationPage />} />
                    <Route path="/beyond/filters" element={<BeyondFiltersPage />} />
                    <Route path="/beyond/search" element={<BeyondSearchPage />} />
                    <Route path="/beyond/places/:placeId" element={<PlacePage />} />
                    <Route path="/beyond/places/:placeId/menu" element={<MenuPage />} />
                    <Route path="/offers/:offerId" element={<OfferPage />} />

                    <Route element={<HkuOnly title="Report & Earn" />}>
                      <Route path="/report" element={<ReportPickPage />} />
                      <Route path="/report/b/:buildingId" element={<ReportBuildingPage />} />
                      <Route path="/report/:areaId" element={<ReportFormPage />} />
                      <Route path="/report/:areaId/done" element={<ReportDonePage />} />
                    </Route>
                    <Route element={<HkuOnly title="Rewards" />}>
                      <Route path="/rewards" element={<RewardsPage />} />
                      <Route path="/rewards/:rewardId" element={<RewardDetailPage />} />
                    </Route>
                    <Route element={<HkuOnly title="Wallet" />}>
                      <Route path="/wallet" element={<WalletPage />} />
                      <Route path="/wallet/:itemId" element={<WalletItemPage />} />
                    </Route>
                  </Route>

                  {/* Public: merchants and the presenter open these without an account. */}
                  <Route path="/staff" element={<StaffPage />} />
                  <Route path="/demo" element={<DemoPage />} />
                  <Route path="/about" element={<AboutPage />} />
                  <Route path="/pair" element={<PairPage />} />

                  {KitPage && <Route path="/kit" element={<KitPage />} />}
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </Suspense>
              </ErrorBoundary>
            </div>
          </PairProvider>
          </ToastProvider>
        </LiveProvider>
      </SessionProvider>
    </BrowserRouter>
  );
}
