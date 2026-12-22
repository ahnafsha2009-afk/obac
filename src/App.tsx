import { useCallback, useEffect, useState } from 'react';
import { MotionConfig, AnimatePresence, motion } from 'framer-motion';
import type { User } from 'firebase/auth';
import type { NdcacSnapshot } from './types/ndcac';
import { DEFAULT_OBAC_SNAPSHOT } from './lib/defaultData';
import { PAGE_TRANSITION } from './lib/motion';
import {
  auth,
  onAuthStateChanged,
  subscribePublicContent,
  testConnection,
} from './lib/firebase';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { AdminPanel } from './components/AdminPanel';
import { HomePage } from './pages/HomePage';
import { EditorialPage } from './pages/EditorialPage';
import { AdministrationPage } from './pages/AdministrationPage';
import { GalleryPage } from './pages/GalleryPage';
import { ActivitiesPage } from './pages/ActivitiesPage';
import { UpcomingNafPage } from './pages/UpcomingNafPage';
import { NafSegmentRegisterPage } from './pages/NafSegmentRegisterPage';
import { MyRegistrationsPage } from './pages/MyRegistrationsPage';
import { NafTicketPage } from './pages/NafTicketPage';
import { NafScannerPage } from './pages/NafScannerPage';

function routeFromLocation(): string {
  const pathClean = window.location.pathname.replace(/\/+$/, '').toLowerCase();
  if (pathClean === '/scanner') return 'naf-scanner';
  const raw = window.location.hash.replace(/^#\/?/, '').trim();
  if (!raw) return 'home';
  const [path] = raw.split('?');
  const normalized = path.trim() || 'home';
  if (normalized === 'scanner') return 'naf-scanner';
  return normalized;
}

export default function App() {
  const [data, setData] = useState<NdcacSnapshot>(DEFAULT_OBAC_SNAPSHOT);
  const [activeRoute, setActiveRoute] = useState<string>(() => routeFromLocation());
  const [adminSessionToken, setAdminSessionToken] = useState<string | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);

  const loadFromServer = useCallback(async () => {
    try {
      const res = await fetch('/api/content', { cache: 'no-store' });
      if (!res.ok) return;
      const json = (await res.json()) as Partial<NdcacSnapshot>;
      setData((prev) => ({
        siteContent: json.siteContent
          ? {
              ...prev.siteContent,
              ...json.siteContent,
              heroSlides: Array.isArray(json.siteContent.heroSlides)
                ? json.siteContent.heroSlides
                : prev.siteContent.heroSlides,
            }
          : prev.siteContent,
        pages: Array.isArray(json.pages) ? json.pages : prev.pages,
        gallery: Array.isArray(json.gallery) && json.gallery.length ? json.gallery : prev.gallery,
        activities: Array.isArray(json.activities) && json.activities.length ? json.activities : prev.activities,
      }));
    } catch {
      // Fall back to default/cached snapshot cleanly
    }
  }, []);

  useEffect(() => {
    loadFromServer();
    testConnection();

    const unsubAuth = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
    });

    // Real-time Firestore updates for all visitors when data exists in Firestore
    const unsubLive = subscribePublicContent(
      {
        siteContent: (siteContent) => {
          setData((prev) => ({
            ...prev,
            siteContent: { ...prev.siteContent, ...siteContent },
          }));
        },
        pages: (pages) => {
          setData((prev) => ({ ...prev, pages }));
        },
        gallery: (gallery) => {
          if (gallery.length > 0) setData((prev) => ({ ...prev, gallery }));
        },
        activities: (activities) => {
          if (activities.length > 0) setData((prev) => ({ ...prev, activities }));
        },
      },
      () => {
        // Ignore silent empty-collection or offline listener errors gracefully
      }
    );

    const onLocationChange = () => setActiveRoute(routeFromLocation());
    window.addEventListener('hashchange', onLocationChange);
    window.addEventListener('popstate', onLocationChange);

    return () => {
      unsubAuth();
      unsubLive();
      window.removeEventListener('hashchange', onLocationChange);
      window.removeEventListener('popstate', onLocationChange);
    };
  }, [loadFromServer]);

  const navigate = useCallback((route: string) => {
    const clean = route.replace(/^#\/?/, '').replace(/^\/+/, '').trim() || 'home';
    const [pathOnly] = clean.split('?');
    const target = pathOnly.trim() || 'home';
    if (target === 'scanner' || target === 'naf-scanner') {
      setActiveRoute('naf-scanner');
      window.history.pushState({}, '', '/scanner');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setActiveRoute(target);
    const nextUrl = clean === 'home' ? '/' : `/#/${clean}`;
    if (window.location.pathname !== '/') {
      window.history.pushState({}, '', nextUrl);
    } else {
      window.location.hash = clean === 'home' ? '' : `#/${clean}`;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const renderPage = () => {
    if (activeRoute === 'admin') {
      return (
        <AdminPanel
          data={data}
          sessionToken={adminSessionToken}
          onSessionToken={setAdminSessionToken}
          onRefreshData={loadFromServer}
          onBackHome={() => navigate('home')}
          firebaseUser={firebaseUser}
        />
      );
    }

    if (activeRoute === 'about') {
      return (
        <EditorialPage
          kicker="Our Story"
          title={data.siteContent.aboutTitle}
          subtitle={data.siteContent.aboutSubtitle}
          body={data.siteContent.aboutBody}
          imageUrl={data.siteContent.aboutImageUrl}
          ctaLabel="Explore Indoor & Outdoor"
          onCtaClick={() => navigate('indoor-outdoor')}
        />
      );
    }

    if (activeRoute === 'community') {
      return (
        <EditorialPage
          kicker="Members & Culture"
          title={data.siteContent.communityTitle}
          subtitle={data.siteContent.communitySubtitle}
          body={data.siteContent.communityBody}
          imageUrl={data.siteContent.communityImageUrl}
          ctaLabel="Browse Gallery"
          onCtaClick={() => navigate('gallery')}
        />
      );
    }

    if (activeRoute === 'alumni') {
      return (
        <EditorialPage
          kicker="Generations"
          title={data.siteContent.alumniTitle}
          subtitle={data.siteContent.alumniSubtitle}
          body={data.siteContent.alumniBody}
          imageUrl={data.siteContent.alumniImageUrl}
          ctaLabel="Meet Administration"
          onCtaClick={() => navigate('administration')}
        />
      );
    }

    if (activeRoute === 'administration') {
      return <AdministrationPage siteContent={data.siteContent} />;
    }

    if (activeRoute === 'gallery') {
      return <GalleryPage gallery={data.gallery} />;
    }

    if (activeRoute === 'indoor-outdoor') {
      return <ActivitiesPage activities={data.activities} />;
    }

    if (activeRoute === 'upcoming-naf' || activeRoute === 'page/upcoming-naf') {
      return <UpcomingNafPage onNavigate={navigate} />;
    }

    if (activeRoute.startsWith('naf/segment/')) {
      const segSlug = activeRoute.slice('naf/segment/'.length).trim();
      return (
        <NafSegmentRegisterPage
          slug={segSlug}
          firebaseUser={firebaseUser}
          onNavigate={navigate}
        />
      );
    }

    if (activeRoute === 'my-registrations') {
      return (
        <MyRegistrationsPage
          firebaseUser={firebaseUser}
          onNavigate={navigate}
        />
      );
    }

    if (activeRoute === 'naf-ticket') {
      return <NafTicketPage onBack={() => navigate('upcoming-naf')} />;
    }

    if (activeRoute === 'naf-scanner') {
      return <NafScannerPage onBack={() => navigate('upcoming-naf')} />;
    }

    if (activeRoute.startsWith('page/')) {
      const slug = activeRoute.slice(5);
      const custom = data.pages.find((p) => p.slug === slug && p.visible);
      if (custom) {
        return (
          <EditorialPage
            kicker="OBAC Page"
            title={custom.title}
            subtitle={custom.summary}
            body={custom.body}
            imageUrl={custom.imageUrl || undefined}
            ctaLabel="Back to Home"
            onCtaClick={() => navigate('home')}
          />
        );
      }
    }

    return (
      <HomePage
        siteContent={data.siteContent}
        gallery={data.gallery}
        activities={data.activities}
        onNavigate={navigate}
      />
    );
  };

  const isStandaloneView = activeRoute === 'naf-scanner' || activeRoute === 'naf-ticket';

  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <div className="flex min-h-screen flex-col bg-[#081711] text-[#F2F7F4]">
          {!isStandaloneView && (
            <Header
              activeRoute={activeRoute}
              onNavigate={navigate}
              onOpenAdmin={() => navigate('admin')}
              customPages={data.pages}
              isAdminAuthed={Boolean(adminSessionToken)}
            />
          )}

          <main className="flex-1">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeRoute}
                variants={PAGE_TRANSITION}
                initial="initial"
                animate="animate"
                exit="exit"
              >
                {renderPage()}
              </motion.div>
            </AnimatePresence>
          </main>

          {!isStandaloneView && (
            <Footer
              facebookUrl={data.siteContent.facebookUrl}
              instagramUrl={data.siteContent.instagramUrl}
            />
          )}
        </div>
      </MotionConfig>
    </ErrorBoundary>
  );
}
