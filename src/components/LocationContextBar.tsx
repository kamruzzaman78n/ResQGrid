import React, { useState } from 'react';
import { LocateFixed, MapPin, Navigation, Search } from 'lucide-react';
import {
  BANGLADESH_PRESET_LOCATIONS,
  type UserLocationContext,
} from '../lib/location';

interface LocationContextBarProps {
  location: UserLocationContext | null;
  locating: boolean;
  locationError?: string | null;
  onRefreshGps: () => void;
  onSelectPreset: (presetId: string) => void | Promise<void>;
  onSearchPlace: (query: string) => Promise<boolean>;
  compact?: boolean;
}

export const LocationContextBar: React.FC<LocationContextBarProps> = ({
  location,
  locating,
  locationError,
  onRefreshGps,
  onSelectPreset,
  onSearchPlace,
  compact = false,
}) => {
  const [searchInput, setSearchInput] = useState('');
  const [searching, setSearching] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchInput.trim();
    if (!q) {
      onRefreshGps();
      return;
    }
    setLocalError(null);
    setSearching(true);
    try {
      const ok = await onSearchPlace(q);
      if (!ok) {
        setLocalError(`"${q}" নামে বাংলাদেশের কোনো স্থান পাওয়া যায়নি।`);
      }
    } finally {
      setSearching(false);
    }
  };

  const selectedValue =
    location?.isDeviceGps
      ? 'live'
      : location?.presetId && BANGLADESH_PRESET_LOCATIONS.some((p) => p.id === location.presetId)
        ? location.presetId
        : 'custom';

  return (
    <div
      className={`rounded-2xl border border-[#12B8A6]/40 bg-gradient-to-r from-[#12B8A6]/12 via-[#38BDF8]/8 to-white dark:to-[#111B2E] ${
        compact ? 'px-3.5 py-2.5' : 'px-4 py-3.5'
      } shadow-xs`}
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#12B8A6] text-[#0B1120]">
            <MapPin className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded bg-[#12B8A6]/20 px-1.5 py-0.5 text-[10px] font-bold text-[#0e9485] dark:text-[#12B8A6]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#12B8A6] animate-pulse" />
                {location?.isDeviceGps ? 'লাইভ ডিভাইস GPS' : 'নির্বাচিত এলাকা'}
              </span>
              <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                {location
                  ? `আপনার অবস্থান: ${location.placeName}`
                  : locating
                    ? 'আপনার বর্তমান অবস্থান শনাক্ত করা হচ্ছে...'
                    : 'আপনার অবস্থান নির্বাচন করুন (যেমন: সাভার, ঢাকা)'}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300 truncate">
              {location
                ? `${location.address} — সব হাসপাতাল, আশ্রয়কেন্দ্র, সতর্কতা ও এআই পরামর্শ এই এলাকার আশেপাশ অনুযায়ী দেখানো হচ্ছে।`
                : 'সাভার, ঢাকা বা যেকোনো স্থান থেকে লগইন করলে স্বয়ংক্রিয়ভাবে সেই এলাকার আশেপাশের হাসপাতাল ও আশ্রয়কেন্দ্র দেখাবে।'}
            </p>
            {(localError || locationError) && (
              <p className="mt-1 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                {localError || locationError}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onRefreshGps}
            disabled={locating}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#12B8A6] px-3 py-1.5 text-xs font-bold text-[#0B1120] hover:bg-[#0ea594] disabled:opacity-60 cursor-pointer"
          >
            <LocateFixed className="h-3.5 w-3.5" />
            {locating ? 'নির্ণয় হচ্ছে...' : 'লাইভ GPS'}
          </button>

          <select
            value={selectedValue}
            onChange={(e) => {
              const val = e.target.value;
              if (val !== 'custom') {
                void onSelectPreset(val);
              }
            }}
            aria-label="শহর বা এলাকা নির্বাচন করুন"
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1120] px-2.5 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer"
          >
            {selectedValue === 'custom' && location && (
              <option value="custom">{location.shortArea}</option>
            )}
            {BANGLADESH_PRESET_LOCATIONS.filter((l) => l.id !== 'overview').map((loc) => (
              <option key={loc.id} value={loc.id}>
                {loc.name}
              </option>
            ))}
          </select>

          <form onSubmit={handleSearch} className="flex items-center gap-1">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="যেমন: সাভার, ঢাকা, উত্তরা..."
                className="w-36 sm:w-44 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1120] py-1.5 pl-7 pr-2 text-xs text-slate-900 dark:text-slate-100 focus:border-[#12B8A6] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={searching}
              aria-label="অবস্থান পরিবর্তন করুন"
              className="inline-flex items-center gap-1 rounded-lg border border-[#12B8A6]/50 bg-[#12B8A6]/15 px-2.5 py-1.5 text-xs font-semibold text-[#0e9485] dark:text-[#12B8A6] hover:bg-[#12B8A6]/25 cursor-pointer"
            >
              <Navigation className="h-3 w-3" />
              {searching ? '...' : 'যান'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
