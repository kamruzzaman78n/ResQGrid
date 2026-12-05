import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  Building2,
  ExternalLink,
  HeartPulse,
  Hospital,
  Info,
  MapPin,
  MessageSquarePlus,
  Navigation,
  Phone,
  PhoneCall,
  Search,
  ShieldAlert,
  Star,
  Stethoscope,
  X,
} from 'lucide-react';
import {
  BANGLADESH_HOSPITALS,
  EMERGENCY_GUIDE_ITEMS,
  EMERGENCY_HOTLINES,
  type HospitalEntry,
} from '../data/emergencyDirectory';
import { apiRequest } from '../lib/api';
import { formatBnNumber } from '../lib/bnLabels';
import { formatDistanceBn, haversineKm, type UserLocationContext } from '../lib/location';

interface HospitalWithDistance extends HospitalEntry {
  distanceKm: number | null;
  isLiveDiscovered?: boolean;
}

interface HospitalReviewSummary {
  hospital_id: string;
  hospital_name: string;
  review_count: number;
  avg_overall: number;
  avg_treatment_quality: number;
  avg_emergency_speed: number;
  avg_doctor_care: number;
  avg_cleanliness: number;
}

interface HospitalReviewItem {
  id: number;
  hospital_id: string;
  hospital_name: string;
  reviewer_name: string;
  overall_rating: number;
  treatment_quality_rating: number;
  emergency_speed_rating: number;
  doctor_care_rating: number;
  cleanliness_rating: number;
  service_tag: string | null;
  comment: string;
  is_seed: number;
  created_at: string;
}

interface EmergencyHotlinesAndHospitalsSectionProps {
  onFocusHospital?: (hospital: HospitalEntry, showRoute?: boolean) => void;
  compact?: boolean;
  userLocation?: UserLocationContext | null;
}

const SERVICE_TAGS = [
  'উন্নত ও ভালো চিকিৎসা ব্যবস্থা',
  'দ্রুত জরুরি সেবা',
  'সাশ্রয়ী ও উন্নত সরকারি চিকিৎসা',
  'ভালো আইসিইউ ও ট্রমা',
  '২৪/৭ অ্যাম্বুলেন্স সহায়তা',
  'পরিচ্ছন্ন ও আন্তরিক সেবা',
  'রোগীর চাপ বেশি / উন্নতি প্রয়োজন',
];

function formatBnRating(val: number | undefined): string {
  const safe = typeof val === 'number' && Number.isFinite(val) ? val : 0;
  return safe.toFixed(1).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]);
}

const StarPicker: React.FC<{
  label: string;
  value: number;
  onChange: (n: number) => void;
}> = ({ label, value, onChange }) => (
  <div className="flex items-center justify-between gap-2">
    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">{label}</span>
    <div className="flex items-center gap-1">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          onClick={() => onChange(star)}
          aria-label={`${label}: ${star} তারকা`}
          className="p-0.5 cursor-pointer transition-transform hover:scale-110"
        >
          <Star
            className={`h-4 w-4 ${
              star <= value ? 'fill-amber-400 text-amber-400' : 'text-slate-300 dark:text-slate-600'
            }`}
          />
        </button>
      ))}
    </div>
  </div>
);

/**
 * Architectural Front Signboard Banner rendered on every hospital card and detail modal.
 * If a real Google Places storefront photo is loaded on demand, it blends softly behind the signboard.
 */
const HospitalFrontBanner: React.FC<{
  hospital: HospitalEntry;
  photoUrl?: string | null;
  large?: boolean;
}> = ({ hospital, photoUrl, large = false }) => {
  const isGov = hospital.type === 'government';
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div
      className={`relative overflow-hidden ${large ? 'rounded-xl p-4 sm:p-5' : 'rounded-t-xl px-4 py-3.5'} border-b ${
        isGov
          ? 'border-sky-400/35 bg-gradient-to-br from-[#082F49] via-[#075985] to-[#0284C7] text-white'
          : 'border-purple-400/35 bg-gradient-to-br from-[#3B0764] via-[#6B21A8] to-[#0F766E] text-white'
      }`}
    >
      {photoUrl && !imgFailed && (
        <img
          src={photoUrl}
          alt={`${hospital.name} সামনে ব্যানার`}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25 mix-blend-luminosity"
        />
      )}
      <div
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            'repeating-linear-gradient(90deg, rgba(255,255,255,0.12) 0px, rgba(255,255,255,0.12) 1px, transparent 1px, transparent 28px)',
        }}
      />

      <div className="relative z-10 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 min-w-0">
            <span
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-white/60 text-sm font-black shadow-sm ${
                isGov ? 'bg-red-600 text-white' : 'bg-white text-purple-900'
              }`}
              aria-hidden="true"
            >
              +
            </span>
            <span className="truncate text-[10px] font-bold tracking-wider uppercase text-white/90">
              {hospital.bannerSubtitle ||
                (isGov
                  ? 'GOVERNMENT HOSPITAL · গণপ্রজাতন্ত্রী বাংলাদেশ সরকার'
                  : 'SPECIALIZED PRIVATE HOSPITAL · ২৪/৭ ইমার্জেন্সি')}
            </span>
          </div>
          <span className="shrink-0 rounded bg-black/30 border border-white/25 px-1.5 py-0.5 text-[10px] font-bold text-white">
            {hospital.division}
          </span>
        </div>

        <div className="rounded-lg border border-white/30 bg-black/25 px-3 py-2 backdrop-blur-xs">
          <p className={`${large ? 'text-base sm:text-lg' : 'text-sm'} font-extrabold leading-snug text-white`}>
            {hospital.name}
          </p>
          <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[10px] text-white/90">
            <span className="inline-flex items-center gap-1 font-semibold text-emerald-200">
              <HeartPulse className="h-3 w-3 shrink-0" />
              {isGov ? 'সরকারি ২৪/৭ জরুরি বিভাগ' : 'প্রাইভেট ২৪/৭ ইমার্জেন্সি ও স্পেশালিস্ট'}
            </span>
            <span className="rounded bg-white/15 px-1.5 py-0.5 font-mono font-bold text-amber-200">
              হটলাইন: {hospital.hotline}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

export const EmergencyHotlinesAndHospitalsSection: React.FC<EmergencyHotlinesAndHospitalsSectionProps> = ({
  onFocusHospital,
  compact = false,
  userLocation = null,
}) => {
  const [hospitalType, setHospitalType] = useState<'all' | 'government' | 'private'>('all');
  const [divisionFilter, setDivisionFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'nearest' | 'rating' | 'treatment' | 'reviews' | 'default'>('nearest');
  const [onlyNearby25Km, setOnlyNearby25Km] = useState(false);
  const [onlyTopRated, setOnlyTopRated] = useState(false);
  const [query, setQuery] = useState('');

  // Reviews & ratings state
  const [summaries, setSummaries] = useState<Record<string, HospitalReviewSummary>>({});
  const [reviews, setReviews] = useState<HospitalReviewItem[]>([]);

  // Modal state (tabs: doctors | reviews)
  const [activeHospital, setActiveHospital] = useState<HospitalEntry | null>(null);
  const [modalTab, setModalTab] = useState<'doctors' | 'reviews'>('doctors');
  const [placePhotos, setPlacePhotos] = useState<Record<string, string>>({});

  // Review form state
  const [reviewerName, setReviewerName] = useState('');
  const [overallRating, setOverallRating] = useState(5);
  const [treatmentQualityRating, setTreatmentQualityRating] = useState(5);
  const [emergencySpeedRating, setEmergencySpeedRating] = useState(5);
  const [doctorCareRating, setDoctorCareRating] = useState(5);
  const [cleanlinessRating, setCleanlinessRating] = useState(4);
  const [serviceTag, setServiceTag] = useState(SERVICE_TAGS[0]);
  const [comment, setComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [reviewSuccess, setReviewSuccess] = useState<string | null>(null);

  const loadReviews = useCallback(async () => {
    try {
      const res = await apiRequest<{
        summaries: HospitalReviewSummary[];
        reviews: HospitalReviewItem[];
      }>('/api/hospitals/reviews');
      const map: Record<string, HospitalReviewSummary> = {};
      for (const s of res.summaries || []) {
        map[s.hospital_id] = s;
      }
      setSummaries(map);
      setReviews(res.reviews || []);
    } catch {
      // Directory still functions cleanly if review service is offline
    }
  }, []);

  useEffect(() => {
    loadReviews();
  }, [loadReviews]);

  // Lazily look up authentic Google Places storefront banner photo when opening a hospital modal
  useEffect(() => {
    if (!activeHospital || placePhotos[activeHospital.id]) return;
    if (typeof window === 'undefined' || !window.google?.maps?.importLibrary) return;
    let cancelled = false;

    void window.google.maps
      .importLibrary('places')
      .then((lib) => {
        const placesLib = lib as google.maps.PlacesLibrary;
        return placesLib.Place.searchByText({
          textQuery: activeHospital.name,
          locationBias: { center: { lat: activeHospital.lat, lng: activeHospital.lng }, radius: 1500 },
          includedType: 'hospital',
          maxResultCount: 1,
          fields: ['photos'],
          region: 'bd',
        });
      })
      .then((res) => {
        if (cancelled) return;
        const firstPhoto = res?.places?.[0]?.photos?.[0];
        if (firstPhoto && typeof firstPhoto.getURI === 'function') {
          const uri = firstPhoto.getURI({ maxWidth: 800, maxHeight: 360 });
          if (uri) {
            setPlacePhotos((prev) => ({ ...prev, [activeHospital.id]: uri }));
          }
        }
      })
      .catch(() => {
        // Architectural signboard banner always stays intact
      });

    return () => {
      cancelled = true;
    };
  }, [activeHospital, placePhotos]);

  const openHospitalModal = (hospital: HospitalEntry, tab: 'doctors' | 'reviews') => {
    setReviewError(null);
    setReviewSuccess(null);
    setModalTab(tab);
    setActiveHospital(hospital);
  };

  const allHospitalsWithDistance = useMemo<HospitalWithDistance[]>(() => {
    const curated: HospitalWithDistance[] = BANGLADESH_HOSPITALS.map((h) => ({
      ...h,
      distanceKm: userLocation ? haversineKm(userLocation.lat, userLocation.lng, h.lat, h.lng) : null,
      isLiveDiscovered: false,
    }));

    const liveExtras: HospitalWithDistance[] = (userLocation?.nearbyHospitals || [])
      .filter((lh) => {
        return !curated.some(
          (ch) =>
            haversineKm(ch.lat, ch.lng, lh.lat, lh.lng) < 0.3 ||
            ch.name.toLowerCase().includes(lh.name.toLowerCase()) ||
            lh.name.toLowerCase().includes(ch.name.toLowerCase())
        );
      })
      .map((lh) => ({
        ...lh,
        distanceKm: userLocation ? haversineKm(userLocation.lat, userLocation.lng, lh.lat, lh.lng) : lh.distanceKm,
        isLiveDiscovered: true,
      }));

    return [...curated, ...liveExtras];
  }, [userLocation]);

  const divisions = useMemo(
    () => Array.from(new Set(allHospitalsWithDistance.map((h) => h.division))),
    [allHospitalsWithDistance]
  );

  const nearbyWithin25Count = useMemo(
    () => allHospitalsWithDistance.filter((h) => h.distanceKm !== null && h.distanceKm <= 25).length,
    [allHospitalsWithDistance]
  );

  const topRatedHospitals = useMemo(() => {
    return allHospitalsWithDistance
      .map((h) => ({
        hospital: h,
        summary: summaries[h.id],
      }))
      .filter((x) => x.summary && x.summary.avg_overall >= 4.0)
      .sort((a, b) => {
        const scoreDiff = (b.summary?.avg_overall || 0) - (a.summary?.avg_overall || 0);
        if (Math.abs(scoreDiff) > 0.05) return scoreDiff;
        return (b.summary?.avg_treatment_quality || 0) - (a.summary?.avg_treatment_quality || 0);
      })
      .slice(0, 4);
  }, [allHospitalsWithDistance, summaries]);

  const filteredHospitals = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = allHospitalsWithDistance.filter((h) => {
      if (hospitalType !== 'all' && h.type !== hospitalType) return false;
      if (divisionFilter !== 'all' && h.division !== divisionFilter) return false;
      if (onlyNearby25Km && userLocation && (h.distanceKm === null || h.distanceKm > 25)) return false;
      if (onlyTopRated) {
        const s = summaries[h.id];
        if (!s || s.avg_overall < 4) return false;
      }
      if (!q) return true;
      const docHit = (h.doctors || []).some(
        (d) => d.name.toLowerCase().includes(q) || d.specialty.toLowerCase().includes(q)
      );
      return (
        docHit ||
        h.name.toLowerCase().includes(q) ||
        h.address.toLowerCase().includes(q) ||
        h.division.toLowerCase().includes(q) ||
        h.hotline.toLowerCase().includes(q) ||
        h.emergencyMobile.toLowerCase().includes(q)
      );
    });

    if (sortBy === 'nearest' && userLocation) {
      return [...list].sort(
        (a, b) => (a.distanceKm ?? 99999) - (b.distanceKm ?? 99999)
      );
    }
    if (sortBy === 'rating' || (sortBy === 'nearest' && !userLocation)) {
      return [...list].sort((a, b) => {
        const sa = summaries[a.id]?.avg_overall || 0;
        const sb = summaries[b.id]?.avg_overall || 0;
        if (sb !== sa) return sb - sa;
        return (summaries[b.id]?.review_count || 0) - (summaries[a.id]?.review_count || 0);
      });
    }
    if (sortBy === 'treatment') {
      return [...list].sort((a, b) => {
        const ta = summaries[a.id]?.avg_treatment_quality || 0;
        const tb = summaries[b.id]?.avg_treatment_quality || 0;
        if (tb !== ta) return tb - ta;
        return (summaries[b.id]?.avg_overall || 0) - (summaries[a.id]?.avg_overall || 0);
      });
    }
    if (sortBy === 'reviews') {
      return [...list].sort(
        (a, b) => (summaries[b.id]?.review_count || 0) - (summaries[a.id]?.review_count || 0)
      );
    }
    return list;
  }, [allHospitalsWithDistance, hospitalType, divisionFilter, onlyNearby25Km, onlyTopRated, query, sortBy, summaries, userLocation]);

  const govCount = useMemo(
    () => allHospitalsWithDistance.filter((h) => h.type === 'government').length,
    [allHospitalsWithDistance]
  );
  const prvCount = useMemo(
    () => allHospitalsWithDistance.filter((h) => h.type === 'private').length,
    [allHospitalsWithDistance]
  );

  const activeHospitalReviews = useMemo(() => {
    if (!activeHospital) return [];
    return reviews.filter((r) => r.hospital_id === activeHospital.id);
  }, [reviews, activeHospital]);

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeHospital) return;
    setReviewError(null);
    setReviewSuccess(null);
    setSubmittingReview(true);
    try {
      const res = await apiRequest<{
        review: HospitalReviewItem;
        summary: HospitalReviewSummary;
      }>('/api/hospitals/reviews', {
        method: 'POST',
        body: JSON.stringify({
          hospitalId: activeHospital.id,
          hospitalName: activeHospital.name,
          reviewerName: reviewerName.trim(),
          overallRating,
          treatmentQualityRating,
          emergencySpeedRating,
          doctorCareRating,
          cleanlinessRating,
          serviceTag,
          comment: comment.trim(),
        }),
      });
      setReviews((prev) => [res.review, ...prev]);
      if (res.summary) {
        setSummaries((prev) => ({
          ...prev,
          [res.summary.hospital_id]: res.summary,
        }));
      }
      setComment('');
      setReviewSuccess('আপনার রিভিউ ও চিকিৎসা ব্যবস্থার মান রেটিং সফলভাবে যুক্ত হয়েছে।');
    } catch (err) {
      setReviewError((err as Error).message);
    } finally {
      setSubmittingReview(false);
    }
  };

  return (
    <div className={compact ? 'space-y-8' : 'space-y-12'}>
      {/* 1. National & Emergency Hotline Strip */}
      <div>
        <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
          <div>
            <p className="text-xs font-semibold text-[#EF4444]">যাচাইকৃত ২৪/৭ সরকারি ও মানবিক হটলাইন</p>
            <h2 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              জাতীয় জরুরি হটলাইন নম্বরসমূহ (৯৯৯ ও অন্যান্য)
            </h2>
            <p className="mt-1.5 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
              বাংলাদেশ সরকারের সরকারি পোর্টাল ও স্বাস্থ্য অধিদপ্তর (DGHS) অনুযায়ী যাচাইকৃত জরুরি নম্বরে সরাসরি ১-ক্লিকে কল করুন।
            </p>
          </div>
          <a
            href="tel:999"
            className="inline-flex items-center gap-2 rounded-xl bg-[#EF4444] px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-red-600 transition-colors"
          >
            <PhoneCall className="h-4 w-4" />
            এখনই ৯৯৯-এ কল করুন
          </a>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {EMERGENCY_HOTLINES.map((h) => {
            const accent =
              h.priority === 'critical'
                ? 'border-red-500/45 bg-red-500/8 text-red-600 dark:text-red-400'
                : h.priority === 'medical'
                  ? 'border-[#12B8A6]/45 bg-[#12B8A6]/8 text-[#0e9485] dark:text-[#12B8A6]'
                  : h.priority === 'rescue'
                    ? 'border-[#F59E0B]/45 bg-[#F59E0B]/8 text-amber-700 dark:text-[#F59E0B]'
                    : 'border-[#38BDF8]/45 bg-[#38BDF8]/8 text-sky-700 dark:text-[#38BDF8]';

            return (
              <div
                key={h.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-5 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${accent}`}>
                      {h.badge}
                    </span>
                    <Phone className="h-4 w-4 text-slate-400" />
                  </div>
                  <p className="mt-3 font-mono text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                    {h.number}
                  </p>
                  <h3 className="mt-1 text-sm font-bold text-slate-900 dark:text-white">{h.title}</h3>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{h.subtitle}</p>
                </div>
                <a
                  href={h.telHref}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-[#12B8A6] hover:text-[#12B8A6] transition-colors"
                >
                  <PhoneCall className="h-3.5 w-3.5" />
                  কল করুন ({h.number.split('/')[0].trim()})
                </a>
              </div>
            );
          })}
        </div>
      </div>

      {/* 2. Top-Rated Hospitals Leaderboard Strip */}
      {topRatedHospitals.length > 0 && (
        <div className="rounded-2xl border border-amber-500/35 bg-gradient-to-br from-amber-500/5 via-white to-[#12B8A6]/5 dark:from-amber-500/10 dark:via-[#111B2E] dark:to-[#12B8A6]/10 p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-amber-600 dark:text-amber-400 inline-flex items-center gap-1.5">
                <Award className="h-4 w-4" />
                রোগী ও নাগরিক রিভিউ অনুযায়ী সেরা চিকিৎসা ও সেবার হাসপাতাল
              </p>
              <h3 className="mt-0.5 text-lg font-bold text-slate-900 dark:text-white">
                সর্বোচ্চ রেটিংপ্রাপ্ত হাসপাতালসমূহ (ভালো চিকিৎসা ব্যবস্থা ও দ্রুত সেবা)
              </h3>
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              চিকিৎসা মান ও কমিউনিটি অভিজ্ঞতাভিত্তিক রেটিং
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {topRatedHospitals.map(({ hospital, summary }, idx) => (
              <button
                key={hospital.id}
                type="button"
                onClick={() => openHospitalModal(hospital, 'reviews')}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1120] p-4 hover:border-amber-400 transition-colors cursor-pointer space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-[#12B8A6]">
                    #{formatBnNumber(idx + 1)} · {hospital.type === 'government' ? 'সরকারি' : 'প্রাইভেট'}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-md bg-amber-400/15 px-2 py-0.5 text-xs font-bold text-amber-600 dark:text-amber-300">
                    <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                    {formatBnRating(summary!.avg_overall)}
                  </span>
                </div>
                <p className="text-xs font-bold text-slate-900 dark:text-white line-clamp-2">{hospital.name}</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  চিকিৎসা মান: {formatBnRating(summary!.avg_treatment_quality ?? summary!.avg_overall)}★ ·{' '}
                  {formatBnNumber(summary!.review_count)}টি রিভিউ
                </p>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 3. Government & Private Hospitals Directory with Front Signboard Banners, Chief Surgeons, Route & Reviews */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-5 sm:p-7 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#38BDF8]">
              <Hospital className="h-4 w-4" />
              হাসপাতাল ব্যানার, প্রধান সার্জন, ম্যাপ রুট ও চিকিৎসা মান রেটিং
            </div>
            <h3 className="mt-1 text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
              {userLocation
                ? `${userLocation.shortArea}-এর আশেপাশের সরকারি ও বেসরকারি হাসপাতালসমূহ`
                : 'বাংলাদেশের সরকারি ও বেসরকারি হাসপাতাল, প্রধান ডাক্তার/সার্জন ও জরুরি নম্বর'}
            </h3>
            <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              {userLocation
                ? `আপনার বর্তমান অবস্থান (${userLocation.placeName}) অনুযায়ী ২৫ কি.মি.-এর মধ্যে ${formatBnNumber(
                    nearbyWithin25Count
                  )}টি হাসপাতালসহ নিকটতমগুলো প্রথমে দেখানো হচ্ছে।`
                : 'প্রতিটি হাসপাতালের সামনের সাইনবোর্ড ব্যানার, যাচাইকৃত প্রধান সার্জন ও অভিজ্ঞ ডাক্তারদের তালিকা, ম্যাপ ধরে সরাসরি যাওয়ার রুট এবং রোগীদের চিকিৎসা মান রেটিং দেখুন।'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="rounded-lg border border-sky-500/40 bg-sky-500/10 px-2.5 py-1 font-semibold text-sky-700 dark:text-sky-300">
              সরকারি: {formatBnNumber(govCount)}টি
            </span>
            <span className="rounded-lg border border-purple-500/40 bg-purple-500/10 px-2.5 py-1 font-semibold text-purple-700 dark:text-purple-300">
              প্রাইভেট: {formatBnNumber(prvCount)}টি
            </span>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-y border-slate-200 dark:border-slate-800 py-3">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ['all', 'সব হাসপাতাল'],
                ['government', 'সরকারি হাসপাতাল'],
                ['private', 'প্রাইভেট হাসপাতাল'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setHospitalType(key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  hospitalType === key
                    ? key === 'government'
                      ? 'bg-[#0284C7] text-white'
                      : key === 'private'
                        ? 'bg-[#9333EA] text-white'
                        : 'bg-[#12B8A6] text-[#0B1120]'
                    : 'border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#172338]'
                }`}
              >
                {label}
              </button>
            ))}

            {userLocation && (
              <button
                type="button"
                onClick={() => setOnlyNearby25Km((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  onlyNearby25Km
                    ? 'bg-[#12B8A6] text-[#0B1120]'
                    : 'border border-[#12B8A6]/40 text-[#0e9485] dark:text-[#12B8A6] hover:bg-[#12B8A6]/10'
                }`}
              >
                <MapPin className="h-3.5 w-3.5" />
                আশেপাশে ২৫ কি.মি. ({formatBnNumber(nearbyWithin25Count)})
              </button>
            )}

            <button
              type="button"
              onClick={() => setOnlyTopRated((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                onlyTopRated
                  ? 'bg-amber-400 text-[#0B1120]'
                  : 'border border-amber-500/40 text-amber-700 dark:text-amber-300 hover:bg-amber-500/10'
              }`}
            >
              <Star className="h-3.5 w-3.5 fill-current" />
              সেরা চিকিৎসা মান (৪★+)
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={sortBy}
              onChange={(e) =>
                setSortBy(e.target.value as 'nearest' | 'rating' | 'treatment' | 'reviews' | 'default')
              }
              aria-label="ক্রম নির্বাচন করুন"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
            >
              <option value="nearest">নিকটতম আগে (লোকেশন অনুযায়ী)</option>
              <option value="rating">সেরা রেটিং আগে</option>
              <option value="treatment">ভালো চিকিৎসা ব্যবস্থা আগে</option>
              <option value="reviews">সর্বাধিক রিভিউ আগে</option>
              <option value="default">সব তালিকা (ডিফল্ট)</option>
            </select>

            <select
              value={divisionFilter}
              onChange={(e) => setDivisionFilter(e.target.value)}
              aria-label="বিভাগ অনুযায়ী হাসপাতাল খুঁজুন"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
            >
              <option value="all">সকল বিভাগ / শহর</option>
              {divisions.map((div) => (
                <option key={div} value={div}>
                  {div}
                </option>
              ))}
            </select>

            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="হাসপাতাল, ডাক্তার বা নম্বর..."
                className="w-48 sm:w-56 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] py-1.5 pl-8 pr-3 text-xs text-slate-900 dark:text-slate-100 focus:border-[#12B8A6] focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Hospital Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredHospitals.map((h) => {
            const isGov = h.type === 'government';
            const sum = summaries[h.id];
            const doctors = h.doctors || [];
            const mapsDirHref = `https://www.google.com/maps/dir/?api=1&destination=${h.lat},${h.lng}`;

            return (
              <div
                key={h.id}
                className={`rounded-xl border overflow-hidden flex flex-col justify-between transition-colors ${
                  isGov
                    ? 'border-sky-500/35 bg-slate-50 dark:bg-[#0B1120]/95'
                    : 'border-purple-500/35 bg-slate-50 dark:bg-[#0B1120]/95'
                }`}
              >
                <div>
                  {/* Hospital Front Signboard Banner */}
                  <HospitalFrontBanner hospital={h} photoUrl={placePhotos[h.id]} />

                  <div className="p-4 space-y-3">
                    {h.distanceKm !== null && (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="inline-flex items-center gap-1 rounded-md bg-[#12B8A6]/15 border border-[#12B8A6]/35 px-2 py-0.5 font-bold text-[#0e9485] dark:text-[#12B8A6]">
                          <MapPin className="h-3 w-3" />
                          {formatDistanceBn(h.distanceKm)} দূরে
                        </span>
                        {h.isLiveDiscovered && (
                          <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                            লাইভ ম্যাপ থেকে শনাক্ত
                          </span>
                        )}
                      </div>
                    )}

                    {/* Rating & Treatment Quality Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/25 bg-amber-500/5 px-2.5 py-1.5 text-xs">
                      {sum ? (
                        <>
                          <div className="inline-flex items-center gap-1 font-bold text-amber-600 dark:text-amber-300">
                            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                            <span>{formatBnRating(sum.avg_overall)}</span>
                            <span className="font-normal text-[11px] text-slate-500 dark:text-slate-400">
                              ({formatBnNumber(sum.review_count)} রিভিউ)
                            </span>
                          </div>
                          <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                            চিকিৎসা মান: {formatBnRating(sum.avg_treatment_quality ?? sum.avg_overall)}★
                          </span>
                        </>
                      ) : (
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          এখনো রিভিউ নেই — চিকিৎসা মান রেটিং দিন
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-slate-600 dark:text-slate-400 flex items-start gap-1.5">
                      <Building2 className="h-3.5 w-3.5 shrink-0 mt-0.5 text-slate-400" />
                      <span>{h.address}</span>
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{h.services}</p>

                    {/* Official Emergency Phone Box */}
                    <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-2.5 space-y-1 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-slate-500 dark:text-slate-400 shrink-0">হটলাইন:</span>
                        <span className="font-mono font-bold text-right text-slate-900 dark:text-white">{h.hotline}</span>
                      </div>
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-slate-500 dark:text-slate-400 shrink-0">ইমার্জেন্সি:</span>
                        <span className="font-mono font-semibold text-right text-[#0e9485] dark:text-[#12B8A6]">
                          {h.emergencyMobile}
                        </span>
                      </div>
                    </div>

                    {/* Featured Chief Surgeons & Senior Physicians */}
                    {doctors.length > 0 && (
                      <div className="rounded-lg border border-[#12B8A6]/30 bg-[#12B8A6]/5 p-2.5 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0e9485] dark:text-[#12B8A6]">
                            <Stethoscope className="h-3.5 w-3.5" />
                            প্রধান সার্জন ও বিশেষজ্ঞ চিকিৎসক
                          </span>
                          <button
                            type="button"
                            onClick={() => openHospitalModal(h, 'doctors')}
                            className="text-[11px] font-bold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                          >
                            সব ({formatBnNumber(doctors.length)}) ↗
                          </button>
                        </div>
                        <div className="space-y-1">
                          {doctors.slice(0, 2).map((doc) => (
                            <div
                              key={doc.name}
                              className="rounded border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-[#111B2E] px-2 py-1"
                            >
                              <p className="text-[11px] font-bold text-slate-900 dark:text-white truncate">{doc.name}</p>
                              <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                                {doc.specialty}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Card Actions */}
                <div className="px-4 pb-4 space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <a
                      href={h.telHref}
                      className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#12B8A6] px-2.5 py-2 text-xs font-semibold text-[#0B1120] hover:bg-[#0ea594] transition-colors"
                    >
                      <PhoneCall className="h-3.5 w-3.5" />
                      জরুরি কল
                    </a>
                    {onFocusHospital ? (
                      <button
                        type="button"
                        onClick={() => onFocusHospital(h, true)}
                        className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#0284C7] px-2.5 py-2 text-xs font-semibold text-white hover:bg-sky-700 cursor-pointer"
                      >
                        <Navigation className="h-3.5 w-3.5" />
                        ম্যাপ ধরে যান
                      </button>
                    ) : (
                      <a
                        href={mapsDirHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#0284C7] px-2.5 py-2 text-xs font-semibold text-white hover:bg-sky-700"
                      >
                        <Navigation className="h-3.5 w-3.5" />
                        ম্যাপ ধরে যান
                      </a>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => openHospitalModal(h, 'doctors')}
                      className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#12B8A6]/40 bg-[#12B8A6]/10 px-2 py-1.5 text-[11px] font-semibold text-[#0e9485] dark:text-[#12B8A6] hover:bg-[#12B8A6]/20 cursor-pointer"
                    >
                      <Stethoscope className="h-3.5 w-3.5" />
                      ডাক্তার ও সার্জন ({formatBnNumber(doctors.length)})
                    </button>
                    <button
                      type="button"
                      onClick={() => openHospitalModal(h, 'reviews')}
                      className="inline-flex items-center justify-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2 py-1.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 cursor-pointer"
                    >
                      <MessageSquarePlus className="h-3.5 w-3.5" />
                      চিকিৎসা মান ({formatBnNumber(sum?.review_count || 0)})
                    </button>
                  </div>

                  <div className="flex items-center justify-between text-[11px] pt-0.5">
                    {onFocusHospital ? (
                      <button
                        type="button"
                        onClick={() => onFocusHospital(h, false)}
                        className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-300 hover:text-[#38BDF8] cursor-pointer"
                      >
                        <MapPin className="h-3 w-3 text-[#38BDF8]" />
                        ম্যাপে অবস্থান দেখুন
                      </button>
                    ) : (
                      <span />
                    )}
                    <a
                      href={mapsDirHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-sky-600 dark:text-sky-400 hover:underline"
                    >
                      গুগল ম্যাপ ডিরেকশন
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {filteredHospitals.length === 0 && (
          <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
            আপনার খোঁজা তথ্যের সাথে মিল রেখে কোনো হাসপাতাল বা চিকিৎসক পাওয়া যায়নি। ফিল্টার পরিবর্তন করে আবার চেষ্টা করুন।
          </p>
        )}
      </div>

      {/* 4. Necessary Emergency Information & Preparedness Guidelines */}
      <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-5 sm:p-7 space-y-4">
        <div className="flex items-center gap-2 text-amber-600 dark:text-amber-300">
          <ShieldAlert className="h-5 w-5" />
          <h3 className="text-lg font-bold">দুর্যোগ ও জরুরি পরিস্থিতিতে প্রয়োজনীয় তথ্য ও করণীয়</h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {EMERGENCY_GUIDE_ITEMS.map((guide) => (
            <div
              key={guide.title}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-4 space-y-2.5"
            >
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <Info className="h-4 w-4 text-[#12B8A6] shrink-0" />
                <span>{guide.title}</span>
              </div>
              <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed list-disc pl-4">
                {guide.points.map((pt) => (
                  <li key={pt}>{pt}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>

      {/* 5. HOSPITAL DETAILS MODAL (BANNER + CHIEF SURGEONS / DOCTORS + TREATMENT QUALITY REVIEWS) */}
      {activeHospital && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-5 sm:p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between gap-3">
              <span className="text-xs font-bold text-[#12B8A6]">হাসপাতালের বিস্তারিত তথ্য, চিকিৎসক ও চিকিৎসা মান</span>
              <button
                type="button"
                onClick={() => setActiveHospital(null)}
                aria-label="পপআপ বন্ধ করুন"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-[#172338] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Hospital Front Signboard Banner */}
            <HospitalFrontBanner hospital={activeHospital} photoUrl={placePhotos[activeHospital.id]} large />

            {/* Address + Quick Map Route & Emergency Call Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1120] px-3.5 py-2.5 text-xs">
              <div className="min-w-0">
                <p className="font-medium text-slate-800 dark:text-slate-200">{activeHospital.address}</p>
                <p className="font-mono text-[11px] text-[#0e9485] dark:text-[#12B8A6]">
                  ইমার্জেন্সি: {activeHospital.emergencyMobile}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <a
                  href={activeHospital.telHref}
                  className="rounded-lg bg-[#12B8A6] px-3 py-1.5 text-xs font-bold text-[#0B1120] hover:bg-[#0ea594]"
                >
                  কল করুন
                </a>
                {onFocusHospital && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = activeHospital;
                      setActiveHospital(null);
                      onFocusHospital(target, true);
                    }}
                    className="rounded-lg bg-[#0284C7] px-3 py-1.5 text-xs font-bold text-white hover:bg-sky-700 cursor-pointer"
                  >
                    ম্যাপ ধরে রুট দেখুন
                  </button>
                )}
              </div>
            </div>

            {/* Modal Tabs */}
            <div className="grid grid-cols-2 gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
              <button
                type="button"
                onClick={() => setModalTab('doctors')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition-colors cursor-pointer ${
                  modalTab === 'doctors'
                    ? 'bg-[#12B8A6] text-[#0B1120]'
                    : 'border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                <Stethoscope className="h-4 w-4" />
                প্রধান সার্জন ও ডাক্তার ({formatBnNumber((activeHospital.doctors || []).length)})
              </button>
              <button
                type="button"
                onClick={() => setModalTab('reviews')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition-colors cursor-pointer ${
                  modalTab === 'reviews'
                    ? 'bg-amber-400 text-[#0B1120]'
                    : 'border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                <Star className="h-4 w-4" />
                চিকিৎসার মান ও রিভিউ ({formatBnNumber(activeHospitalReviews.length)})
              </button>
            </div>

            {/* TAB 1: VERIFIED CHIEF SURGEONS & DOCTORS */}
            {modalTab === 'doctors' && (
              <div className="space-y-3">
                <div className="rounded-lg border border-sky-500/30 bg-sky-500/8 px-3 py-2 text-[11px] text-sky-800 dark:text-sky-200">
                  এই হাসপাতালের যাচাইকৃত সিনিয়র কনসালটেন্ট, বিভাগীয় প্রধান ও সার্জনদের তালিকা এবং সিরিয়াল/জরুরি যোগাযোগ নম্বর নিচে দেওয়া হলো:
                </div>

                {(activeHospital.doctors || []).length > 0 ? (
                  <div className="space-y-2.5">
                    {(activeHospital.doctors || []).map((doc) => (
                      <div
                        key={doc.name}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1120] p-3.5 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <h4 className="text-sm font-bold text-slate-900 dark:text-white">{doc.name}</h4>
                          <p className="text-xs font-medium text-[#0e9485] dark:text-[#12B8A6]">{doc.designation}</p>
                          <p className="text-[11px] text-slate-600 dark:text-slate-300">বিশেষজ্ঞতা: {doc.specialty}</p>
                          <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            যোগাযোগ / সিরিয়াল: {doc.contactNumber}
                          </p>
                        </div>
                        <a
                          href={doc.telHref}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#12B8A6] px-3 py-2 text-xs font-bold text-[#0B1120] hover:bg-[#0ea594] shrink-0"
                        >
                          <PhoneCall className="h-3.5 w-3.5" />
                          কল করুন
                        </a>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 text-center text-xs text-slate-500">
                    সরাসরি দায়িত্বরত চিকিৎসক ও জরুরি ওয়ার্ডের সাথে কথা বলতে হাসপাতালের হটলাইন ({activeHospital.hotline}) নম্বরে কল করুন।
                  </p>
                )}
              </div>
            )}

            {/* TAB 2: TREATMENT QUALITY RATING & REVIEWS */}
            {modalTab === 'reviews' && (
              <div className="space-y-4">
                {summaries[activeHospital.id] && (
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3.5 text-center">
                    <div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">সামগ্রিক মান</p>
                      <p className="mt-1 text-lg font-bold text-amber-600 dark:text-amber-300">
                        ★ {formatBnRating(summaries[activeHospital.id].avg_overall)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">চিকিৎসা ব্যবস্থা</p>
                      <p className="mt-1 text-base font-bold text-emerald-600 dark:text-emerald-300">
                        {formatBnRating(
                          summaries[activeHospital.id].avg_treatment_quality ?? summaries[activeHospital.id].avg_overall
                        )}{' '}
                        / ৫
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">জরুরি সাড়া</p>
                      <p className="mt-1 text-base font-bold text-slate-900 dark:text-white">
                        {formatBnRating(summaries[activeHospital.id].avg_emergency_speed)} / ৫
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">ডাক্তারের যত্ন</p>
                      <p className="mt-1 text-base font-bold text-slate-900 dark:text-white">
                        {formatBnRating(summaries[activeHospital.id].avg_doctor_care)} / ৫
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">পরিচ্ছন্নতা</p>
                      <p className="mt-1 text-base font-bold text-slate-900 dark:text-white">
                        {formatBnRating(summaries[activeHospital.id].avg_cleanliness)} / ৫
                      </p>
                    </div>
                  </div>
                )}

                <form
                  onSubmit={handleSubmitReview}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1120] p-4 space-y-3"
                >
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    এই হাসপাতালের চিকিৎসা ব্যবস্থা কতটা ভালো? রেটিং ও রিভিউ দিন
                  </h4>

                  {reviewSuccess && (
                    <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
                      {reviewSuccess}
                    </div>
                  )}
                  {reviewError && (
                    <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-300">
                      {reviewError}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                        আপনার নাম *
                      </label>
                      <input
                        type="text"
                        required
                        minLength={2}
                        maxLength={80}
                        value={reviewerName}
                        onChange={(e) => setReviewerName(e.target.value)}
                        placeholder="যেমন: রাকিবুল ইসলাম"
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111B2E] px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                        সেবার প্রধান বৈশিষ্ট্য
                      </label>
                      <select
                        value={serviceTag}
                        onChange={(e) => setServiceTag(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111B2E] px-3 py-2 text-xs"
                      >
                        {SERVICE_TAGS.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-3">
                    <StarPicker label="সামগ্রিক রেটিং" value={overallRating} onChange={setOverallRating} />
                    <StarPicker
                      label="চিকিৎসা ব্যবস্থার মান (ভালো চিকিৎসা)"
                      value={treatmentQualityRating}
                      onChange={setTreatmentQualityRating}
                    />
                    <StarPicker
                      label="জরুরি বিভাগে সাড়ার গতি"
                      value={emergencySpeedRating}
                      onChange={setEmergencySpeedRating}
                    />
                    <StarPicker label="চিকিৎসক ও সেবার যত্ন" value={doctorCareRating} onChange={setDoctorCareRating} />
                    <StarPicker label="পরিষ্কার-পরিচ্ছন্নতা" value={cleanlinessRating} onChange={setCleanlinessRating} />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      চিকিৎসা ব্যবস্থার মান ও অভিজ্ঞতা লিখুন *
                    </label>
                    <textarea
                      rows={2}
                      required
                      minLength={5}
                      maxLength={600}
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      placeholder="যেমন: চিকিৎসা ব্যবস্থা কতটা ভালো, ডাক্তার-নার্সের যত্ন, জরুরি বিভাগে কত দ্রুত সেবা মিলেছে..."
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111B2E] px-3 py-2 text-xs"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submittingReview}
                    className="rounded-xl bg-[#12B8A6] px-5 py-2 text-xs font-bold text-[#0B1120] hover:bg-[#0ea594] disabled:opacity-60 cursor-pointer"
                  >
                    {submittingReview ? 'জমা হচ্ছে...' : 'রেটিং ও রিভিউ জমা দিন'}
                  </button>
                </form>

                {/* Reviews List */}
                <div className="space-y-3">
                  <h4 className="text-xs font-bold text-slate-500 dark:text-slate-400">
                    রোগী ও দর্শনার্থীদের রিভিউ ({formatBnNumber(activeHospitalReviews.length)}টি)
                  </h4>
                  {activeHospitalReviews.length === 0 ? (
                    <p className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 text-center text-xs text-slate-500">
                      এই হাসপাতালে এখনো কোনো রিভিউ দেওয়া হয়নি। ওপরের ফর্মে আপনার অভিজ্ঞতা যোগ করুন।
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {activeHospitalReviews.map((rev) => (
                        <div
                          key={rev.id}
                          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1120] p-3.5 space-y-1.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-slate-900 dark:text-white">{rev.reviewer_name}</span>
                              {rev.service_tag && (
                                <span className="rounded bg-[#12B8A6]/15 px-2 py-0.5 text-[10px] font-semibold text-[#0e9485] dark:text-[#12B8A6]">
                                  {rev.service_tag}
                                </span>
                              )}
                            </div>
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-500">
                              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                              {formatBnNumber(rev.overall_rating)} / ৫
                            </span>
                          </div>
                          <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">{rev.comment}</p>
                          <p className="text-[10px] text-slate-400">
                            চিকিৎসা মান: {formatBnNumber(rev.treatment_quality_rating ?? rev.overall_rating)}★ · জরুরি গতি:{' '}
                            {formatBnNumber(rev.emergency_speed_rating)}★ · ডাক্তার:{' '}
                            {formatBnNumber(rev.doctor_care_rating)}★ · পরিচ্ছন্নতা:{' '}
                            {formatBnNumber(rev.cleanliness_rating)}★ · {rev.created_at}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
