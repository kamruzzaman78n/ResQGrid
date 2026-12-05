import type { HospitalEntry } from '../data/emergencyDirectory';
import { isQuotaError } from '../hooks/useAutocompleteSuggestions';
import { formatBnNumber } from './bnLabels';

export interface NearbyPlaceChip {
  name: string;
  address: string;
  lat: number;
  lng: number;
  typeLabel?: string;
}

export interface NearbyRefugePlace {
  name: string;
  address: string;
  lat: number;
  lng: number;
  typeLabel?: string;
  distanceKm: number;
}

export interface NearbyHospitalPlace extends HospitalEntry {
  distanceKm: number;
  isLiveDiscovered?: boolean;
}

export interface UserLocationContext {
  lat: number;
  lng: number;
  accuracy: number;
  placeName: string;
  address: string;
  shortArea: string;
  typeLabel?: string;
  isDeviceGps: boolean;
  presetId?: string;
  nearbyPlaces: NearbyPlaceChip[];
  nearbyRefuges: NearbyRefugePlace[];
  nearbyHospitals: NearbyHospitalPlace[];
  updatedAt: number;
}

export interface BangladeshPresetLocation {
  id: string;
  name: string;
  aliases?: string[];
  lat: number;
  lng: number;
  zoom: number;
}

export const BANGLADESH_PRESET_LOCATIONS: BangladeshPresetLocation[] = [
  { id: 'live', name: 'আমার ডিভাইস (লাইভ GPS)', lat: 23.685, lng: 90.3563, zoom: 16 },
  { id: 'overview', name: 'বাংলাদেশ (সারা দেশ)', aliases: ['bangladesh'], lat: 23.685, lng: 90.3563, zoom: 7 },
  { id: 'savar', name: 'সাভার, ঢাকা', aliases: ['savar', 'সাভার', 'ashulia', 'আশুলিয়া'], lat: 23.8583, lng: 90.2667, zoom: 14 },
  { id: 'dhaka', name: 'ঢাকা', aliases: ['dhaka', 'ঢাকা'], lat: 23.8103, lng: 90.4125, zoom: 13 },
  { id: 'gazipur', name: 'গাজীপুর', aliases: ['gazipur', 'গাজীপুর'], lat: 23.9999, lng: 90.4203, zoom: 13 },
  { id: 'tongi', name: 'টঙ্গী, গাজীপুর', aliases: ['tongi', 'টঙ্গী'], lat: 23.8975, lng: 90.4027, zoom: 14 },
  { id: 'narayanganj', name: 'নারায়ণগঞ্জ', aliases: ['narayanganj', 'নারায়ণগঞ্জ'], lat: 23.6238, lng: 90.5, zoom: 13 },
  { id: 'tangail', name: 'টাঙ্গাইল', aliases: ['tangail', 'টাঙ্গাইল'], lat: 24.2513, lng: 89.9167, zoom: 13 },
  { id: 'chattogram', name: 'চট্টগ্রাম', aliases: ['chattogram', 'chittagong', 'চট্টগ্রাম'], lat: 22.3569, lng: 91.7832, zoom: 13 },
  { id: 'sylhet', name: 'সিলেট', aliases: ['sylhet', 'সিলেট'], lat: 24.8949, lng: 91.8687, zoom: 13 },
  { id: 'khulna', name: 'খুলনা', aliases: ['khulna', 'খুলনা'], lat: 22.8456, lng: 89.5403, zoom: 13 },
  { id: 'rajshahi', name: 'রাজশাহী', aliases: ['rajshahi', 'রাজশাহী'], lat: 24.3745, lng: 88.6042, zoom: 13 },
  { id: 'barishal', name: 'বরিশাল', aliases: ['barishal', 'barisal', 'বরিশাল'], lat: 22.701, lng: 90.3535, zoom: 13 },
  { id: 'rangpur', name: 'রংপুর', aliases: ['rangpur', 'রংপুর'], lat: 25.7439, lng: 89.2752, zoom: 13 },
  { id: 'mymensingh', name: 'ময়মনসিংহ', aliases: ['mymensingh', 'ময়মনসিংহ'], lat: 24.7471, lng: 90.4203, zoom: 13 },
  { id: 'coxsbazar', name: 'কক্সবাজার', aliases: ["cox's bazar", 'coxs bazar', 'কক্সবাজার'], lat: 21.4272, lng: 92.0058, zoom: 13 },
  { id: 'cumilla', name: 'কুমিল্লা', aliases: ['cumilla', 'comilla', 'কুমিল্লা'], lat: 23.4607, lng: 91.1809, zoom: 13 },
  { id: 'bogura', name: 'বগুড়া', aliases: ['bogura', 'bogra', 'বগুড়া'], lat: 24.8465, lng: 89.3773, zoom: 13 },
  { id: 'jessore', name: 'যশোর', aliases: ['jessore', 'jashore', 'যশোর'], lat: 23.1634, lng: 89.2182, zoom: 13 },
  { id: 'dinajpur', name: 'দিনাজপুর', aliases: ['dinajpur', 'দিনাজপুর'], lat: 25.6217, lng: 88.6355, zoom: 13 },
];

export function classifyHospitalType(name: string): 'government' | 'private' {
  if (
    /সরকারি|মেডিকেল কলেজ|সদর হাসপাতাল|জেলা হাসপাতাল|জেনারেল হাসপাতাল|উপজেলা স্বাস্থ্য|স্বাস্থ্য কমপ্লেক্স|মাতৃসদন|সংক্রামক ব্যাধি|বক্ষব্যাধি|চক্ষু বিজ্ঞান|নিউরোসায়েন্স|হৃদরোগ ইনস্টিটিউট|পঙ্গু হাসপাতাল|নিটোর|বিএসএমএমইউ|পিজি হাসপাতাল|কুর্মিটোলা|মুগদা|স্যার সলিমুল্লাহ|মিটফোর্ড|সোহরাওয়ার্দী|ঢাকা মেডিকেল|চট্টগ্রাম মেডিকেল|ওসমানী মেডিকেল|রাজশাহী মেডিকেল|খুলনা মেডিকেল|শের-ই-বাংলা|রংপুর মেডিকেল|ময়মনসিংহ মেডিকেল|কুমিল্লা মেডিকেল|জিয়াউর রহমান মেডিকেল|শহীদ তাজউদ্দীন|ক্যান্টনমেন্ট|সিএমএইচ|পুলিশ হাসপাতাল|government|govt\.?|medical college|general hospital|sadar|district hospital|upazila health|health complex|cmh|bsmmu|dmch|cmch|rmch|kmch|somch|nitor|nins|nicvd|kurmitola|mugda|savar uhc/i.test(
      name
    )
  ) {
    return 'government';
  }
  return 'private';
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function formatDistanceBn(km: number): string {
  if (!Number.isFinite(km)) return '';
  if (km < 1) {
    const meters = Math.max(10, Math.round(km * 1000));
    return `${formatBnNumber(meters)} মিটার`;
  }
  return `${Number(km.toFixed(1)).toLocaleString('bn-BD', { maximumFractionDigits: 1 })} কি.মি.`;
}

export function deriveShortArea(placeName: string, address?: string): string {
  const cleanPlace = placeName
    .replace(/,\s*বাংলাদেশ$/i, '')
    .replace(/,\s*Bangladesh$/i, '')
    .trim();
  if (cleanPlace && !/^নির্বাচিত স্থান/i.test(cleanPlace)) {
    const firstPart = cleanPlace.split(',')[0]?.trim();
    if (firstPart) return firstPart;
  }
  if (address) {
    const addrParts = address
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s && !/^বাংলাদেশ$|^Bangladesh$/i.test(s));
    if (addrParts.length > 0) return addrParts[0];
  }
  return 'বাংলাদেশ';
}

export async function resolveLocationContext(
  lat: number,
  lng: number,
  options?: {
    overridePlaceName?: string;
    overrideAddress?: string;
    overrideTypeLabel?: string;
    accuracy?: number;
    isDeviceGps?: boolean;
    presetId?: string;
    initialNearbyPlaces?: NearbyPlaceChip[];
  }
): Promise<UserLocationContext> {
  const nearbyPlaces: NearbyPlaceChip[] = [...(options?.initialNearbyPlaces || [])];
  const nearbyRefuges: NearbyRefugePlace[] = [];
  const nearbyHospitals: NearbyHospitalPlace[] = [];

  let resolvedPlaceName = options?.overridePlaceName || '';
  let resolvedAddress = options?.overrideAddress || '';
  let resolvedTypeLabel = options?.overrideTypeLabel;

  // 1. Google Maps Places API (New) dynamic lookup (POIs + Refuges + Nearby Hospitals within 25km)
  if (typeof window !== 'undefined' && window.google?.maps?.importLibrary) {
    try {
      const placesLib = (await window.google.maps.importLibrary('places')) as google.maps.PlacesLibrary;
      const { Place, SearchNearbyRankPreference } = placesLib;

      const [immediateRes, refugeRes, hospitalNearRes, hospitalWideRes, govHospitalTextRes] =
        await Promise.allSettled([
          Place.searchNearby({
            locationRestriction: { center: { lat, lng }, radius: 180 },
            maxResultCount: 6,
            rankPreference: SearchNearbyRankPreference.DISTANCE,
            fields: ['displayName', 'formattedAddress', 'location', 'primaryTypeDisplayName'],
            language: 'bn',
            region: 'bd',
          }),
          Place.searchNearby({
            locationRestriction: { center: { lat, lng }, radius: 2500 },
            includedTypes: ['school', 'university', 'community_center', 'mosque', 'stadium'],
            maxResultCount: 8,
            rankPreference: SearchNearbyRankPreference.DISTANCE,
            fields: ['displayName', 'formattedAddress', 'location', 'primaryTypeDisplayName'],
            language: 'bn',
            region: 'bd',
          }),
          Place.searchNearby({
            locationRestriction: { center: { lat, lng }, radius: 5000 },
            includedTypes: ['hospital'],
            maxResultCount: 20,
            rankPreference: SearchNearbyRankPreference.DISTANCE,
            fields: ['displayName', 'formattedAddress', 'location', 'primaryTypeDisplayName', 'nationalPhoneNumber'],
            language: 'bn',
            region: 'bd',
          }),
          Place.searchNearby({
            locationRestriction: { center: { lat, lng }, radius: 25000 },
            includedTypes: ['hospital'],
            maxResultCount: 20,
            rankPreference: SearchNearbyRankPreference.DISTANCE,
            fields: ['displayName', 'formattedAddress', 'location', 'primaryTypeDisplayName', 'nationalPhoneNumber'],
            language: 'bn',
            region: 'bd',
          }),
          Place.searchByText({
            textQuery: 'সরকারি হাসপাতাল মেডিকেল কলেজ হাসপাতাল সদর হাসপাতাল উপজেলা স্বাস্থ্য কমপ্লেক্স',
            includedType: 'hospital',
            locationBias: { center: { lat, lng }, radius: 25000 },
            maxResultCount: 20,
            fields: ['displayName', 'formattedAddress', 'location', 'primaryTypeDisplayName', 'nationalPhoneNumber'],
            language: 'bn',
            region: 'bd',
          }),
        ]);

      if (refugeRes.status === 'fulfilled') {
        const seen = new Set<string>();
        for (const p of refugeRes.value?.places || []) {
          const name = p.displayName || '';
          const loc = p.location;
          if (name && loc && !seen.has(name)) {
            seen.add(name);
            const pLat = loc.lat();
            const pLng = loc.lng();
            nearbyRefuges.push({
              name,
              address: p.formattedAddress || `${pLat.toFixed(5)}, ${pLng.toFixed(5)}`,
              lat: pLat,
              lng: pLng,
              typeLabel: p.primaryTypeDisplayName || 'নিরাপদ আশ্রয়স্থল',
              distanceKm: haversineKm(lat, lng, pLat, pLng),
            });
          }
        }
      } else if (isQuotaError(refugeRes.reason)) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }

      const collectedHospitalPlaces: google.maps.places.Place[] = [];
      for (const res of [govHospitalTextRes, hospitalNearRes, hospitalWideRes]) {
        if (res.status === 'fulfilled') {
          collectedHospitalPlaces.push(...(res.value?.places || []));
        } else if (isQuotaError(res.reason)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
      }

      const seenHospKeys = new Set<string>();
      for (const p of collectedHospitalPlaces) {
        const name = p.displayName || '';
        const loc = p.location;
        if (!name || !loc) continue;
        const pLat = loc.lat();
        const pLng = loc.lng();
        const distKm = haversineKm(lat, lng, pLat, pLng);
        if (distKm > 25.5) continue;

        const normalizedName = name.trim().toLowerCase();
        const isDup =
          seenHospKeys.has(normalizedName) ||
          nearbyHospitals.some((existing) => haversineKm(existing.lat, existing.lng, pLat, pLng) < 0.14);
        if (isDup) continue;

        seenHospKeys.add(normalizedName);
        const hType = classifyHospitalType(name);
        const rawPhone = p.nationalPhoneNumber || '';
        const cleanTel = rawPhone.replace(/[^\d+]/g, '');
        nearbyHospitals.push({
          id: `live-hosp-${pLat.toFixed(4)}-${pLng.toFixed(4)}`,
          name,
          type: hType,
          division: options?.overridePlaceName ? deriveShortArea(options.overridePlaceName) : 'নিকটস্থ এলাকা',
          address: p.formattedAddress || `${pLat.toFixed(5)}, ${pLng.toFixed(5)}`,
          lat: pLat,
          lng: pLng,
          hotline: rawPhone || (hType === 'government' ? '১৬২৬৩ / ৯৯৯' : '৯৯৯ (জরুরি সহায়তা)'),
          emergencyMobile: rawPhone || (hType === 'government' ? 'জাতীয় স্বাস্থ্য হটলাইন: ১৬২৬৩' : 'সরাসরি যোগাযোগ / ৯৯৯'),
          telHref: cleanTel ? `tel:${cleanTel}` : hType === 'government' ? 'tel:16263' : 'tel:999',
          services: p.primaryTypeDisplayName || (hType === 'government' ? 'সরকারি চিকিৎসা কেন্দ্র' : 'বেসরকারি হাসপাতাল'),
          bannerSubtitle: hType === 'government' ? 'GOVERNMENT MEDICAL FACILITY · লাইভ ম্যাপ তথ্য' : 'PRIVATE HOSPITAL / CLINIC · লাইভ ম্যাপ তথ্য',
          distanceKm: distKm,
          isLiveDiscovered: true,
        });
      }
      nearbyHospitals.sort((a, b) => a.distanceKm - b.distanceKm);

      if (immediateRes.status === 'fulfilled') {
        for (const p of immediateRes.value?.places || []) {
          const name = p.displayName || '';
          const address = p.formattedAddress || '';
          const loc = p.location;
          if (name && loc && !nearbyPlaces.some((np) => np.name === name)) {
            nearbyPlaces.push({
              name,
              address: address || `${loc.lat().toFixed(5)}, ${loc.lng().toFixed(5)}`,
              lat: loc.lat(),
              lng: loc.lng(),
              typeLabel: p.primaryTypeDisplayName || undefined,
            });
          }
        }
        if (!resolvedPlaceName && nearbyPlaces.length > 0) {
          resolvedPlaceName = nearbyPlaces[0].name;
          resolvedAddress = resolvedAddress || nearbyPlaces[0].address;
          resolvedTypeLabel = resolvedTypeLabel || nearbyPlaces[0].typeLabel;
        }
      } else if (isQuotaError(immediateRes.reason)) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
    } catch (err) {
      if (isQuotaError(err)) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
    }
  }

  // 2. Fallback reverse geocode via OpenStreetMap Nominatim if name/address still missing
  if (!resolvedPlaceName || !resolvedAddress) {
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&accept-language=bn`
      );
      if (res.ok) {
        const data = (await res.json()) as {
          name?: string;
          display_name?: string;
          address?: {
            amenity?: string;
            building?: string;
            road?: string;
            suburb?: string;
            neighbourhood?: string;
            town?: string;
            city?: string;
            county?: string;
            state_district?: string;
            district?: string;
            country?: string;
          };
        };
        const a = data.address;
        const primaryName =
          data.name ||
          a?.amenity ||
          a?.building ||
          a?.road ||
          a?.neighbourhood ||
          a?.suburb ||
          a?.town ||
          a?.city ||
          a?.county ||
          a?.state_district ||
          a?.district ||
          'বাংলাদেশ লোকেশন';
        const fullAddress =
          data.display_name ||
          [a?.road, a?.neighbourhood || a?.suburb, a?.town || a?.city || a?.district, a?.country]
            .filter(Boolean)
            .join(', ') ||
          `${lat.toFixed(5)}, ${lng.toFixed(5)}`;

        if (!resolvedPlaceName) resolvedPlaceName = primaryName;
        if (!resolvedAddress) resolvedAddress = fullAddress;
      }
    } catch {
      // Offline reverse geocoding ignore
    }
  }

  const finalPlaceName = resolvedPlaceName || `নির্বাচিত স্থান (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
  const finalAddress = resolvedAddress || `${lat.toFixed(5)}, ${lng.toFixed(5)}`;

  return {
    lat,
    lng,
    accuracy: options?.accuracy ?? 100,
    placeName: finalPlaceName,
    address: finalAddress,
    shortArea: deriveShortArea(finalPlaceName, finalAddress),
    typeLabel: resolvedTypeLabel,
    isDeviceGps: options?.isDeviceGps ?? false,
    presetId: options?.presetId,
    nearbyPlaces: nearbyPlaces.slice(0, 5),
    nearbyRefuges: nearbyRefuges.slice(0, 6),
    nearbyHospitals: nearbyHospitals.slice(0, 40),
    updatedAt: Date.now(),
  };
}

export async function searchBangladeshPlace(rawQuery: string): Promise<UserLocationContext | null> {
  const raw = rawQuery.trim();
  if (!raw) return null;
  const q = raw.toLowerCase();

  // 1. Check built-in Bangladesh hubs first (instant Savar / Dhaka / Gazipur switch)
  const presetMatch = BANGLADESH_PRESET_LOCATIONS.find(
    (loc) =>
      loc.id !== 'live' &&
      loc.id !== 'overview' &&
      (loc.name.toLowerCase() === q ||
        loc.name.toLowerCase().includes(q) ||
        loc.aliases?.some((al) => q === al || q.includes(al) || al.includes(q)))
  );

  if (presetMatch) {
    return resolveLocationContext(presetMatch.lat, presetMatch.lng, {
      overridePlaceName: presetMatch.name,
      overrideAddress: `${presetMatch.name}, বাংলাদেশ`,
      accuracy: 400,
      isDeviceGps: false,
      presetId: presetMatch.id,
    });
  }

  // 2. Google Places API TextSearch scoped to Bangladesh
  if (typeof window !== 'undefined' && window.google?.maps?.importLibrary) {
    try {
      const placesLib = (await window.google.maps.importLibrary('places')) as google.maps.PlacesLibrary;
      const res = await placesLib.Place.searchByText({
        textQuery: raw,
        region: 'bd',
        language: 'bn',
        maxResultCount: 5,
        fields: ['displayName', 'formattedAddress', 'location', 'primaryTypeDisplayName'],
      });
      const firstPlace = res?.places?.[0];
      if (firstPlace?.location) {
        const lat = firstPlace.location.lat();
        const lng = firstPlace.location.lng();
        const chips: NearbyPlaceChip[] = (res.places || [])
          .filter((p) => p.displayName && p.location)
          .map((p) => ({
            name: p.displayName || '',
            address: p.formattedAddress || '',
            lat: p.location!.lat(),
            lng: p.location!.lng(),
            typeLabel: p.primaryTypeDisplayName || undefined,
          }));
        return resolveLocationContext(lat, lng, {
          overridePlaceName: firstPlace.displayName || raw,
          overrideAddress: firstPlace.formattedAddress || 'বাংলাদেশ',
          overrideTypeLabel: firstPlace.primaryTypeDisplayName || undefined,
          accuracy: 35,
          isDeviceGps: false,
          initialNearbyPlaces: chips,
        });
      }
    } catch (err) {
      if (isQuotaError(err)) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
    }
  }

  // 3. Fallback OpenStreetMap Nominatim search scoped to Bangladesh
  try {
    const resp = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&countrycodes=bd&accept-language=bn&limit=1&q=${encodeURIComponent(
        raw
      )}`
    );
    const results = (await resp.json()) as Array<{ lat: string; lon: string; display_name: string }>;
    if (results.length > 0) {
      const lat = Number(results[0].lat);
      const lng = Number(results[0].lon);
      const name = results[0].display_name.split(',')[0]?.trim() || raw;
      return resolveLocationContext(lat, lng, {
        overridePlaceName: name,
        overrideAddress: results[0].display_name,
        accuracy: 80,
        isDeviceGps: false,
      });
    }
  } catch {
    // Ignore failure
  }

  return null;
}
