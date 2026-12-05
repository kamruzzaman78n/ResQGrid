import { useCallback, useEffect, useRef, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { apiRequest, setAuthToken } from './lib/api';
import {
  BANGLADESH_PRESET_LOCATIONS,
  resolveLocationContext,
  searchBangladeshPlace,
  type UserLocationContext,
} from './lib/location';
import type { AuthUser, PublicOverview } from './types';
import { LandingPage } from './components/LandingPage';
import { AuthModal } from './components/AuthModal';
import { DashboardWorkspace } from './components/DashboardWorkspace';
import { OfflineIndicator } from './components/OfflineIndicator';

const GOOGLE_MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';

export default function App() {
  const [isDark, setIsDark] = useState(true);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [overview, setOverview] = useState<PublicOverview | null>(null);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register' | 'claim-admin' | null>(null);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  const [userLocation, setUserLocation] = useState<UserLocationContext | null>(null);
  const [locationLocating, setLocationLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const userLocationRef = useRef<UserLocationContext | null>(null);
  userLocationRef.current = userLocation;

  useEffect(() => {
    const onQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [isDark]);

  const fetchOverview = useCallback(async () => {
    try {
      const data = await apiRequest<PublicOverview>('/api/public/overview');
      setOverview(data);
    } catch {
      // Keep previously loaded overview if offline
    }
  }, []);

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  const detectGpsLocation = useCallback(
    async (fallbackRegion?: string | null) => {
      if (!('geolocation' in navigator)) {
        setLocationError('এই ব্রাউজারে ডিভাইসের GPS সুবিধা পাওয়া যায়নি—উপরে আপনার এলাকা নির্বাচন করুন।');
        if (!userLocationRef.current) {
          const regionQuery = fallbackRegion?.trim() || 'ঢাকা';
          const fallback = await searchBangladeshPlace(regionQuery);
          if (fallback) setUserLocation(fallback);
        }
        return;
      }

      setLocationLocating(true);
      setLocationError(null);
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          try {
            const ctx = await resolveLocationContext(pos.coords.latitude, pos.coords.longitude, {
              accuracy: pos.coords.accuracy,
              isDeviceGps: true,
              presetId: 'live',
            });
            setUserLocation(ctx);
          } finally {
            setLocationLocating(false);
          }
        },
        async (err) => {
          setLocationLocating(false);
          if (!userLocationRef.current) {
            const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
            const regionQuery =
              fallbackRegion?.trim() || (tz.toLowerCase().includes('dhaka') ? 'ঢাকা' : 'ঢাকা');
            const fallback = await searchBangladeshPlace(regionQuery);
            if (fallback) setUserLocation(fallback);
          }
          if (err.code === err.PERMISSION_DENIED) {
            setLocationError('ব্রাউজারে GPS অনুমতি বন্ধ আছে—উপরে তালিকা থেকে সাভার/ঢাকা বা এলাকা বেছে নিন।');
          } else {
            setLocationError('এই মুহূর্তে GPS সিগন্যাল পাওয়া যায়নি—উপর থেকে আপনার এলাকা নির্বাচন করুন।');
          }
        },
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 10000 }
      );
    },
    []
  );

  // Detect current location on first visit
  useEffect(() => {
    void detectGpsLocation(null);
  }, [detectGpsLocation]);

  // Re-detect device GPS (or apply user's profile region fallback) whenever a user logs in
  const lastAuthedIdRef = useRef<number | null>(null);
  useEffect(() => {
    if (!user) {
      lastAuthedIdRef.current = null;
      return;
    }
    if (lastAuthedIdRef.current !== user.id) {
      lastAuthedIdRef.current = user.id;
      void detectGpsLocation(user.region);
    }
  }, [user, detectGpsLocation]);

  const handleSelectPresetLocation = useCallback(
    async (presetId: string) => {
      if (presetId === 'live') {
        await detectGpsLocation(user?.region);
        return;
      }
      const match = BANGLADESH_PRESET_LOCATIONS.find((p) => p.id === presetId);
      if (!match) return;
      setLocationError(null);
      setLocationLocating(true);
      try {
        const ctx = await resolveLocationContext(match.lat, match.lng, {
          overridePlaceName: match.name,
          overrideAddress: `${match.name}, বাংলাদেশ`,
          accuracy: 400,
          isDeviceGps: false,
          presetId: match.id,
        });
        setUserLocation(ctx);
      } finally {
        setLocationLocating(false);
      }
    },
    [detectGpsLocation, user?.region]
  );

  const handleSearchCustomLocation = useCallback(async (query: string): Promise<boolean> => {
    setLocationError(null);
    setLocationLocating(true);
    try {
      const ctx = await searchBangladeshPlace(query);
      if (ctx) {
        setUserLocation(ctx);
        return true;
      }
      return false;
    } finally {
      setLocationLocating(false);
    }
  }, []);

  const handleSyncMapLocation = useCallback((loc: UserLocationContext) => {
    setLocationError(null);
    setUserLocation((prev) => {
      if (
        prev &&
        Math.abs(prev.lat - loc.lat) < 0.0001 &&
        Math.abs(prev.lng - loc.lng) < 0.0001 &&
        prev.placeName === loc.placeName &&
        prev.nearbyHospitals.length === loc.nearbyHospitals.length
      ) {
        return prev;
      }
      return loc;
    });
  }, []);

  const content = (
    <>
      {gmpQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {user ? (
        <DashboardWorkspace
          user={user}
          overview={overview}
          isDark={isDark}
          onToggleTheme={() => setIsDark((d) => !d)}
          onUserUpdate={setUser}
          onRefreshPublic={fetchOverview}
          onLogout={() => {
            setAuthToken(null);
            setUser(null);
          }}
          userLocation={userLocation}
          locationLocating={locationLocating}
          locationError={locationError}
          onRefreshGps={() => void detectGpsLocation(user.region)}
          onSelectPresetLocation={handleSelectPresetLocation}
          onSearchCustomLocation={handleSearchCustomLocation}
          onSyncMapLocation={handleSyncMapLocation}
        />
      ) : (
        <LandingPage
          overview={overview}
          isDark={isDark}
          onToggleTheme={() => setIsDark((d) => !d)}
          onOpenAuth={(mode) => setAuthModalMode(mode)}
          userLocation={userLocation}
          locationLocating={locationLocating}
          locationError={locationError}
          onRefreshGps={() => void detectGpsLocation(null)}
          onSelectPresetLocation={handleSelectPresetLocation}
          onSearchCustomLocation={handleSearchCustomLocation}
          onSyncMapLocation={handleSyncMapLocation}
        />
      )}

      {authModalMode && (
        <AuthModal
          initialMode={authModalMode}
          onClose={() => setAuthModalMode(null)}
          onSuccess={(authedUser) => {
            setUser(authedUser);
            setAuthModalMode(null);
          }}
        />
      )}

      <OfflineIndicator />
    </>
  );

  if (!GOOGLE_MAPS_API_KEY) {
    return content;
  }

  return (
    <APIProvider
      apiKey={GOOGLE_MAPS_API_KEY}
      libraries={['places', 'marker', 'routes']}
      language="bn"
      region="BD"
    >
      {content}
    </APIProvider>
  );
}
