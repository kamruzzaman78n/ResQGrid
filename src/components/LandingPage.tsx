import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  Cpu,
  Globe2,
  Home,
  Menu,
  Package,
  Shield,
  Users,
  X,
} from 'lucide-react';
import type { PublicOverview } from '../types';
import type { HospitalEntry } from '../data/emergencyDirectory';
import { apiRequest } from '../lib/api';
import { CATEGORY_BN, SEVERITY_BN, STATUS_BN, formatBnNumber, labelBn } from '../lib/bnLabels';
import { formatDistanceBn, haversineKm, type UserLocationContext } from '../lib/location';
import { DisasterMap, type MapFocusTarget } from './DisasterMap';
import { EmergencyHotlinesAndHospitalsSection } from './EmergencyHotlinesAndHospitalsSection';
import { FirstAidAndGeminiSection } from './FirstAidAndGeminiSection';
import { LocationContextBar } from './LocationContextBar';
import { ProjectZipButton } from './ProjectZipButton';
import { ThemeToggle } from './ThemeToggle';
import { PWAInstallButton } from './PWAInstallButton';

interface LandingPageProps {
  overview: PublicOverview | null;
  isDark: boolean;
  onToggleTheme: () => void;
  onOpenAuth: (mode: 'login' | 'register' | 'claim-admin') => void;
  userLocation?: UserLocationContext | null;
  locationLocating?: boolean;
  locationError?: string | null;
  onRefreshGps?: () => void;
  onSelectPresetLocation?: (presetId: string) => void | Promise<void>;
  onSearchCustomLocation?: (query: string) => Promise<boolean>;
  onSyncMapLocation?: (loc: UserLocationContext) => void;
}

const FAQS = [
  {
    q: 'ResQGrid কীভাবে এআই-এর পরামর্শ এবং দুর্যোগ কর্তৃপক্ষের চূড়ান্ত সিদ্ধান্তকে আলাদা রাখে?',
    a: 'গুগল জেমিনি এআই থেকে পাওয়া প্রতিটি বিশ্লেষণ—যেমন ঘটনার শ্রেণিবিন্যাস, রিপোর্ট সারসংক্ষেপ এবং চাহিদা প্রাক্কলন—স্পষ্টভাবে "পরামর্শমূলক তথ্য" হিসেবে চিহ্নিত থাকে। যেকোনো জরুরি সতর্কবার্তা বা ত্রাণ বরাদ্দ কার্যকর করার আগে অনুমোদিত দুর্যোগ কর্তৃপক্ষের মানবিক যাচাই ও অনুমোদন বাধ্যতামূলক।',
  },
  {
    q: 'সাধারণ নাগরিক বা স্বেচ্ছাসেবকদের ব্যক্তিগত ঠিকানা কি পাবলিক ম্যাপে প্রদর্শিত হয়?',
    a: 'না। পাবলিক ম্যাপে কেবল যাচাইকৃত দুর্যোগ এলাকা, অনুমোদিত ঘটনা, সরকারি ও নিবন্ধিত আশ্রয়কেন্দ্র, ত্রাণ গুদাম এবং সামগ্রিক স্বেচ্ছাসেবক কভারেজ জোন দেখানো হয়। কারও ব্যক্তিগত বাসস্থান বা মোবাইল নম্বর জনসম্মুখে প্রকাশ করা হয় না।',
  },
  {
    q: 'অ্যাপ স্টোর ছাড়াই কি উইন্ডোজ, অ্যান্ড্রয়েড ও আইফোনে ResQGrid ইনস্টল করা যাবে?',
    a: 'হ্যাঁ। ResQGrid একটি আধুনিক প্রোগ্রেসিভ ওয়েব অ্যাপ (PWA)। উইন্ডোজ ও অ্যান্ড্রয়েড ব্যবহারকারীরা Chrome বা Edge ব্রাউজার থেকে সরাসরি "অ্যাপ ইনস্টল" বাটনে ক্লিক করে ইনস্টল করতে পারবেন এবং iOS Safari ব্যবহারকারীরা Share -> Add to Home Screen নির্দেশিকা অনুসরণ করতে পারবেন।',
  },
  {
    q: 'দুর্যোগের সময় ইন্টারনেট সংযোগ বিচ্ছিন্ন হলে কী হবে?',
    a: 'সার্ভিস ওয়ার্কার অ্যাপটির মূল ইন্টারফেস, থিম এবং অফলাইন জরুরি নির্দেশিকা ডিভাইসে সংরক্ষণ করে রাখে। ইন্টারনেট ফিরে এলেই লাইভ গুগল ম্যাপ, এআই বিশ্লেষণ ও তাৎক্ষণিক সতর্কবার্তা স্বয়ংক্রিয়ভাবে সচল হয়ে যায়।',
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({
  overview,
  isDark,
  onToggleTheme,
  onOpenAuth,
  userLocation = null,
  locationLocating = false,
  locationError = null,
  onRefreshGps,
  onSelectPresetLocation,
  onSearchCustomLocation,
  onSyncMapLocation,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [mapFocusTarget, setMapFocusTarget] = useState<MapFocusTarget | null>(null);

  const nearbySortedDisasters = useMemo(() => {
    const list = overview?.disasters || [];
    if (!userLocation) return list.map((d) => ({ ...d, distanceKm: null as number | null }));
    return [...list]
      .map((d) => ({
        ...d,
        distanceKm: haversineKm(userLocation.lat, userLocation.lng, d.center_lat, d.center_lng),
      }))
      .sort((a, b) => a.distanceKm - b.distanceKm);
  }, [overview?.disasters, userLocation]);

  const nearbySortedShelters = useMemo(() => {
    const list = overview?.shelters || [];
    if (!userLocation) return list.map((s) => ({ ...s, distanceKm: null as number | null }));
    return [...list]
      .map((s) => ({
        ...s,
        distanceKm: haversineKm(userLocation.lat, userLocation.lng, s.lat, s.lng),
      }))
      .sort((a, b) => a.distanceKm - b.distanceKm);
  }, [overview?.shelters, userLocation]);

  const handleFocusHospitalOnMap = (hospital: HospitalEntry, showRoute = false) => {
    setMapFocusTarget((prev) => ({
      lat: hospital.lat,
      lng: hospital.lng,
      zoom: showRoute ? 14 : 16,
      label: hospital.name,
      showRoute,
      seq: (prev?.seq || 0) + 1,
    }));
    document.getElementById('live-map')?.scrollIntoView({ behavior: 'smooth' });
  };

  // Interactive Simulation Preview state (client-side preview of hypothetical math)
  const [simPop, setSimPop] = useState(18000);
  const [simShelters, setSimShelters] = useState(5500);
  const [simHazard, setSimHazard] = useState<'Flood' | 'Cyclone' | 'Earthquake'>('Flood');

  const simPreview = useMemo(() => {
    const ratio = simHazard === 'Earthquake' ? 0.5 : simHazard === 'Cyclone' ? 0.45 : 0.4;
    const displaced = Math.round(simPop * ratio);
    const gap = Math.max(0, displaced - simShelters);
    const waterLiters = simPop * 4;
    const foodPacks = simPop * 3;
    return { displaced, gap, waterLiters, foodPacks };
  }, [simPop, simShelters, simHazard]);

  // Contact Form state
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactSubject, setContactSubject] = useState('');
  const [contactMessage, setContactMessage] = useState('');
  const [contactSent, setContactSent] = useState<string | null>(null);
  const [contactError, setContactError] = useState<string | null>(null);
  const [contactBusy, setContactBusy] = useState(false);

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setContactError(null);
    setContactSent(null);
    setContactBusy(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/contact', {
        method: 'POST',
        body: JSON.stringify({
          name: contactName,
          email: contactEmail,
          subject: contactSubject,
          message: contactMessage,
        }),
      });
      setContactSent(res.message);
      setContactName('');
      setContactEmail('');
      setContactSubject('');
      setContactMessage('');
    } catch (err) {
      setContactError((err as Error).message);
    } finally {
      setContactBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#0B1120] dark:text-[#F8FAFC]">
      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-40 border-b border-slate-200 dark:border-slate-800/80 bg-white/90 dark:bg-[#0B1120]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8 h-16">
          {/* Zone 1: Single-element brand wordmark */}
          <a
            href="#top"
            className="inline-flex items-center gap-2.5 text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            <svg viewBox="0 0 32 32" className="h-7 w-7 shrink-0" fill="none" aria-hidden="true">
              <rect width="32" height="32" rx="8" fill="#111B2E" stroke="#1E293B" />
              <path
                d="M16 5L25 8.5V15.5C25 21.5 21 26.2 16 27.6C11 26.2 7 21.5 7 15.5V8.5L16 5Z"
                stroke="#12B8A6"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <circle cx="16" cy="16" r="2.2" fill="#38BDF8" />
            </svg>
            <span>ResQGrid</span>
          </a>

          {/* Zone 2: 5 concise single-line nav links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a href="#live-map" className="hover:text-[#12B8A6] transition-colors whitespace-nowrap shrink-0">
              লাইভ ম্যাপ
            </a>
            <a href="#hotlines" className="hover:text-[#12B8A6] transition-colors whitespace-nowrap shrink-0">
              হটলাইন ও হাসপাতাল
            </a>
            <a href="#first-aid" className="hover:text-[#12B8A6] transition-colors whitespace-nowrap shrink-0">
              চিকিৎসা ও এআই
            </a>
            <a href="#resources" className="hover:text-[#12B8A6] transition-colors whitespace-nowrap shrink-0">
              আশ্রয় ও ত্রাণ
            </a>
            <a href="#contact" className="hover:text-[#12B8A6] transition-colors whitespace-nowrap shrink-0">
              যোগাযোগ
            </a>
          </nav>

          {/* Zone 3: Auth & Primary CTA */}
          <div className="hidden md:flex items-center gap-4 shrink-0">
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="text-sm font-medium text-slate-700 dark:text-slate-200 hover:text-[#12B8A6] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              লগইন
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('register')}
              className="rounded-xl bg-[#12B8A6] px-4 py-2 text-xs font-semibold text-[#0B1120] hover:bg-[#0ea594] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              শুরু করুন
            </button>
          </div>

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="নেভিগেশন মেনু খুলুন"
            className="md:hidden rounded-lg border border-slate-300 dark:border-slate-700 p-2 text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {/* Responsive Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] px-4 py-4 space-y-3">
            <div className="flex flex-col space-y-2 text-sm font-medium">
              <a href="#live-map" onClick={() => setMobileMenuOpen(false)} className="py-1.5 hover:text-[#12B8A6]">
                লাইভ দুর্যোগ ম্যাপ
              </a>
              <a href="#hotlines" onClick={() => setMobileMenuOpen(false)} className="py-1.5 hover:text-[#12B8A6]">
                জরুরি হটলাইন ও হাসপাতাল
              </a>
              <a href="#first-aid" onClick={() => setMobileMenuOpen(false)} className="py-1.5 hover:text-[#12B8A6]">
                প্রাথমিক চিকিৎসা ও জিমিনি এআই
              </a>
              <a href="#alerts" onClick={() => setMobileMenuOpen(false)} className="py-1.5 hover:text-[#12B8A6]">
                দুর্যোগ সতর্কবার্তা
              </a>
              <a href="#capabilities" onClick={() => setMobileMenuOpen(false)} className="py-1.5 hover:text-[#12B8A6]">
                প্ল্যাটফর্ম সক্ষমতা
              </a>
              <a href="#resources" onClick={() => setMobileMenuOpen(false)} className="py-1.5 hover:text-[#12B8A6]">
                আশ্রয়কেন্দ্র ও ত্রাণ
              </a>
              <a href="#about" onClick={() => setMobileMenuOpen(false)} className="py-1.5 hover:text-[#12B8A6]">
                ResQGrid সম্পর্কে
              </a>
              <a href="#contact" onClick={() => setMobileMenuOpen(false)} className="py-1.5 hover:text-[#12B8A6]">
                যোগাযোগ
              </a>
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <ThemeToggle isDark={isDark} onToggle={onToggleTheme} />
              <PWAInstallButton />
              <ProjectZipButton compact />
            </div>
            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenAuth('login');
                }}
                className="rounded-xl border border-slate-300 dark:border-slate-700 py-2.5 text-sm font-medium"
              >
                লগইন
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenAuth('register');
                }}
                className="rounded-xl bg-[#12B8A6] py-2.5 text-sm font-semibold text-[#0B1120]"
              >
                শুরু করুন
              </button>
            </div>
          </div>
        )}
      </header>

      {/* 1. HERO SECTION */}
      <section id="top" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-10 pb-12 lg:pt-14">
        {/* Workspace Utility Toolbar (below header to preserve Top Bar Contract) */}
        <div className="mb-8 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800/70 pb-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            ResQGrid বাংলাদেশ · বুদ্ধিমত্তা। সমন্বয়। সহনশীলতা।
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <ThemeToggle isDark={isDark} onToggle={onToggleTheme} />
            <PWAInstallButton />
            <ProjectZipButton compact />
          </div>
        </div>

        {/* Global Location Selector & Live GPS Bar */}
        {onRefreshGps && onSelectPresetLocation && onSearchCustomLocation && (
          <div className="mb-8">
            <LocationContextBar
              location={userLocation}
              locating={locationLocating}
              locationError={locationError}
              onRefreshGps={onRefreshGps}
              onSelectPreset={onSelectPresetLocation}
              onSearchPlace={onSearchCustomLocation}
            />
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-xs font-semibold tracking-wide text-[#12B8A6]">
              মানবিক সহায়তা ও জরুরি দুর্যোগ সমন্বয় কেন্দ্র — বাংলাদেশ
            </p>
            <h1
              className="mt-3 text-[clamp(2.1rem,3.8vw,3.35rem)] font-bold leading-[1.18] tracking-tight text-slate-900 dark:text-white"
              style={{ textWrap: 'balance' }}
            >
              দুর্যোগে দ্রুত সাড়া। সুরক্ষিত বাংলাদেশ।
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600 dark:text-slate-300">
              তাৎক্ষণিক গুগল ম্যাপ পর্যবেক্ষণ, এআই-চালিত বিশ্লেষণ এবং স্মার্ট ত্রাণ ব্যবস্থাপনার মাধ্যমে বাংলাদেশের সাধারণ নাগরিক, স্বেচ্ছাসেবক, ত্রাণ সংস্থা ও দুর্যোগ কর্তৃপক্ষকে এক প্ল্যাটফর্মে যুক্ত করার সমন্বিত ব্যবস্থা।
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <a
                href="#live-map"
                className="inline-flex items-center gap-2 rounded-xl bg-[#12B8A6] px-5 py-3 text-sm font-semibold text-[#0B1120] hover:bg-[#0ea594] transition-colors whitespace-nowrap shrink-0"
              >
                লাইভ ম্যাপ দেখুন
                <ArrowRight className="h-4 w-4" />
              </a>
              <a
                href="#first-aid"
                className="inline-flex items-center gap-2 rounded-xl border border-[#12B8A6]/40 bg-[#12B8A6]/10 px-4 py-3 text-sm font-semibold text-[#0e9485] dark:text-[#12B8A6] hover:bg-[#12B8A6]/20 transition-colors whitespace-nowrap shrink-0"
              >
                জরুরি চিকিৎসা ও জিমিনি এআই
              </a>
              <button
                type="button"
                onClick={() => onOpenAuth('register')}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111B2E] px-5 py-3 text-sm font-semibold text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-[#172338] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                অ্যাকাউন্ট তৈরি করুন
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative h-full min-h-[280px] rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#111B2E] overflow-hidden">
              {!heroImgFailed ? (
                <img
                  src={`${import.meta.env.BASE_URL}src/assets/images/hero_command_center_1796381826169.jpg`}
                  alt="ResQGrid আঞ্চলিক জরুরি দুর্যোগ সমন্বয় কমান্ড সেন্টার"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="h-full w-full object-cover lg:h-full"
                />
              ) : (
                <div className="flex h-full min-h-[300px] items-center justify-center bg-gradient-to-br from-[#0B1120] via-[#111B2E] to-[#172338] p-8 text-center">
                  <div>
                    <Globe2 className="mx-auto h-10 w-10 text-[#12B8A6]" />
                    <p className="mt-3 text-sm font-semibold text-white">ResQGrid অপারেশনস হাব</p>
                  </div>
                </div>
              )}
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B1120]/85 via-[#0B1120]/20 to-transparent" />
              <div className="absolute bottom-4 left-4 right-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-200">
                <span>বহু-সংস্থা সমন্বিত জরুরি অপারেশন কেন্দ্র</span>
                <span className="font-mono tabular-nums text-[#38BDF8]">৫টি ভূমিকা পোর্টাল · জিআইএস + এআই</span>
              </div>
            </div>
          </div>
        </div>

        {/* 2. LIVE DISASTER STATISTICS STRIP (Full-width 4-column row below hero split) */}
        <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">পর্যবেক্ষণাধীন দুর্যোগ</p>
            <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
              {formatBnNumber(overview?.counts.activeDisasters)}
            </p>
            <p className="mt-1 text-xs text-[#F59E0B]">সক্রিয় ও ঝুঁকিপূর্ণ অঞ্চল</p>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">যাচাইকৃত ঘটনা</p>
            <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
              {formatBnNumber(overview?.counts.verifiedIncidents)}
            </p>
            <p className="mt-1 text-xs text-[#38BDF8]">কর্তৃপক্ষ-যাচাইকৃত রিপোর্ট</p>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">আশ্রয়কেন্দ্রে খালি আসন</p>
            <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
              {formatBnNumber(overview?.counts.availableBeds)}
            </p>
            <p className="mt-1 text-xs text-[#22C55E]">
              মোট {formatBnNumber(overview?.counts.openShelters ?? 0)}টি খোলা আশ্রয়কেন্দ্রে
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">প্রস্তুত ত্রাণ সামগ্রী</p>
            <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
              {formatBnNumber(overview?.counts.totalResourceUnits)}
            </p>
            <p className="mt-1 text-xs text-[#12B8A6]">
              {formatBnNumber(overview?.counts.verifiedOrganizations ?? 0)}টি নিবন্ধিত ত্রাণ সংস্থা
            </p>
          </div>
        </div>
      </section>

      {/* 3. INTERACTIVE MAP PREVIEW */}
      <section id="live-map" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-14 border-t border-slate-200 dark:border-slate-800/70">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">লাইভ দুর্যোগ ও আশ্রয়কেন্দ্র ম্যাপ (বাংলাদেশ)</h2>
            <p className="mt-2 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
              গুগল ম্যাপস স্যাটেলাইট ও প্লেসেস-এর সাথে সংযুক্ত—আশ্রয়কেন্দ্র, সরকারি হাসপাতাল (স+) এবং প্রাইভেট/বেসরকারি হাসপাতাল (বে+) আলাদাভাবে চিহ্নিত আছে। জরুরি মুহূর্তে সরাসরি হটলাইন ও মোবাইল নম্বরে যোগাযোগ করুন।
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenAuth('register')}
            className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-[#172338] transition-colors cursor-pointer"
          >
            ঘটনার রিপোর্ট করুন
          </button>
        </div>

        <DisasterMap
          disasters={overview?.disasters || []}
          areas={overview?.areas || []}
          incidents={overview?.incidents || []}
          shelters={overview?.shelters || []}
          resourceHubs={overview?.resourceHubs || []}
          volunteerZones={overview?.volunteerZones || []}
          isDark={isDark}
          heightClass="h-[440px]"
          focusTarget={mapFocusTarget}
          externalLocation={userLocation}
          onLocationContextChange={onSyncMapLocation}
        />
      </section>

      {/* 3B. EMERGENCY HOTLINES (999) & GOVERNMENT / PRIVATE HOSPITALS DIRECTORY */}
      <section id="hotlines" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 border-t border-slate-200 dark:border-slate-800/70">
        <EmergencyHotlinesAndHospitalsSection
          onFocusHospital={handleFocusHospitalOnMap}
          userLocation={userLocation}
        />
      </section>

      {/* 3C. DISASTER SURVIVAL, DISEASE MEDICINES, FIRST-AID & LIVE GEMINI Q&A */}
      <section id="first-aid" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 border-t border-slate-200 dark:border-slate-800/70">
        <FirstAidAndGeminiSection userLocation={userLocation} />
      </section>

      {/* 4. PLATFORM FEATURES (Asymmetric Bento Grid) */}
      <section id="capabilities" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 border-t border-slate-200 dark:border-slate-800/70">
        <div className="max-w-2xl mb-10">
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">বাস্তবসম্মত দুর্যোগ সমন্বয়ের কার্যকর মডিউলসমূহ</h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            দুর্যোগ কর্তৃপক্ষ, ত্রাণ সংস্থা, স্বেচ্ছাসেবক, সাধারণ নাগরিক এবং প্রশাসকদের জন্য একীভূত কর্মপ্রবাহ।
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] overflow-hidden grid grid-cols-1 md:grid-cols-2">
            <div className="p-6 sm:p-8 flex flex-col justify-between">
              <div>
                <p className="text-xs font-semibold text-[#12B8A6]">০১. স্বচ্ছ ত্রাণ খতিয়ান</p>
                <h3 className="mt-2 text-xl font-bold">স্মার্ট ত্রাণ ও মজুদ বণ্টন</h3>
                <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  শুকনো খাবার, বিশুদ্ধ পানি, জরুরি ওষুধ এবং হাইজিন কিটের মজুদ নিবন্ধিত গুদাম অনুযায়ী ট্র্যাক করুন। অ্যাটোমিক ডাটাবেস লেনদেনের মাধ্যমে দ্বৈত বরাদ্দ ও মজুদের গরমিল রোধ করা হয়।
                </p>
              </div>
              <div className="mt-6 flex flex-wrap gap-4 text-xs text-slate-500 dark:text-slate-400">
                <span>স্বল্প-মজুদ সতর্কতা</span>
                <span aria-hidden="true">·</span>
                <span>নিরীক্ষা লগ</span>
                <span aria-hidden="true">·</span>
                <span>বিতরণ ইতিহাস</span>
              </div>
            </div>
            <div className="min-h-[220px] bg-[#172338]">
              <img
                src={`${import.meta.env.BASE_URL}src/assets/images/feature_field_response_1796381823828.jpg`}
                alt="জরুরি খাদ্য ও চিকিৎসা সামগ্রী প্রস্তুত করছেন মানবিক সমন্বয়কারীরা"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-6 sm:p-8 flex flex-col justify-between">
            <div>
              <Shield className="h-6 w-6 text-[#38BDF8]" />
              <p className="mt-4 text-xs font-semibold text-[#38BDF8]">০২. ঘটনা যাচাইকরণ</p>
              <h3 className="mt-2 text-lg font-bold">ডুপ্লিকেট শনাক্তকরণ ও দ্রুত বাছাই</h3>
              <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                নাগরিকেরা লোকেশন ও ছবিসহ ঘটনার তথ্য পাঠাতে পারেন। নিকটবর্তী একই ধরনের রিপোর্ট স্বয়ংক্রিয়ভাবে চিহ্নিত হয় এবং কর্তৃপক্ষ অপেক্ষমাণ থেকে সমাধান পর্যন্ত ৭টি ধাপ পরিচালনা করেন।
              </p>
            </div>
            <div className="mt-6 text-xs text-slate-500 dark:text-slate-400">
              ৭-ধাপের কর্মপ্রবাহ · অপরিবর্তনীয় লগ
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-6 sm:p-8">
            <Users className="h-6 w-6 text-[#12B8A6]" />
            <p className="mt-4 text-xs font-semibold text-[#12B8A6]">০৩. স্বেচ্ছাসেবক সমন্বয়</p>
            <h3 className="mt-2 text-lg font-bold">দক্ষতা অনুযায়ী মাঠ পর্যায়ের দায়িত্ব বণ্টন</h3>
            <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              স্বেচ্ছাসেবকেরা নিজের প্রাপ্যতা ও দক্ষতা হালনাগাদ করতে, দায়িত্ব গ্রহণ বা প্রত্যাখ্যান করতে, কাজের অগ্রগতি শতাংশে জানাতে এবং ব্যক্তিগত তথ্যের গোপনীয়তা বজায় রাখতে পারেন।
            </p>
          </div>

          <div className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-6 sm:p-8 grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
            <div>
              <Cpu className="h-6 w-6 text-[#F59E0B]" />
              <p className="mt-4 text-xs font-semibold text-[#F59E0B]">০৪. জেমিনি এআই বুদ্ধিমত্তা কেন্দ্র</p>
              <h3 className="mt-2 text-lg font-bold">সিদ্ধান্ত সহায়ক কাঠামোবদ্ধ বিশ্লেষণ</h3>
              <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                সার্ভার-সাইড গুগল জেমিনি এআই ঘটনার ধরন, জরুরি সারসংক্ষেপ, চাহিদা অনুমান এবং পূর্ববর্তী দুর্যোগের বিশ্লেষণ তৈরি করে—যা সর্বদা মানবিক অনুমোদনসাপেক্ষ পরামর্শ হিসেবে দেখানো হয়।
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1120] p-4 space-y-2.5 text-xs font-mono">
              <div className="flex justify-between text-slate-500 dark:text-slate-400">
                <span>এআই বিশ্লেষণ আউটপুট</span>
                <span>শুধুমাত্র পরামর্শমূলক</span>
              </div>
              <div className="border-t border-slate-200 dark:border-slate-800 pt-2 text-slate-800 dark:text-slate-200">
                <p>প্রস্তাবিত ধরন: বন্যা (Flood)</p>
                <p className="mt-1">অগ্রাধিকার মূল্যায়ন: উচ্চ ঝুঁকি</p>
                <p className="mt-1 text-[#12B8A6]">মানবিক যাচাই আবশ্যক: হ্যাঁ</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5 & 6. DISASTER SIMULATION PREVIEW & RISK SCORING */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 border-t border-slate-200 dark:border-slate-800/70">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-5">
            <p className="text-xs font-semibold text-[#38BDF8]">সম্ভাব্য পরিস্থিতি মডেলিং</p>
            <h2 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight">
              দুর্যোগ সিমুলেশন ল্যাব
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              কোনো দুর্যোগ তীব্র হওয়ার আগেই আশ্রয়কেন্দ্রের ধারণক্ষমতা, ৭২ ঘণ্টার বিশুদ্ধ পানির মজুদ, খাদ্য রেশন এবং স্বেচ্ছাসেবকের চাহিদা যাচাই করুন। সকল ফলাফল প্রস্তুতিমূলক পরিকল্পনা মডেল হিসেবে চিহ্নিত থাকে।
            </p>
            <div className="mt-6 space-y-3 text-sm text-slate-600 dark:text-slate-300">
              <div className="flex items-center gap-2.5">
                <Activity className="h-4 w-4 text-[#12B8A6]" />
                <span>স্বচ্ছ নিয়ম-ভিত্তিক ঝুঁকি ও বাস্তুচ্যুতি হিসাব</span>
              </div>
              <div className="flex items-center gap-2.5">
                <Home className="h-4 w-4 text-[#38BDF8]" />
                <span>তাৎক্ষণিক আশ্রয়কেন্দ্রের আসন ঘাটতি নির্ণয়</span>
              </div>
              <div className="flex items-center gap-2.5">
                <Package className="h-4 w-4 text-[#F59E0B]" />
                <span>সংরক্ষিত মহড়া তুলনা ও CSV / PDF প্রতিবেদন</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onOpenAuth('register')}
              className="mt-7 inline-flex items-center gap-2 rounded-xl bg-[#12B8A6] px-5 py-2.5 text-xs font-semibold text-[#0B1120] hover:bg-[#0ea594] transition-colors cursor-pointer"
            >
              সম্পূর্ণ সিমুলেশন ল্যাব খুলুন
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-bold">ইন্টারেক্টিভ সম্ভাব্য চাহিদা ক্যালকুলেটর</h3>
              <span className="text-xs font-medium text-[#F59E0B]">সম্ভাব্য পরিস্থিতি প্রাক-নমুনা</span>
            </div>

            <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">দুর্যোগের ধরন</label>
                <select
                  value={simHazard}
                  onChange={(e) => setSimHazard(e.target.value as 'Flood' | 'Cyclone' | 'Earthquake')}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-sm"
                >
                  <option value="Flood">বন্যা</option>
                  <option value="Cyclone">ঘূর্ণিঝড়</option>
                  <option value="Earthquake">ভূমিকম্প</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  ক্ষতিগ্রস্ত জনসংখ্যা: <span className="font-mono tabular-nums">{formatBnNumber(simPop)}</span>
                </label>
                <input
                  type="range"
                  min={2000}
                  max={60000}
                  step={1000}
                  value={simPop}
                  onChange={(e) => setSimPop(Number(e.target.value))}
                  className="mt-3 w-full accent-[#12B8A6]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  আশ্রয়কেন্দ্রের আসন: <span className="font-mono tabular-nums">{formatBnNumber(simShelters)}</span>
                </label>
                <input
                  type="range"
                  min={1000}
                  max={30000}
                  step={500}
                  value={simShelters}
                  onChange={(e) => setSimShelters(Number(e.target.value))}
                  className="mt-3 w-full accent-[#38BDF8]"
                />
              </div>
            </div>

            <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-4 border-t border-slate-200 dark:border-slate-800 pt-5">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">আনুমানিক বাস্তুচ্যুত</p>
                <p className="mt-1 font-mono text-xl font-bold tabular-nums">{formatBnNumber(simPreview.displaced)}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">আশ্রয় ঘাটতি</p>
                <p className={`mt-1 font-mono text-xl font-bold tabular-nums ${simPreview.gap > 0 ? 'text-[#EF4444]' : 'text-[#22C55E]'}`}>
                  {formatBnNumber(simPreview.gap)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">৭২ ঘণ্টার পানি (লিটার)</p>
                <p className="mt-1 font-mono text-xl font-bold tabular-nums">{formatBnNumber(simPreview.waterLiters)}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">৭২ ঘণ্টার খাদ্য প্যাকেট</p>
                <p className="mt-1 font-mono text-xl font-bold tabular-nums">{formatBnNumber(simPreview.foodPacks)}</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 7. SHELTER & RESOURCE NETWORK + VERIFIED ALERTS */}
      <section id="resources" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 border-t border-slate-200 dark:border-slate-800/70">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-[#111B2E]">
            <img
              src={`${import.meta.env.BASE_URL}src/assets/images/feature_shelter_network_1796381824824.jpg`}
              alt="পরিচ্ছন্ন আশ্রয়কেন্দ্র যেখানে বিশুদ্ধ পানি ও প্রাথমিক চিকিৎসা সুবিধা রয়েছে"
              referrerPolicy="no-referrer"
              className="h-72 w-full object-cover"
            />
            <div className="p-6">
              <h3 className="text-lg font-bold text-white">যাচাইকৃত আশ্রয়কেন্দ্র ও ত্রাণ নেটওয়ার্ক</h3>
              <p className="mt-2 text-sm text-slate-300">
                আশ্রয়কেন্দ্রগুলোতে তাৎক্ষণিক ধারণক্ষমতা, বিশুদ্ধ পানির প্রাপ্যতা, খাদ্য মজুদ এবং প্রাথমিক চিকিৎসা প্রস্তুতি সরাসরি পর্যবেক্ষণ করা হয়।
              </p>
            </div>
          </div>

          <div id="alerts" className="lg:col-span-7 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-2xl font-bold tracking-tight">
                {userLocation
                  ? `${userLocation.shortArea}-এর আশেপাশে সতর্কবার্তা ও আশ্রয়কেন্দ্র`
                  : 'সাম্প্রতিক সতর্কবার্তা ও আশ্রয়কেন্দ্রের প্রস্তুতি'}
              </h2>
              <span className="text-xs text-[#12B8A6] font-semibold">
                {userLocation ? 'দূরত্ব অনুযায়ী নিকটতম আগে' : 'নমুনা ও যাচাইকৃত তথ্য'}
              </span>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] divide-y divide-slate-200 dark:divide-slate-800">
              {nearbySortedDisasters.slice(0, 3).map((d) => (
                <div key={d.id} className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className={d.severity === 'Critical' ? 'font-semibold text-[#EF4444]' : 'font-semibold text-[#F59E0B]'}>
                        {labelBn(SEVERITY_BN, d.severity)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{labelBn(CATEGORY_BN, d.category)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{labelBn(STATUS_BN, d.status)}</span>
                      {d.distanceKm !== null && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-[#12B8A6]">
                            {formatDistanceBn(d.distanceKm)} দূরে
                          </span>
                        </>
                      )}
                    </div>
                    <p className="mt-1 font-semibold text-slate-900 dark:text-white">{d.title}</p>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 line-clamp-2">{d.description}</p>
                  </div>
                  <div className="text-right font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                    <div>আনুমানিক {formatBnNumber(d.affected_population)} জন</div>
                    <div>{d.started_at}</div>
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3 font-medium">আশ্রয়কেন্দ্রের নাম</th>
                    <th className="px-4 py-3 font-medium">জেলা / দূরত্ব</th>
                    <th className="px-4 py-3 font-medium text-right">খালি আসন</th>
                    <th className="px-4 py-3 font-medium">অবস্থা</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {nearbySortedShelters.slice(0, 4).map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50 dark:hover:bg-[#172338]/60">
                      <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">{s.name}</td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-400">
                        <div>{s.location_name}</div>
                        {s.distanceKm !== null && (
                          <div className="text-[11px] font-semibold text-[#12B8A6]">
                            {formatDistanceBn(s.distanceKm)} দূরে
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {formatBnNumber(s.total_capacity - s.current_occupancy)} / {formatBnNumber(s.total_capacity)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={
                            s.status === 'Full'
                              ? 'text-[#EF4444] font-medium'
                              : s.status === 'Near Capacity'
                                ? 'text-[#F59E0B] font-medium'
                                : 'text-[#22C55E] font-medium'
                          }
                        >
                          {labelBn(STATUS_BN, s.status)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      {/* 8 & 9. HOW IT WORKS + ABOUT RESQGRID */}
      <section id="about" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 border-t border-slate-200 dark:border-slate-800/70">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-6">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">ResQGrid যেভাবে মাঠ পর্যায়ে সমন্বয় করে</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-5">
                <p className="font-mono text-xs text-[#12B8A6]">০১. রিপোর্ট ও যাচাই</p>
                <h3 className="mt-2 font-semibold">নাগরিক তথ্য</h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  নাগরিকেরা স্থান ও ছবিসহ ঘটনার তথ্য পাঠান এবং কর্তৃপক্ষ এআই সহায়তায় তা যাচাই করেন।
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-5">
                <p className="font-mono text-xs text-[#38BDF8]">০২. মজুদ ও মডেল</p>
                <h3 className="mt-2 font-semibold">ত্রাণ প্রস্তুতি</h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  সিমুলেশন মডেলের মাধ্যমে সংকট বাড়ার আগেই আশ্রয়কেন্দ্র ও ত্রাণের ঘাটতি নিরূপণ করা হয়।
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-5">
                <p className="font-mono text-xs text-[#22C55E]">০৩. প্রেরণ ও নিরীক্ষা</p>
                <h3 className="mt-2 font-semibold">জবাবদিহিমূলক বিতরণ</h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  স্বেচ্ছাসেবকেরা মাঠের দায়িত্ব গ্রহণ করেন এবং ত্রাণ সংস্থাগুলো নির্ভুলভাবে ত্রাণ সরবরাহ সম্পন্ন করে।
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-6 sm:p-8">
            <div className="flex items-center gap-4">
              <img
                src={`${import.meta.env.BASE_URL}src/assets/images/avatar_director_1796381825479.jpg`}
                alt="ডা. রাফিয়া আহমেদ, আঞ্চলিক জরুরি অপারেশনস উপদেষ্টা"
                referrerPolicy="no-referrer"
                className="h-16 w-16 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
              />
              <div>
                <p className="font-semibold text-slate-900 dark:text-white">ডা. রাফিয়া আহমেদ</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  দুর্যোগ ব্যবস্থাপনা উপদেষ্টা · উপকূলীয় সহনশীলতা নেটওয়ার্ক, বাংলাদেশ
                </p>
              </div>
            </div>
            <blockquote className="mt-5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              “যখন বর্ষা বা ঘূর্ণিঝড়ে বাংলাদেশের একাধিক জেলা ও ওয়ার্ড একসাথে প্লাবিত হয়, তখন বিচ্ছিন্ন হিসাবের কারণে আশ্রয়কেন্দ্র ও ত্রাণ বণ্টনে দেরি হয়। ResQGrid যাচাইকৃত ঘটনা, আশ্রয়কেন্দ্রের অবস্থা এবং স্বচ্ছ ত্রাণ খতিয়ানকে এক কেন্দ্রীয় কমান্ড ভিউতে নিয়ে এসেছে।”
            </blockquote>
          </div>
        </div>
      </section>

      {/* 10. FAQ & 11. CONTACT */}
      <section id="contact" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 border-t border-slate-200 dark:border-slate-800/70">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-6">
            <h2 className="text-2xl font-bold tracking-tight">সচরাচর জিজ্ঞাসিত প্রশ্নাবলী</h2>
            <div className="mt-6 space-y-3">
              {FAQS.map((item, idx) => (
                <div
                  key={item.q}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold cursor-pointer"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${
                        openFaq === idx ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {openFaq === idx && (
                    <div className="border-t border-slate-200 dark:border-slate-800 px-5 py-4 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {item.a}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-6 sm:p-8">
            <h2 className="text-2xl font-bold tracking-tight">আমাদের দলের সাথে সমন্বয় করুন</h2>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              পৌরসভা ও জেলা দপ্তর, এনজিও এবং স্থানীয় স্বেচ্ছাসেবক সমন্বয়কারীরা সরাসরি প্রশাসকদের সাথে যোগাযোগ করতে পারেন।
            </p>

            {contactSent && (
              <div className="mt-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-600 dark:text-emerald-300">
                {contactSent}
              </div>
            )}
            {contactError && (
              <div className="mt-4 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-600 dark:text-red-300">
                {contactError}
              </div>
            )}

            <form onSubmit={handleContactSubmit} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">আপনার নাম</label>
                  <input
                    type="text"
                    required
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="তানভীর হাসান"
                    className="mt-1.5 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3.5 py-2.5 text-sm focus:border-[#12B8A6] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">ইমেইল</label>
                  <input
                    type="email"
                    required
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    placeholder="contact@organization.org.bd"
                    className="mt-1.5 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3.5 py-2.5 text-sm focus:border-[#12B8A6] focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">বিষয়</label>
                <input
                  type="text"
                  value={contactSubject}
                  onChange={(e) => setContactSubject(e.target.value)}
                  placeholder="সংস্থা যুক্তকরণ / আঞ্চলিক অংশীদারিত্ব"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3.5 py-2.5 text-sm focus:border-[#12B8A6] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">বার্তা</label>
                <textarea
                  rows={3}
                  required
                  value={contactMessage}
                  onChange={(e) => setContactMessage(e.target.value)}
                  placeholder="আপনার সমন্বয় সংক্রান্ত প্রয়োজন বিস্তারিত লিখুন..."
                  className="mt-1.5 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3.5 py-2.5 text-sm focus:border-[#12B8A6] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={contactBusy}
                className="rounded-xl bg-[#12B8A6] px-6 py-2.5 text-sm font-semibold text-[#0B1120] hover:bg-[#0ea594] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {contactBusy ? 'পাঠানো হচ্ছে...' : 'বার্তা পাঠান'}
              </button>
            </form>
          </div>
        </div>
      </section>

      {/* 12. QUIET PROFESSIONAL FOOTER */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1120] py-10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div>
            <p className="text-sm font-bold text-slate-900 dark:text-white">ResQGrid</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              বুদ্ধিমত্তা। সমন্বয়। সহনশীলতা। · পরামর্শমূলক এআই তথ্যে মানবিক যাচাই আবশ্যক।
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5 text-xs text-slate-500 dark:text-slate-400">
            <a href="#live-map" className="hover:text-[#12B8A6]">লাইভ ম্যাপ</a>
            <a href="#hotlines" className="hover:text-[#12B8A6]">হটলাইন ও হাসপাতাল</a>
            <a href="#first-aid" className="hover:text-[#12B8A6]">চিকিৎসা ও এআই</a>
            <a href="#alerts" className="hover:text-[#12B8A6]">সতর্কবার্তা</a>
            <a href="#resources" className="hover:text-[#12B8A6]">আশ্রয়কেন্দ্র</a>
            <PWAInstallButton />
            <ProjectZipButton compact />
            <span className="inline-flex items-center gap-1 text-amber-500">
              <AlertTriangle className="h-3.5 w-3.5" />
              জীবন-মৃত্যুর জরুরি ঝুঁকিতে জাতীয় জরুরি সেবা ৯৯৯ নম্বরে কল করুন
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
};
