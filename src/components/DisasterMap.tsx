import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  APILoadingStatus,
  AdvancedMarker,
  Circle,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import type { AdvancedMarkerProps } from '@vis.gl/react-google-maps';
import { LeafletMapFallback } from './LeafletMapFallback';
import {
  AlertTriangle,
  Building2,
  Crosshair,
  Home,
  Hospital,
  Layers,
  LocateFixed,
  MapPin,
  Minus,
  Navigation,
  PhoneCall,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  BANGLADESH_HOSPITALS,
  EMERGENCY_HOTLINES,
  type HospitalEntry,
} from '../data/emergencyDirectory';
import { isQuotaError, useAutocompleteSuggestions } from '../hooks/useAutocompleteSuggestions';
import { CATEGORY_BN, SEVERITY_BN, STATUS_BN, formatBnNumber, labelBn } from '../lib/bnLabels';
import {
  BANGLADESH_PRESET_LOCATIONS,
  classifyHospitalType,
  deriveShortArea,
  formatDistanceBn,
  haversineKm,
  type NearbyHospitalPlace,
  type NearbyPlaceChip,
  type NearbyRefugePlace,
  type UserLocationContext,
} from '../lib/location';
import type { Disaster, DisasterArea, Incident, ResourceHub, Shelter, VolunteerZone } from '../types';

export interface MapFocusTarget {
  lat: number;
  lng: number;
  zoom?: number;
  label?: string;
  showRoute?: boolean;
  seq: number;
}

interface DisasterMapProps {
  disasters: Disaster[];
  areas?: DisasterArea[];
  incidents: Incident[];
  shelters: Shelter[];
  resourceHubs?: ResourceHub[];
  volunteerZones?: VolunteerZone[];
  isDark: boolean;
  heightClass?: string;
  autoLocate?: boolean;
  focusTarget?: MapFocusTarget | null;
  onLocationDetected?: (loc: { lat: number; lng: number; label: string }) => void;
  externalLocation?: UserLocationContext | null;
  onLocationContextChange?: (loc: UserLocationContext) => void;
}

type HospitalRangeBand = '0-1' | '1-5' | '5-15' | '15-25' | 'all';

const HOSPITAL_RANGE_BANDS: Array<{
  id: Exclude<HospitalRangeBand, 'all'>;
  title: string;
  subtitle: string;
  minKm: number;
  maxKm: number;
  zoom: number;
  ringColor: string;
}> = [
  { id: '0-1', title: '০ – ১ কি.মি.', subtitle: '১ কি.মি.-এর আশেপাশে', minKm: 0, maxKm: 1, zoom: 15, ringColor: '#0284C7' },
  { id: '1-5', title: '১ – ৫ কি.মি.', subtitle: '৪–৫ কি.মি. রেঞ্জ', minKm: 1, maxKm: 5, zoom: 13, ringColor: '#0EA5E9' },
  { id: '5-15', title: '৫ – ১৫ কি.মি.', subtitle: '১০–১৫ কি.মি. রেঞ্জ', minKm: 5, maxKm: 15, zoom: 12, ringColor: '#38BDF8' },
  { id: '15-25', title: '১৫ – ২৫ কি.মি.', subtitle: '২০–২৫ কি.মি. রেঞ্জ', minKm: 15, maxKm: 25, zoom: 11, ringColor: '#6366F1' },
];

interface LiveLocationState {
  lat: number;
  lng: number;
  accuracy: number;
  placeName: string;
  address: string;
  typeLabel?: string;
  isDeviceGps: boolean;
  presetId?: string;
  nearbyPlaces: NearbyPlaceChip[];
  nearbyRefuges: NearbyRefugePlace[];
  nearbyHospitals: NearbyHospitalPlace[];
}

interface SelectedInfoState {
  anchor: google.maps.marker.AdvancedMarkerElement;
  title: string;
  subtitle: string;
  details: string;
  coords?: string;
  phone?: string;
  telHref?: string;
  lat?: number;
  lng?: number;
  placeName?: string;
}

interface ActiveRouteTarget {
  lat: number;
  lng: number;
  label: string;
}

interface RouteSummaryState {
  distanceText: string;
  durationText: string;
  startAddress?: string;
  endAddress?: string;
  error?: string;
}

const BANGLADESH_LOCATIONS = BANGLADESH_PRESET_LOCATIONS;

type GoogleMapStyle = 'satellite' | 'roadmap' | 'terrain';

interface AdvancedMarkerWithRefProps extends AdvancedMarkerProps {
  onMarkerClick: (marker: google.maps.marker.AdvancedMarkerElement) => void;
}

const AdvancedMarkerWithRef: React.FC<AdvancedMarkerWithRefProps> = ({
  children,
  onMarkerClick,
  ...advancedMarkerProps
}) => {
  const [markerRef, marker] = useAdvancedMarkerRef();

  return (
    <AdvancedMarker
      ref={markerRef}
      onClick={() => {
        if (marker) {
          onMarkerClick(marker);
        }
      }}
      {...advancedMarkerProps}
    >
      {children}
    </AdvancedMarker>
  );
};

interface MapCameraControllerProps {
  targetLat: number;
  targetLng: number;
  targetZoom: number;
  targetSeq: number;
  zoomStepSeq: number;
  zoomDelta: number;
  onCameraUpdate: (lat: number, lng: number, zoom: number) => void;
}

const MapCameraController: React.FC<MapCameraControllerProps> = ({
  targetLat,
  targetLng,
  targetZoom,
  targetSeq,
  zoomStepSeq,
  zoomDelta,
  onCameraUpdate,
}) => {
  const map = useMap();
  const onCameraUpdateRef = useRef(onCameraUpdate);
  onCameraUpdateRef.current = onCameraUpdate;

  useEffect(() => {
    if (!map || targetSeq === 0) return;
    map.panTo({ lat: targetLat, lng: targetLng });
    map.setZoom(targetZoom);
  }, [map, targetLat, targetLng, targetZoom, targetSeq]);

  useEffect(() => {
    if (!map || zoomStepSeq === 0) return;
    const current = map.getZoom() ?? 7;
    map.setZoom(Math.max(3, Math.min(21, current + zoomDelta)));
  }, [map, zoomStepSeq, zoomDelta]);

  useEffect(() => {
    if (!map) return;
    const listener = map.addListener('idle', () => {
      const c = map.getCenter();
      const z = map.getZoom();
      if (c && typeof z === 'number') {
        onCameraUpdateRef.current(Number(c.lat().toFixed(5)), Number(c.lng().toFixed(5)), z);
      }
    });
    return () => listener.remove();
  }, [map]);

  return null;
};

interface MapDirectionsOverlayProps {
  origin: { lat: number; lng: number } | null;
  destination: ActiveRouteTarget | null;
  onResult: (res: RouteSummaryState | null) => void;
}

const MapDirectionsOverlay: React.FC<MapDirectionsOverlayProps> = ({ origin, destination, onResult }) => {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const rendererRef = useRef<google.maps.DirectionsRenderer | null>(null);
  const onResultRef = useRef(onResult);
  onResultRef.current = onResult;

  useEffect(() => {
    if (!map || !routesLib || !origin || !destination) {
      if (rendererRef.current) {
        rendererRef.current.setMap(null);
        rendererRef.current = null;
      }
      if (!destination) {
        onResultRef.current(null);
      }
      return;
    }

    let cancelled = false;
    const service = new routesLib.DirectionsService();
    if (!rendererRef.current) {
      rendererRef.current = new routesLib.DirectionsRenderer({
        map,
        suppressMarkers: false,
        polylineOptions: {
          strokeColor: '#12B8A6',
          strokeWeight: 5,
          strokeOpacity: 0.92,
        },
      });
    } else {
      rendererRef.current.setMap(map);
    }

    service.route(
      {
        origin,
        destination: { lat: destination.lat, lng: destination.lng },
        travelMode: google.maps.TravelMode.DRIVING,
      },
      (result, status) => {
        if (cancelled) return;
        if (status === google.maps.DirectionsStatus.OK && result && rendererRef.current) {
          rendererRef.current.setDirections(result);
          const leg = result.routes?.[0]?.legs?.[0];
          onResultRef.current({
            distanceText: leg?.distance?.text || '',
            durationText: leg?.duration?.text || '',
            startAddress: leg?.start_address,
            endAddress: leg?.end_address,
          });
        } else {
          onResultRef.current({
            distanceText: '',
            durationText: '',
            error: 'সরাসরি ম্যাপে রুট আঁকা যায়নি—নিচের "গুগল ম্যাপে পথ দেখুন" বাটনে ক্লিক করুন।',
          });
        }
      }
    );

    return () => {
      cancelled = true;
    };
  }, [map, routesLib, origin, destination]);

  useEffect(() => {
    return () => {
      if (rendererRef.current) {
        rendererRef.current.setMap(null);
        rendererRef.current = null;
      }
    };
  }, []);

  return null;
};

export const DisasterMap: React.FC<DisasterMapProps> = ({
  disasters,
  areas = [],
  incidents,
  shelters,
  resourceHubs = [],
  volunteerZones = [],
  heightClass = 'h-[480px]',
  autoLocate = true,
  focusTarget = null,
  onLocationDetected,
  externalLocation = null,
  onLocationContextChange,
}) => {
  const hasApiKey = Boolean(import.meta.env.VITE_GOOGLE_MAPS_API_KEY);
  const apiStatus = useApiLoadingStatus();
  const placesLib = useMapsLibrary('places');

  const onLocationRef = useRef(onLocationDetected);
  onLocationRef.current = onLocationDetected;
  const onLocationContextRef = useRef(onLocationContextChange);
  onLocationContextRef.current = onLocationContextChange;
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const accidentFinderRef = useRef<HTMLDivElement | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const lastAutoLocateRef = useRef(false);
  const lastExternalStampRef = useRef<number>(0);

  const [searchQuery, setSearchQuery] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [selectedBdPlace, setSelectedBdPlace] = useState(
    externalLocation?.presetId || (externalLocation && !externalLocation.isDeviceGps ? 'custom' : 'live')
  );
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [mapStyle, setMapStyle] = useState<GoogleMapStyle>('roadmap');
  const [viewInfo, setViewInfo] = useState({
    lat: externalLocation?.lat ?? 23.685,
    lng: externalLocation?.lng ?? 90.3563,
    zoom: externalLocation ? 16 : 7,
  });
  const [cameraTarget, setCameraTarget] = useState({
    lat: externalLocation?.lat ?? 23.685,
    lng: externalLocation?.lng ?? 90.3563,
    zoom: externalLocation ? 16 : 7,
    seq: externalLocation ? 1 : 0,
  });
  const [zoomControlState, setZoomControlState] = useState({ seq: 0, delta: 0 });

  const [liveLocation, setLiveLocation] = useState<LiveLocationState | null>(() =>
    externalLocation
      ? {
          lat: externalLocation.lat,
          lng: externalLocation.lng,
          accuracy: externalLocation.accuracy,
          placeName: externalLocation.placeName,
          address: externalLocation.address,
          typeLabel: externalLocation.typeLabel,
          isDeviceGps: externalLocation.isDeviceGps,
          presetId: externalLocation.presetId,
          nearbyPlaces: externalLocation.nearbyPlaces,
          nearbyRefuges: externalLocation.nearbyRefuges,
          nearbyHospitals: externalLocation.nearbyHospitals,
        }
      : null
  );
  const [selectedInfo, setSelectedInfo] = useState<SelectedInfoState | null>(null);
  const [followLive, setFollowLive] = useState(false);
  const [locating, setLocating] = useState(false);
  const [searching, setSearching] = useState(false);
  const [gpsErrorMsg, setGpsErrorMsg] = useState<string | null>(null);

  const [hospitalRangeBand, setHospitalRangeBand] = useState<HospitalRangeBand | 'auto'>('auto');
  const [rangeTypeFilter, setRangeTypeFilter] = useState<'government' | 'all' | 'private'>('government');
  const [showRangeRing, setShowRangeRing] = useState(false);
  const [activeRoute, setActiveRoute] = useState<ActiveRouteTarget | null>(null);
  const [routeSummary, setRouteSummary] = useState<RouteSummaryState | null>(null);

  const [layers, setLayers] = useState({
    disasters: true,
    incidents: true,
    shelters: true,
    govHospitals: true,
    privateHospitals: true,
    nearbyHospitals: true,
    refuges: true,
    policeStations: true,
    resources: true,
    volunteers: true,
  });

  const {
    suggestions,
    isLoading: suggestionsLoading,
    error: suggestionsError,
    retry: retrySuggestions,
    resetSession,
  } = useAutocompleteSuggestions(searchQuery, {
    includedRegionCodes: ['bd'],
    region: 'bd',
  });

  const filteredDisasters = useMemo(() => {
    return disasters.filter((d) => {
      const catOk = categoryFilter === 'All' || d.category === categoryFilter;
      const q = searchQuery.trim().toLowerCase();
      const qOk = !q || d.title.toLowerCase().includes(q) || d.category.toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [disasters, categoryFilter, searchQuery]);

  const filteredIncidents = useMemo(() => {
    return incidents.filter((i) => {
      const catOk = categoryFilter === 'All' || i.category === categoryFilter;
      const q = searchQuery.trim().toLowerCase();
      const qOk =
        !q ||
        i.title.toLowerCase().includes(q) ||
        i.location_name.toLowerCase().includes(q) ||
        i.category.toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [incidents, categoryFilter, searchQuery]);

  const filteredShelters = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return shelters.filter(
      (s) => !q || s.name.toLowerCase().includes(q) || s.location_name.toLowerCase().includes(q)
    );
  }, [shelters, searchQuery]);

  const anchorCoords = useMemo(
    () =>
      liveLocation
        ? { lat: liveLocation.lat, lng: liveLocation.lng }
        : { lat: viewInfo.lat, lng: viewInfo.lng },
    [liveLocation, viewInfo.lat, viewInfo.lng]
  );

  const shelterSuggestions = useMemo(() => {
    return shelters
      .map((s) => {
        const available = Math.max(0, s.total_capacity - s.current_occupancy);
        const distanceKm = haversineKm(anchorCoords.lat, anchorCoords.lng, s.lat, s.lng);
        return {
          ...s,
          available,
          distanceKm,
        };
      })
      .sort((a, b) => {
        if (a.available > 0 && b.available === 0) return -1;
        if (a.available === 0 && b.available > 0) return 1;
        return a.distanceKm - b.distanceKm;
      });
  }, [shelters, anchorCoords.lat, anchorCoords.lng]);

  const highlightedShelterIds = useMemo(() => {
    return new Set(
      shelterSuggestions
        .filter((s) => s.available > 0)
        .slice(0, 3)
        .map((s) => s.id)
    );
  }, [shelterSuggestions]);

  const damageSuggestions = useMemo(() => {
    const disasterItems = disasters.map((d) => ({
      key: `disaster-${d.id}`,
      title: d.title,
      areaLabel: labelBn(CATEGORY_BN, d.category),
      affectedCount: Number(d.affected_population || 0),
      severity: d.severity,
      lat: d.center_lat,
      lng: d.center_lng,
      zoom: 12,
      distanceKm: haversineKm(anchorCoords.lat, anchorCoords.lng, d.center_lat, d.center_lng),
    }));

    const areaItems = areas.map((a) => ({
      key: `area-${a.id}`,
      title: a.area_name,
      areaLabel: `কোড ${a.region_code}`,
      affectedCount: Number(a.estimated_affected || 0),
      severity: a.risk_level,
      lat: a.lat,
      lng: a.lng,
      zoom: 14,
      distanceKm: haversineKm(anchorCoords.lat, anchorCoords.lng, a.lat, a.lng),
    }));

    return [...areaItems, ...disasterItems].sort((a, b) => a.distanceKm - b.distanceKm);
  }, [disasters, areas, anchorCoords.lat, anchorCoords.lng]);

  const totalOpenBeds = useMemo(
    () => shelterSuggestions.reduce((acc, s) => acc + s.available, 0),
    [shelterSuggestions]
  );

  const hospitalSuggestions = useMemo<NearbyHospitalPlace[]>(() => {
    const curatedWithDist: NearbyHospitalPlace[] = BANGLADESH_HOSPITALS.map((h) => ({
      ...h,
      distanceKm: haversineKm(anchorCoords.lat, anchorCoords.lng, h.lat, h.lng),
      isLiveDiscovered: false,
    }));

    const liveExtras = (liveLocation?.nearbyHospitals || [])
      .filter((lh) => {
        return !curatedWithDist.some(
          (ch) =>
            haversineKm(ch.lat, ch.lng, lh.lat, lh.lng) < 0.35 ||
            ch.name.toLowerCase().includes(lh.name.toLowerCase()) ||
            lh.name.toLowerCase().includes(ch.name.toLowerCase())
        );
      })
      .map((lh) => ({
        ...lh,
        distanceKm: haversineKm(anchorCoords.lat, anchorCoords.lng, lh.lat, lh.lng),
      }));

    return [...curatedWithDist, ...liveExtras].sort((a, b) => a.distanceKm - b.distanceKm);
  }, [anchorCoords.lat, anchorCoords.lng, liveLocation?.nearbyHospitals]);

  const govHospitalCount = useMemo(
    () => hospitalSuggestions.filter((h) => h.type === 'government').length,
    [hospitalSuggestions]
  );
  const privateHospitalCount = useMemo(
    () => hospitalSuggestions.filter((h) => h.type === 'private').length,
    [hospitalSuggestions]
  );

  const hospitalRangeAnalysis = useMemo(() => {
    const within25All = hospitalSuggestions.filter((h) => h.distanceKm <= 25);
    const within25Gov = within25All.filter((h) => h.type === 'government');
    const within25Private = within25All.filter((h) => h.type === 'private');

    const bands = HOSPITAL_RANGE_BANDS.map((b) => {
      const all = within25All.filter((h) =>
        b.id === '0-1' ? h.distanceKm <= 1 : h.distanceKm > b.minKm && h.distanceKm <= b.maxKm
      );
      const government = all.filter((h) => h.type === 'government');
      const priv = all.filter((h) => h.type === 'private');
      return { ...b, all, government, private: priv };
    });

    const matchesFilter = (band: (typeof bands)[number]) => {
      if (rangeTypeFilter === 'government') return band.government.length > 0;
      if (rangeTypeFilter === 'private') return band.private.length > 0;
      return band.all.length > 0;
    };

    const firstMatchedBand = bands.find(matchesFilter);
    const recommendedBandId: HospitalRangeBand = firstMatchedBand ? firstMatchedBand.id : 'all';
    const effectiveBandId: HospitalRangeBand =
      hospitalRangeBand === 'auto' ? recommendedBandId : hospitalRangeBand;

    const filterByType = (list: NearbyHospitalPlace[]) => {
      if (rangeTypeFilter === 'government') return list.filter((h) => h.type === 'government');
      if (rangeTypeFilter === 'private') return list.filter((h) => h.type === 'private');
      return list;
    };

    const activeBandObj = bands.find((b) => b.id === effectiveBandId);
    const hospitalsInActiveBand = activeBandObj
      ? filterByType(activeBandObj.all)
      : filterByType(within25All);

    const nearestGov = hospitalSuggestions.find((h) => h.type === 'government') || null;
    const nearestAny = hospitalSuggestions[0] || null;

    // Progressive Bengali explanation matching 1km -> 4-5km -> 10-15km -> 20-25km flow
    const gov01 = bands[0].government;
    const gov15 = bands[1].government;
    const gov515 = bands[2].government;
    const gov1525 = bands[3].government;

    let progressiveStatusText = '';
    if (gov01.length > 0) {
      progressiveStatusText = `১ কি.মি.-এর মধ্যেই ${formatBnNumber(gov01.length)}টি সরকারি হাসপাতাল পাওয়া গেছে। সবচেয়ে কাছে: ${gov01[0].name} (${formatDistanceBn(gov01[0].distanceKm)} দূরে)।`;
    } else if (gov15.length > 0) {
      progressiveStatusText = `১ কি.মি.-এর মধ্যে কোনো সরকারি হাসপাতাল পাওয়া যায়নি — পরবর্তী ১–৫ কি.মি. (৪–৫ কি.মি.) রেঞ্জে ${formatBnNumber(gov15.length)}টি সরকারি হাসপাতাল পাওয়া গেছে। সবচেয়ে কাছে: ${gov15[0].name} (${formatDistanceBn(gov15[0].distanceKm)})।`;
    } else if (gov515.length > 0) {
      progressiveStatusText = `৫ কি.মি.-এর মধ্যে কোনো সরকারি হাসপাতাল নেই — ৫–১৫ কি.মি. (১০–১৫ কি.মি.) রেঞ্জে ${formatBnNumber(gov515.length)}টি সরকারি হাসপাতাল রয়েছে। সবচেয়ে কাছে: ${gov515[0].name} (${formatDistanceBn(gov515[0].distanceKm)})।`;
    } else if (gov1525.length > 0) {
      progressiveStatusText = `১৫ কি.মি.-এর মধ্যে কোনো সরকারি হাসপাতাল নেই — ১৫–২৫ কি.মি. (২০–২৫ কি.মি.) রেঞ্জে ${formatBnNumber(gov1525.length)}টি সরকারি হাসপাতাল রয়েছে। সবচেয়ে কাছে: ${gov1525[0].name} (${formatDistanceBn(gov1525[0].distanceKm)})।`;
    } else if (nearestGov) {
      progressiveStatusText = `২৫ কি.মি.-এর মধ্যে কোনো সরকারি হাসপাতাল পাওয়া যায়নি। নিকটতম পরিচিত সরকারি হাসপাতাল: ${nearestGov.name} (${formatDistanceBn(nearestGov.distanceKm)} দূরে)। জরুরি সাহায্যের জন্য ৯৯৯ বা ১৬২৬৩ নম্বরে কল করুন।`;
    }

    return {
      within25All,
      within25Gov,
      within25Private,
      bands,
      recommendedBandId,
      effectiveBandId,
      activeBandObj,
      hospitalsInActiveBand,
      nearestGov,
      nearestAny,
      progressiveStatusText,
    };
  }, [hospitalSuggestions, hospitalRangeBand, rangeTypeFilter]);

  const flyToLocation = useCallback((lat: number, lng: number, zoom: number) => {
    setSelectedInfo(null);
    setCameraTarget((prev) => ({ lat, lng, zoom, seq: prev.seq + 1 }));
  }, []);

  const startRouteTo = useCallback((lat: number, lng: number, label: string) => {
    setSelectedInfo(null);
    setActiveRoute({ lat, lng, label });
    setRouteSummary(null);
    setCameraTarget((prev) => ({ lat, lng, zoom: 14, seq: prev.seq + 1 }));
  }, []);

  const commitLiveLocation = useCallback((next: LiveLocationState) => {
    setLiveLocation(next);
    const stamp = Date.now();
    lastExternalStampRef.current = stamp;
    onLocationRef.current?.({
      lat: next.lat,
      lng: next.lng,
      label: `${next.placeName}${next.address ? ` — ${next.address}` : ''}`,
    });
    onLocationContextRef.current?.({
      lat: next.lat,
      lng: next.lng,
      accuracy: next.accuracy,
      placeName: next.placeName,
      address: next.address,
      shortArea: deriveShortArea(next.placeName, next.address),
      typeLabel: next.typeLabel,
      isDeviceGps: next.isDeviceGps,
      presetId: next.presetId,
      nearbyPlaces: next.nearbyPlaces,
      nearbyRefuges: next.nearbyRefuges,
      nearbyHospitals: next.nearbyHospitals,
      updatedAt: stamp,
    });
  }, []);

  useEffect(() => {
    if (!focusTarget || focusTarget.seq === 0) return;
    if (focusTarget.showRoute) {
      startRouteTo(focusTarget.lat, focusTarget.lng, focusTarget.label || 'নির্বাচিত গন্তব্য');
    } else {
      flyToLocation(focusTarget.lat, focusTarget.lng, focusTarget.zoom ?? 16);
    }
  }, [focusTarget, flyToLocation, startRouteTo]);

  useEffect(() => {
    if (!externalLocation) return;
    if (externalLocation.updatedAt === lastExternalStampRef.current) return;
    lastExternalStampRef.current = externalLocation.updatedAt;
    setLiveLocation({
      lat: externalLocation.lat,
      lng: externalLocation.lng,
      accuracy: externalLocation.accuracy,
      placeName: externalLocation.placeName,
      address: externalLocation.address,
      typeLabel: externalLocation.typeLabel,
      isDeviceGps: externalLocation.isDeviceGps,
      presetId: externalLocation.presetId,
      nearbyPlaces: externalLocation.nearbyPlaces,
      nearbyRefuges: externalLocation.nearbyRefuges,
      nearbyHospitals: externalLocation.nearbyHospitals,
    });
    if (externalLocation.isDeviceGps) {
      setSelectedBdPlace('live');
    } else if (externalLocation.presetId) {
      setSelectedBdPlace(externalLocation.presetId);
    } else {
      setSelectedBdPlace('custom');
    }
    flyToLocation(
      externalLocation.lat,
      externalLocation.lng,
      16
    );
  }, [externalLocation, flyToLocation]);

  useEffect(() => {
    setHospitalRangeBand('auto');
  }, [liveLocation?.lat, liveLocation?.lng]);

  const resolveGooglePlacesAtCoords = useCallback(
    async (
      lat: number,
      lng: number
    ): Promise<{
      placeName: string;
      address: string;
      typeLabel?: string;
      nearbyPlaces: NearbyPlaceChip[];
      nearbyRefuges: NearbyRefugePlace[];
      nearbyHospitals: NearbyHospitalPlace[];
    }> => {
      const nearbyPlaces: NearbyPlaceChip[] = [];
      const nearbyRefuges: NearbyRefugePlace[] = [];
      const nearbyHospitals: NearbyHospitalPlace[] = [];

      // 1. Primary: Google Maps Places API (New) to catch exact building, refuge venues, and hospitals across 1km / 5km / 15km / 25km
      if (placesLib) {
        try {
          const { Place, SearchNearbyRankPreference } = placesLib;
          const [immediateRes, refugeRes, hospitalNearRes, hospitalWideRes, govHospitalTextRes] = await Promise.allSettled([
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
              division: 'নিকটস্থ এলাকা',
              address: p.formattedAddress || `${pLat.toFixed(5)}, ${pLng.toFixed(5)}`,
              lat: pLat,
              lng: pLng,
              hotline: rawPhone || (hType === 'government' ? '১৬২৬৩ / ৯৯৯' : '৯৯৯ (জরুরি সহায়তা)'),
              emergencyMobile: rawPhone || (hType === 'government' ? 'জাতীয় স্বাস্থ্য হটলাইন: ১৬২৬৩' : 'সরাসরি যোগাযোগ / ৯৯৯'),
              telHref: cleanTel ? `tel:${cleanTel}` : hType === 'government' ? 'tel:16263' : 'tel:999',
              services: p.primaryTypeDisplayName || (hType === 'government' ? 'সরকারি চিকিৎসা কেন্দ্র' : 'বেসরকারি হাসপাতাল'),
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
              if (name && loc) {
                nearbyPlaces.push({
                  name,
                  address: address || `${loc.lat().toFixed(5)}, ${loc.lng().toFixed(5)}`,
                  lat: loc.lat(),
                  lng: loc.lng(),
                  typeLabel: p.primaryTypeDisplayName || undefined,
                });
              }
            }

            if (nearbyPlaces.length > 0) {
              return {
                placeName: nearbyPlaces[0].name,
                address: nearbyPlaces[0].address,
                typeLabel: nearbyPlaces[0].typeLabel,
                nearbyPlaces: nearbyPlaces.slice(0, 5),
                nearbyRefuges: nearbyRefuges.slice(0, 6),
                nearbyHospitals: nearbyHospitals.slice(0, 40),
              };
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

      // 2. Fallback label from OpenStreetMap Nominatim if Places returned 0 nearby POIs or offline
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
              city?: string;
              town?: string;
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
            a?.city ||
            a?.district ||
            'বাংলাদেশ লোকেশন';
          const fullAddress =
            data.display_name ||
            [a?.road, a?.neighbourhood || a?.suburb, a?.city || a?.town || a?.district, a?.country]
              .filter(Boolean)
              .join(', ') ||
            `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
          return {
            placeName: primaryName,
            address: fullAddress,
            nearbyPlaces,
            nearbyRefuges: nearbyRefuges.slice(0, 6),
            nearbyHospitals: nearbyHospitals.slice(0, 40),
          };
        }
      } catch {
        // Ignore offline reverse geocoding failure
      }

      return {
        placeName: `নির্বাচিত স্থান (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
        address: `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
        nearbyPlaces,
        nearbyRefuges: nearbyRefuges.slice(0, 6),
        nearbyHospitals: nearbyHospitals.slice(0, 40),
      };
    },
    [placesLib]
  );

  const detectDeviceLocation = useCallback(
    (zoomLevel = 18) => {
      if (!('geolocation' in navigator)) {
        setGpsErrorMsg('এই ব্রাউজারে ডিভাইসের GPS সুবিধা সমর্থিত নয়। নিচে আপনার হল বা ভবনের নাম লিখে খুঁজুন।');
        return;
      }

      setLocating(true);
      setGpsErrorMsg(null);
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const { latitude, longitude, accuracy } = pos.coords;
          flyToLocation(latitude, longitude, zoomLevel);
          const resolved = await resolveGooglePlacesAtCoords(latitude, longitude);
          setSelectedBdPlace('live');
          setLocating(false);
          commitLiveLocation({
            lat: latitude,
            lng: longitude,
            accuracy,
            placeName: resolved.placeName,
            address: resolved.address,
            typeLabel: resolved.typeLabel,
            isDeviceGps: true,
            presetId: 'live',
            nearbyPlaces: resolved.nearbyPlaces,
            nearbyRefuges: resolved.nearbyRefuges,
            nearbyHospitals: resolved.nearbyHospitals,
          });
        },
        (err) => {
          setLocating(false);
          const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
          const isBdTz = tz.toLowerCase().includes('dhaka');
          if (isBdTz) {
            setSelectedBdPlace('dhaka');
            flyToLocation(23.8103, 90.4125, 13);
            void resolveGooglePlacesAtCoords(23.8103, 90.4125).then((resolved) => {
              commitLiveLocation({
                lat: 23.8103,
                lng: 90.4125,
                accuracy: 1000,
                placeName: 'ঢাকা, বাংলাদেশ',
                address: 'ঢাকা মহানগর এলাকা, বাংলাদেশ',
                isDeviceGps: false,
                presetId: 'dhaka',
                nearbyPlaces: resolved.nearbyPlaces,
                nearbyRefuges: resolved.nearbyRefuges,
                nearbyHospitals: resolved.nearbyHospitals,
              });
            });
          } else {
            setSelectedBdPlace('overview');
            flyToLocation(23.685, 90.3563, 7);
          }
          if (err.code === err.PERMISSION_DENIED) {
            setGpsErrorMsg(
              'আপনার ব্রাউজারে লোকেশন অনুমতি বন্ধ রয়েছে। লোকেশন অনুমতি চালু করুন অথবা নিচে আপনার ভবন/হলের নাম (যেমন: সাভার, ঢাকা) লিখে খুঁজুন।'
            );
          } else {
            setGpsErrorMsg(
              'এই মুহূর্তে GPS সিগন্যাল পাওয়া যায়নি। আবার "আমার লাইভ লোকেশন" বাটনে ক্লিক করুন অথবা নিচে ভবনের নাম লিখুন।'
            );
          }
        },
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 10000 }
      );
    },
    [flyToLocation, resolveGooglePlacesAtCoords, commitLiveLocation]
  );

  // Trigger automatic device live location once Google Maps Places is ready (unless external location was already chosen manually)
  useEffect(() => {
    if (!autoLocate || lastAutoLocateRef.current) return;
    if (externalLocation && (!externalLocation.isDeviceGps || externalLocation.nearbyHospitals.length > 0)) {
      lastAutoLocateRef.current = true;
      return;
    }
    if (hasApiKey && !placesLib) return;
    lastAutoLocateRef.current = true;
    detectDeviceLocation(18);
  }, [autoLocate, hasApiKey, placesLib, detectDeviceLocation, externalLocation]);

  // Continuous live GPS watch when Follow Live is active
  useEffect(() => {
    if (!followLive) {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      return;
    }

    if (!('geolocation' in navigator)) return;

    watchIdRef.current = navigator.geolocation.watchPosition(
      async (pos) => {
        const { latitude, longitude, accuracy } = pos.coords;
        flyToLocation(latitude, longitude, 18);
        const resolved = await resolveGooglePlacesAtCoords(latitude, longitude);
        commitLiveLocation({
          lat: latitude,
          lng: longitude,
          accuracy,
          placeName: resolved.placeName,
          address: resolved.address,
          typeLabel: resolved.typeLabel,
          isDeviceGps: true,
          presetId: 'live',
          nearbyPlaces: resolved.nearbyPlaces,
          nearbyRefuges: resolved.nearbyRefuges,
          nearbyHospitals: resolved.nearbyHospitals,
        });
      },
      () => {
        setFollowLive(false);
        setGpsErrorMsg('লোকেশন অনুমতি না থাকায় লাইভ ট্র্যাকিং বন্ধ হয়েছে।');
      },
      { enableHighAccuracy: true, maximumAge: 5000 }
    );

    return () => {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [followLive, flyToLocation, resolveGooglePlacesAtCoords, commitLiveLocation]);

  const handleSelectSuggestion = async (suggestion: google.maps.places.AutocompleteSuggestion) => {
    if (!placesLib || !suggestion.placePrediction) return;
    setDropdownOpen(false);
    setSearching(true);
    setGpsErrorMsg(null);
    const place = suggestion.placePrediction.toPlace();

    try {
      await place.fetchFields({
        fields: ['displayName', 'formattedAddress', 'location', 'viewport', 'primaryTypeDisplayName'],
      });
      const loc = place.location;
      if (loc) {
        const lat = loc.lat();
        const lng = loc.lng();
        const name = place.displayName || suggestion.placePrediction.text.text;
        const address = place.formattedAddress || suggestion.placePrediction.text.text;
        setSearchQuery(name);
        flyToLocation(lat, lng, 16);
        const nearby = await resolveGooglePlacesAtCoords(lat, lng);
        commitLiveLocation({
          lat,
          lng,
          accuracy: 30,
          placeName: name,
          address,
          typeLabel: place.primaryTypeDisplayName || undefined,
          isDeviceGps: false,
          nearbyPlaces: nearby.nearbyPlaces,
          nearbyRefuges: nearby.nearbyRefuges,
          nearbyHospitals: nearby.nearbyHospitals,
        });
      }
      resetSession();
    } catch (err) {
      if (isQuotaError(err)) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
      setGpsErrorMsg('স্থানের বিস্তারিত তথ্য পাওয়া যায়নি। ইন্টারনেট সংযোগ পরীক্ষা করুন।');
    } finally {
      setSearching(false);
    }
  };

  const handleSelectBangladeshPlace = async (placeId: string) => {
    setSelectedBdPlace(placeId);
    if (placeId === 'live') {
      detectDeviceLocation(18);
      return;
    }
    const match = BANGLADESH_LOCATIONS.find((p) => p.id === placeId);
    if (match) {
      setGpsErrorMsg(null);
      flyToLocation(match.lat, match.lng, match.id === 'overview' ? match.zoom : Math.max(match.zoom, 16));
      if (placeId !== 'overview') {
        const resolved = await resolveGooglePlacesAtCoords(match.lat, match.lng);
        commitLiveLocation({
          lat: match.lat,
          lng: match.lng,
          accuracy: 500,
          placeName: match.name,
          address: `${match.name}, বাংলাদেশ`,
          isDeviceGps: false,
          presetId: match.id,
          nearbyPlaces: resolved.nearbyPlaces,
          nearbyRefuges: resolved.nearbyRefuges,
          nearbyHospitals: resolved.nearbyHospitals,
        });
      }
    }
  };

  const handleLocateSearch = async () => {
    const raw = searchQuery.trim();
    if (!raw) {
      detectDeviceLocation(18);
      return;
    }

    setDropdownOpen(false);
    setGpsErrorMsg(null);
    const q = raw.toLowerCase();

    const bdMatch = BANGLADESH_LOCATIONS.find(
      (loc) =>
        loc.id !== 'live' &&
        (loc.name.toLowerCase() === q ||
          loc.aliases?.some((al) => al === q || q.includes(al)))
    );
    if (bdMatch) {
      await handleSelectBangladeshPlace(bdMatch.id);
      return;
    }

    setSearching(true);
    try {
      // Primary: Google Maps Places API (New) Text Search scoped to Bangladesh
      if (placesLib) {
        const { Place } = placesLib;
        const res = await Place.searchByText({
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
          const name = firstPlace.displayName || raw;
          const address = firstPlace.formattedAddress || 'বাংলাদেশ';
          const chips: NearbyPlaceChip[] = (res.places || [])
            .filter((p) => p.displayName && p.location)
            .map((p) => ({
              name: p.displayName || '',
              address: p.formattedAddress || '',
              lat: p.location!.lat(),
              lng: p.location!.lng(),
              typeLabel: p.primaryTypeDisplayName || undefined,
            }));

          flyToLocation(lat, lng, 16);
          const nearby = await resolveGooglePlacesAtCoords(lat, lng);
          commitLiveLocation({
            lat,
            lng,
            accuracy: 35,
            placeName: name,
            address,
            typeLabel: firstPlace.primaryTypeDisplayName || undefined,
            isDeviceGps: false,
            nearbyPlaces: chips.slice(0, 5),
            nearbyRefuges: nearby.nearbyRefuges,
            nearbyHospitals: nearby.nearbyHospitals,
          });
          resetSession();
          setSearching(false);
          return;
        }
      }

      // Check operational records if Places returned nothing
      const incMatch = filteredIncidents[0];
      if (incMatch) {
        flyToLocation(incMatch.lat, incMatch.lng, 16);
        const nearby = await resolveGooglePlacesAtCoords(incMatch.lat, incMatch.lng);
        commitLiveLocation({
          lat: incMatch.lat,
          lng: incMatch.lng,
          accuracy: 50,
          placeName: incMatch.title,
          address: incMatch.location_name,
          isDeviceGps: false,
          nearbyPlaces: [],
          nearbyRefuges: nearby.nearbyRefuges,
          nearbyHospitals: nearby.nearbyHospitals,
        });
        setSearching(false);
        return;
      }

      // Secondary Nominatim search scoped to Bangladesh
      const resp = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&countrycodes=bd&accept-language=bn&limit=1&q=${encodeURIComponent(raw)}`
      );
      const results = (await resp.json()) as Array<{ lat: string; lon: string; display_name: string }>;
      if (results.length > 0) {
        const lat = Number(results[0].lat);
        const lng = Number(results[0].lon);
        const parts = results[0].display_name.split(',');
        const name = parts[0]?.trim() || raw;
        flyToLocation(lat, lng, 16);
        const nearby = await resolveGooglePlacesAtCoords(lat, lng);
        commitLiveLocation({
          lat,
          lng,
          accuracy: 80,
          placeName: name,
          address: results[0].display_name,
          isDeviceGps: false,
          nearbyPlaces: [],
          nearbyRefuges: nearby.nearbyRefuges,
          nearbyHospitals: nearby.nearbyHospitals,
        });
      } else {
        setGpsErrorMsg(`"${raw}" এর সাথে মিল রেখে বাংলাদেশের কোনো স্থান পাওয়া যায়নি। হল, ক্যাম্পাস, সড়ক বা জেলার নাম লিখে চেষ্টা করুন।`);
      }
    } catch (err) {
      if (isQuotaError(err)) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
      setGpsErrorMsg('এই মুহূর্তে লোকেশন খোঁজা সম্ভব হচ্ছে না। আবার চেষ্টা করুন।');
    } finally {
      setSearching(false);
    }
  };

  const handleSelectNearbyChip = async (chip: NearbyPlaceChip) => {
    setGpsErrorMsg(null);
    flyToLocation(chip.lat, chip.lng, 17);
    const nearby = await resolveGooglePlacesAtCoords(chip.lat, chip.lng);
    commitLiveLocation({
      lat: chip.lat,
      lng: chip.lng,
      accuracy: 20,
      placeName: chip.name,
      address: chip.address,
      typeLabel: chip.typeLabel,
      isDeviceGps: liveLocation?.isDeviceGps ?? false,
      nearbyPlaces: liveLocation?.nearbyPlaces || [],
      nearbyRefuges: nearby.nearbyRefuges.length > 0 ? nearby.nearbyRefuges : liveLocation?.nearbyRefuges || [],
      nearbyHospitals: nearby.nearbyHospitals.length > 0 ? nearby.nearbyHospitals : liveLocation?.nearbyHospitals || [],
    });
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] overflow-hidden">
      {/* Highlighted Active / Live Location Banner */}
      <div className="border-b border-[#12B8A6]/35 bg-gradient-to-r from-[#12B8A6]/14 via-[#38BDF8]/10 to-transparent px-4 py-3.5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#12B8A6] text-[#0B1120] shadow-sm">
              <MapPin className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-md bg-[#12B8A6]/20 px-2 py-0.5 text-[11px] font-bold tracking-wide text-[#0f8c7e] dark:text-[#12B8A6]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#12B8A6] animate-pulse" />
                  {liveLocation?.isDeviceGps ? 'আপনার লাইভ ডিভাইস লোকেশন' : 'হাইলাইটকৃত লোকেশন · গুগল ম্যাপস'}
                </span>
                {liveLocation?.typeLabel && (
                  <span className="rounded-md border border-slate-300 dark:border-slate-700 px-2 py-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                    {liveLocation.typeLabel}
                  </span>
                )}
              </div>

              {liveLocation ? (
                <>
                  <p className="mt-1 text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-snug">
                    আপনার বর্তমান লোকেশন: <span className="text-[#0e9485] dark:text-[#12B8A6]">{liveLocation.placeName}</span>
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300 break-words">
                    {liveLocation.address}{' '}
                    <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      ({liveLocation.lat.toFixed(5)}, {liveLocation.lng.toFixed(5)} · ±{Math.round(liveLocation.accuracy)} মি.)
                    </span>
                  </p>
                </>
              ) : (
                <p className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-100">
                  {locating
                    ? 'গুগল ম্যাপে আপনার ডিভাইসের লাইভ GPS ও কাছাকাছি ভবন শনাক্ত করা হচ্ছে...'
                    : 'বাংলাদেশে আপনার বর্তমান অবস্থান দেখতে "আমার লাইভ লোকেশন" চাপুন অথবা নিচে ভবন বা হলের নাম (যেমন: আব্বাস উদ্দিন আহমেদ হল) খুঁজুন।'}
                </p>
              )}

              {gpsErrorMsg && (
                <p className="mt-1.5 text-xs font-medium text-amber-700 dark:text-amber-300">
                  {gpsErrorMsg}
                </p>
              )}

              {liveLocation && liveLocation.nearbyPlaces.length > 0 && (
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    <Building2 className="h-3 w-3 text-[#38BDF8]" />
                    কাছাকাছি ভবন ও স্থান (সিলেক্ট করতে ক্লিক করুন):
                  </span>
                  {liveLocation.nearbyPlaces.map((chip) => (
                    <button
                      key={`${chip.name}-${chip.lat}-${chip.lng}`}
                      type="button"
                      onClick={() => handleSelectNearbyChip(chip)}
                      className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                        liveLocation.placeName === chip.name
                          ? 'bg-[#12B8A6] text-[#0B1120] font-semibold'
                          : 'border border-slate-300 dark:border-slate-700 bg-white/70 dark:bg-[#0B1120]/70 text-slate-700 dark:text-slate-200 hover:border-[#12B8A6]'
                      }`}
                    >
                      {chip.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setRangeTypeFilter('government');
                setHospitalRangeBand('auto');
                setShowRangeRing(true);
                setLayers((prev) => ({ ...prev, govHospitals: true, privateHospitals: true }));
                if (!liveLocation) {
                  detectDeviceLocation(14);
                }
                accidentFinderRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#EF4444] px-3 py-1.5 text-xs font-bold text-white hover:bg-red-600 shadow-sm cursor-pointer"
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              দুর্ঘটনা / কাছের সরকারি হাসপাতাল
            </button>
            <button
              type="button"
              onClick={() => detectDeviceLocation(18)}
              disabled={locating}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#12B8A6] px-3 py-1.5 text-xs font-semibold text-[#0B1120] hover:bg-[#0ea594] disabled:opacity-60 cursor-pointer"
            >
              <LocateFixed className="h-3.5 w-3.5" />
              {locating ? 'অবস্থান নির্ণয় হচ্ছে...' : 'আমার লাইভ লোকেশন'}
            </button>
            <button
              type="button"
              onClick={() => searchInputRef.current?.focus()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1120] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-[#12B8A6] cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#38BDF8]" />
              ভবন নির্বাচন করুন
            </button>
          </div>
        </div>
      </div>

      {/* Primary Map Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedBdPlace}
            onChange={(e) => {
              void handleSelectBangladeshPlace(e.target.value);
            }}
            aria-label="ডিভাইস বা বাংলাদেশের নির্দিষ্ট স্থানে জুম করুন"
            className="rounded-lg border border-[#12B8A6]/50 bg-[#12B8A6]/10 px-2.5 py-1.5 text-xs font-semibold text-[#12B8A6] focus:border-[#12B8A6] focus:outline-none cursor-pointer"
          >
            {selectedBdPlace === 'custom' && (
              <option
                value="custom"
                className="bg-white text-slate-900 dark:bg-[#0B1120] dark:text-slate-100"
              >
                {externalLocation?.shortArea || liveLocation?.placeName || 'নির্বাচিত এলাকা'}
              </option>
            )}
            {BANGLADESH_LOCATIONS.map((loc) => (
              <option
                key={loc.id}
                value={loc.id}
                className="bg-white text-slate-900 dark:bg-[#0B1120] dark:text-slate-100"
              >
                {loc.name}
              </option>
            ))}
          </select>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onFocus={() => setDropdownOpen(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setDropdownOpen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  void handleLocateSearch();
                } else if (e.key === 'Escape') {
                  setDropdownOpen(false);
                }
              }}
              placeholder="হল, ভবন বা এলাকা খুঁজুন (যেমন: আব্বাস উদ্দিন আহমেদ হল)..."
              className="w-60 sm:w-72 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] py-1.5 pl-8 pr-3 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-[#12B8A6] focus:outline-none"
            />

            {/* Google Places (New) Autocomplete Dropdown */}
            {dropdownOpen && (suggestions.length > 0 || suggestionsLoading || suggestionsError) && (
              <div className="absolute left-0 right-0 top-full z-40 mt-1 max-h-64 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] shadow-xl">
                {suggestionsLoading && (
                  <div className="px-3 py-2 text-xs text-slate-500 dark:text-slate-400">
                    বাংলাদেশের গুগল ম্যাপস স্থান খোঁজা হচ্ছে...
                  </div>
                )}
                {suggestionsError && (
                  <div className="flex items-center justify-between px-3 py-2 text-xs text-amber-600 dark:text-amber-300">
                    <span>স্থানের সাজেশন পাওয়া যাচ্ছে না।</span>
                    <button
                      type="button"
                      onClick={retrySuggestions}
                      className="underline font-semibold cursor-pointer"
                    >
                      পুনরায় চেষ্টা করুন
                    </button>
                  </div>
                )}
                {suggestions.map((suggestion) => {
                  const pred = suggestion.placePrediction;
                  if (!pred) return null;
                  return (
                    <button
                      key={pred.placeId || pred.text.text}
                      type="button"
                      onClick={() => {
                        void handleSelectSuggestion(suggestion);
                      }}
                      className="w-full text-left px-3 py-2 text-xs hover:bg-[#12B8A6]/10 border-b last:border-b-0 border-slate-100 dark:border-slate-800/80 flex items-start gap-2 cursor-pointer"
                    >
                      <MapPin className="h-3.5 w-3.5 text-[#12B8A6] shrink-0 mt-0.5" />
                      <span className="text-slate-800 dark:text-slate-100">{pred.text.text}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              void handleLocateSearch();
            }}
            disabled={searching}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#172338] cursor-pointer"
          >
            <MapPin className="h-3.5 w-3.5 text-[#12B8A6]" />
            {searching ? 'খোঁজা হচ্ছে...' : 'খুঁজুন'}
          </button>

          <button
            type="button"
            onClick={() => setFollowLive((f) => !f)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              followLive
                ? 'bg-[#12B8A6] text-[#0B1120] font-semibold'
                : 'border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#172338]'
            }`}
          >
            <Navigation className="h-3.5 w-3.5" />
            {followLive ? 'লাইভ অনুসরণ চলছে' : 'লাইভ অনুসরণ'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="দুর্যোগের ধরন অনুযায়ী ফিল্টার"
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:border-[#12B8A6] focus:outline-none"
          >
            <option value="All">সব ধরনের দুর্যোগ</option>
            <option value="Flood">বন্যা</option>
            <option value="Cyclone">ঘূর্ণিঝড়</option>
            <option value="Earthquake">ভূমিকম্প</option>
            <option value="Landslide">ভূমিধস</option>
            <option value="Fire">অগ্নিকাণ্ড</option>
            <option value="Storm">কালবৈশাখী / ঝড়</option>
          </select>

          <div className="inline-flex items-center rounded-lg border border-slate-300 dark:border-slate-700 overflow-hidden">
            <button
              type="button"
              onClick={() => setZoomControlState((z) => ({ seq: z.seq + 1, delta: 1 }))}
              aria-label="জুম ইন"
              className="px-2 py-1.5 hover:bg-slate-100 dark:hover:bg-[#172338] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoomControlState((z) => ({ seq: z.seq + 1, delta: -1 }))}
              aria-label="জুম আউট"
              className="border-l border-slate-300 dark:border-slate-700 px-2 py-1.5 hover:bg-slate-100 dark:hover:bg-[#172338] cursor-pointer"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                void handleSelectBangladeshPlace('overview');
              }}
              aria-label="সারা বাংলাদেশ ভিউতে ফিরে যান"
              className="border-l border-slate-300 dark:border-slate-700 px-2 py-1.5 hover:bg-slate-100 dark:hover:bg-[#172338] cursor-pointer"
              title="সারা বাংলাদেশ ভিউতে ফিরে যান"
            >
              <Crosshair className="h-3.5 w-3.5 text-[#12B8A6]" />
            </button>
          </div>
        </div>
      </div>

      {/* Layer Toggles & Coordinate Readout */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1120]/50 px-4 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
            <Layers className="h-3.5 w-3.5" />
            স্তরসমূহ:
          </span>
          {(
            [
              ['shelters', 'আশ্রয়কেন্দ্র', '#22C55E'],
              ['govHospitals', 'সরকারি হাসপাতাল', '#0284C7'],
              ['privateHospitals', 'বেসরকারি হাসপাতাল', '#9333EA'],
              ['nearbyHospitals', 'কাছের হাসপাতাল', '#0369A1'],
              ['policeStations', 'থানা', '#DC2626'],
              ['refuges', 'সম্ভাব্য আশ্রয়স্থল', '#10B981'],
              ['disasters', 'দুর্যোগ', '#EF4444'],
              ['incidents', 'ঘটনা', '#F59E0B'],
              ['resources', 'ত্রাণ ডিপো', '#38BDF8'],
              ['volunteers', 'স্বেচ্ছাসেবক অঞ্চল', '#12B8A6'],
            ] as const
          ).map(([key, label, dotColor]) => (
            <button
              key={key}
              type="button"
              onClick={() => setLayers((prev) => ({ ...prev, [key]: !prev[key] }))}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                layers[key]
                  ? key === 'govHospitals'
                    ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/45 font-semibold'
                    : key === 'privateHospitals'
                      ? 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/45 font-semibold'
                      : 'bg-[#12B8A6]/15 text-[#12B8A6] border border-[#12B8A6]/40 font-semibold'
                  : 'border border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: dotColor }} />
              {label}
            </button>
          ))}
        </div>

        <span className="font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-300">
          কেন্দ্র: {viewInfo.lat}, {viewInfo.lng} · জুম {viewInfo.zoom}x
        </span>
      </div>

      {/* Keep a usable map visible even when the optional Google Maps key is absent. */}
      <div className={`relative w-full ${heightClass} min-h-[340px] bg-[#0B1120]`}>
        {!hasApiKey ? (
          <LeafletMapFallback
            center={viewInfo}
            zoom={viewInfo.zoom}
            cameraTarget={cameraTarget}
            zoomControlState={zoomControlState}
            mapStyle={mapStyle}
            disasters={filteredDisasters}
            areas={areas}
            incidents={filteredIncidents}
            shelters={filteredShelters}
            hospitals={hospitalRangeAnalysis.hospitalsInActiveBand}
            refuges={liveLocation?.nearbyRefuges || []}
            resourceHubs={resourceHubs}
            volunteerZones={volunteerZones}
            liveLocation={liveLocation}
            layers={layers}
            onCameraUpdate={(lat, lng, zoom) => setViewInfo({ lat, lng, zoom })}
            onMapClick={(lat, lng) => {
              const placeName = 'নির্বাচিত স্থান';
              flyToLocation(lat, lng, 16);
              commitLiveLocation({
                lat,
                lng,
                accuracy: 30,
                placeName,
                address: `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
                isDeviceGps: false,
                nearbyPlaces: [],
                nearbyRefuges: [],
                nearbyHospitals: [],
              });
            }}
          />
        ) : apiStatus === APILoadingStatus.FAILED ? (
          <div className="flex h-full items-center justify-center p-6 text-center text-sm text-amber-300">
            এই মুহূর্তে গুগল ম্যাপ লোড করা সম্ভব হচ্ছে না। ইন্টারনেট সংযোগ বা API কী যাচাই করুন।
          </div>
        ) : (
          <GoogleMap
            mapId="DEMO_MAP_ID"
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            defaultCenter={{ lat: 23.685, lng: 90.3563 }}
            defaultZoom={7}
            mapTypeId={mapStyle}
            gestureHandling="greedy"
            disableDefaultUI={false}
            streetViewControl={true}
            mapTypeControl={false}
            fullscreenControl={true}
            zoomControl={false}
            onClick={async (ev) => {
              const latLng = ev.detail.latLng;
              if (!latLng) return;
              const lat = latLng.lat;
              const lng = latLng.lng;
              setDropdownOpen(false);
              const resolved = await resolveGooglePlacesAtCoords(lat, lng);
              commitLiveLocation({
                lat,
                lng,
                accuracy: 20,
                placeName: resolved.placeName,
                address: resolved.address,
                typeLabel: resolved.typeLabel,
                isDeviceGps: false,
                nearbyPlaces: resolved.nearbyPlaces,
                nearbyRefuges: resolved.nearbyRefuges,
                nearbyHospitals: resolved.nearbyHospitals,
              });
            }}
            style={{ width: '100%', height: '100%' }}
          >
            <MapCameraController
              targetLat={cameraTarget.lat}
              targetLng={cameraTarget.lng}
              targetZoom={cameraTarget.zoom}
              targetSeq={cameraTarget.seq}
              zoomStepSeq={zoomControlState.seq}
              zoomDelta={zoomControlState.delta}
              onCameraUpdate={(lat, lng, zoom) => setViewInfo({ lat, lng, zoom })}
            />
            <MapDirectionsOverlay
              origin={activeRoute ? anchorCoords : null}
              destination={activeRoute}
              onResult={setRouteSummary}
            />

            {/* Live Device / Highlighted Location Pin & Accuracy Circle + Hospital Range Rings */}
            {showRangeRing && (
              <>
                {(hospitalRangeAnalysis.effectiveBandId === 'all'
                  ? HOSPITAL_RANGE_BANDS
                  : HOSPITAL_RANGE_BANDS.filter((b) => b.id === hospitalRangeAnalysis.effectiveBandId)
                ).map((ring) => (
                  <Circle
                    key={`range-ring-${ring.id}`}
                    center={{ lat: anchorCoords.lat, lng: anchorCoords.lng }}
                    radius={ring.maxKm * 1000}
                    strokeColor={ring.ringColor}
                    strokeOpacity={0.85}
                    strokeWeight={2}
                    fillColor={ring.ringColor}
                    fillOpacity={0.07}
                  />
                ))}
              </>
            )}

            {liveLocation && (
              <>
                <Circle
                  center={{ lat: liveLocation.lat, lng: liveLocation.lng }}
                  radius={Math.max(30, Math.min(liveLocation.accuracy, 2000))}
                  strokeColor="#38BDF8"
                  strokeOpacity={0.8}
                  strokeWeight={2}
                  fillColor="#38BDF8"
                  fillOpacity={0.16}
                />
                <AdvancedMarkerWithRef
                  position={{ lat: liveLocation.lat, lng: liveLocation.lng }}
                  zIndex={1000}
                  title={liveLocation.placeName}
                  onMarkerClick={(marker) =>
                    setSelectedInfo({
                      anchor: marker,
                      title: `📍 ${liveLocation.placeName}`,
                      subtitle: liveLocation.isDeviceGps
                        ? `আপনার লাইভ ডিভাইস GPS (±${Math.round(liveLocation.accuracy)} মি.)`
                        : 'গুগল ম্যাপে নির্বাচিত স্থান',
                      details: liveLocation.address,
                      coords: `${liveLocation.lat.toFixed(5)}, ${liveLocation.lng.toFixed(5)}`,
                    })
                  }
                >
                  <div className="flex flex-col items-center">
                    <div className="rounded-lg bg-[#0B1120]/95 border border-[#12B8A6] px-2 py-0.5 text-[11px] font-bold text-[#12B8A6] shadow-md whitespace-nowrap mb-1">
                      {liveLocation.placeName}
                    </div>
                    <div className="h-5 w-5 rounded-full bg-[#12B8A6] border-2 border-white shadow-[0_0_0_6px_rgba(18,184,166,0.38)]" />
                  </div>
                </AdvancedMarkerWithRef>
              </>
            )}

            {/* Disasters Layer */}
            {layers.disasters &&
              filteredDisasters.map((d) => {
                const color =
                  d.severity === 'Critical'
                    ? '#EF4444'
                    : d.severity === 'High'
                      ? '#F59E0B'
                      : '#38BDF8';
                return (
                  <React.Fragment key={`disaster-${d.id}`}>
                    <Circle
                      center={{ lat: d.center_lat, lng: d.center_lng }}
                      radius={18000}
                      strokeColor={color}
                      strokeOpacity={0.85}
                      strokeWeight={2}
                      fillColor={color}
                      fillOpacity={0.16}
                    />
                    <AdvancedMarkerWithRef
                      position={{ lat: d.center_lat, lng: d.center_lng }}
                      zIndex={800}
                      title={d.title}
                      onMarkerClick={(marker) =>
                        setSelectedInfo({
                          anchor: marker,
                          title: d.title,
                          subtitle: `${labelBn(CATEGORY_BN, d.category)} · ${labelBn(SEVERITY_BN, d.severity)} · ${labelBn(STATUS_BN, d.status)}`,
                          details: `এখানে ${formatBnNumber(Number(d.affected_population))} জন ক্ষতিগ্রস্ত হয়েছেন`,
                        })
                      }
                    >
                      <div className="flex flex-col items-center">
                        <div className="rounded-md bg-[#0B1120]/92 border border-red-400/70 px-1.5 py-0.5 text-[10px] font-bold text-red-300 shadow whitespace-nowrap mb-0.5">
                          ক্ষতি: {formatBnNumber(Number(d.affected_population))} জন
                        </div>
                        <Pin background={color} borderColor="#0B1120" glyphColor="#FFFFFF" />
                      </div>
                    </AdvancedMarkerWithRef>
                  </React.Fragment>
                );
              })}

            {/* Disaster Area Risk Points */}
            {layers.disasters &&
              areas.map((a) => (
                <Circle
                  key={`area-${a.id}`}
                  center={{ lat: a.lat, lng: a.lng }}
                  radius={Math.max(1200, (a.radius_km || 3) * 1000)}
                  strokeColor="#F59E0B"
                  strokeOpacity={0.6}
                  strokeWeight={1.5}
                  fillColor="#F59E0B"
                  fillOpacity={0.12}
                />
              ))}

            {/* Incidents Layer */}
            {layers.incidents &&
              filteredIncidents.map((inc) => {
                const color = inc.priority === 'Critical' ? '#EF4444' : '#F59E0B';
                return (
                  <AdvancedMarkerWithRef
                    key={`incident-${inc.id}`}
                    position={{ lat: inc.lat, lng: inc.lng }}
                    zIndex={700}
                    title={inc.title}
                    onMarkerClick={(marker) =>
                      setSelectedInfo({
                        anchor: marker,
                        title: inc.title,
                        subtitle: `${labelBn(CATEGORY_BN, inc.category)} · ${labelBn(STATUS_BN, inc.status)} · ${labelBn(SEVERITY_BN, inc.priority)}`,
                        details: inc.location_name,
                        coords: `${inc.lat.toFixed(5)}, ${inc.lng.toFixed(5)}`,
                      })
                    }
                  >
                    <div
                      style={{ backgroundColor: color }}
                      className="h-4 w-4 rotate-45 rounded-xs border-2 border-[#0B1120] shadow-md"
                    />
                  </AdvancedMarkerWithRef>
                );
              })}

            {/* Registered Shelters Layer (with Highlighted Safe Zones & Empty Seat Pills) */}
            {layers.shelters &&
              filteredShelters.map((s) => {
                const available = Math.max(0, s.total_capacity - s.current_occupancy);
                const isRecommended = highlightedShelterIds.has(s.id);
                const distKm = haversineKm(anchorCoords.lat, anchorCoords.lng, s.lat, s.lng);
                const color =
                  s.status === 'Full' ? '#EF4444' : s.status === 'Near Capacity' ? '#F59E0B' : '#22C55E';
                return (
                  <React.Fragment key={`shelter-${s.id}`}>
                    {isRecommended && (
                      <Circle
                        center={{ lat: s.lat, lng: s.lng }}
                        radius={750}
                        strokeColor="#22C55E"
                        strokeOpacity={0.85}
                        strokeWeight={2}
                        fillColor="#22C55E"
                        fillOpacity={0.16}
                      />
                    )}
                    <AdvancedMarkerWithRef
                      position={{ lat: s.lat, lng: s.lng }}
                      zIndex={isRecommended ? 920 : 650}
                      title={s.name}
                      onMarkerClick={(marker) =>
                        setSelectedInfo({
                          anchor: marker,
                          title: `🏥 ${s.name}`,
                          subtitle: `${formatBnNumber(available)} জন ফাঁকা আছে (মোট আসন ${formatBnNumber(s.total_capacity)})`,
                          details: `${s.location_name} · আপনার অবস্থান থেকে ${formatDistanceBn(distKm)} দূরে · ${labelBn(STATUS_BN, s.status)}`,
                          lat: s.lat,
                          lng: s.lng,
                          placeName: s.name,
                        })
                      }
                    >
                      <div className="flex flex-col items-center">
                        <div
                          className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold shadow-md whitespace-nowrap mb-0.5 border ${
                            available > 0
                              ? 'bg-[#0B1120]/95 border-[#22C55E] text-[#4ADE80]'
                              : 'bg-[#0B1120]/95 border-[#EF4444] text-[#FCA5A5]'
                          }`}
                        >
                          {available > 0 ? `${formatBnNumber(available)} জন ফাঁকা` : 'পূর্ণ (০ ফাঁকা)'}
                        </div>
                        <div
                          style={{ backgroundColor: color }}
                          className={`flex h-6 w-6 items-center justify-center rounded-md border-2 border-white text-[11px] font-extrabold text-[#0B1120] shadow-md ${
                            isRecommended ? 'ring-4 ring-[#22C55E]/45' : ''
                          }`}
                        >
                          আ
                        </div>
                      </div>
                    </AdvancedMarkerWithRef>
                  </React.Fragment>
                );
              })}

            {/* Nearby Discovered Emergency Refuge Candidates (Google Places) */}
            {layers.refuges &&
              liveLocation?.nearbyRefuges.map((refuge, idx) => (
                <React.Fragment key={`refuge-${idx}-${refuge.name}`}>
                  <Circle
                    center={{ lat: refuge.lat, lng: refuge.lng }}
                    radius={140}
                    strokeColor="#10B981"
                    strokeOpacity={0.75}
                    strokeWeight={1.5}
                    fillColor="#10B981"
                    fillOpacity={0.14}
                  />
                  <AdvancedMarkerWithRef
                    position={{ lat: refuge.lat, lng: refuge.lng }}
                    zIndex={860}
                    title={refuge.name}
                    onMarkerClick={(marker) =>
                      setSelectedInfo({
                        anchor: marker,
                        title: `🏫 ${refuge.name}`,
                        subtitle: `সম্ভাব্য নিরাপদ আশ্রয়স্থল (${refuge.typeLabel || 'নিরাপদ স্থান'}) · ${formatDistanceBn(refuge.distanceKm)} দূরে`,
                        details: refuge.address,
                        coords: `${refuge.lat.toFixed(5)}, ${refuge.lng.toFixed(5)}`,
                        lat: refuge.lat,
                        lng: refuge.lng,
                        placeName: refuge.name,
                      })
                    }
                  >
                    <div className="flex flex-col items-center">
                      <div className="rounded bg-[#0B1120]/90 border border-emerald-400/70 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300 shadow whitespace-nowrap mb-0.5 max-w-[140px] truncate">
                        {refuge.name}
                      </div>
                      <div className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-400 border-2 border-white text-[10px] font-bold text-[#0B1120] shadow">
                        +
                      </div>
                    </div>
                  </AdvancedMarkerWithRef>
                </React.Fragment>
              ))}

            {/* Distinct Government Hospitals Layer (Blue স+ Markers) */}
            {layers.govHospitals &&
              hospitalSuggestions
                .filter((h) => h.type === 'government')
                .map((h) => (
                  <AdvancedMarkerWithRef
                    key={`gov-hosp-${h.id}`}
                    position={{ lat: h.lat, lng: h.lng }}
                    zIndex={890}
                    title={h.name}
                    onMarkerClick={(marker) =>
                      setSelectedInfo({
                        anchor: marker,
                        title: `🏥 ${h.name}`,
                        subtitle: `সরকারি হাসপাতাল · ${formatDistanceBn(h.distanceKm)} দূরে`,
                        details: `${h.address} · হটলাইন: ${h.hotline} · ${h.services}`,
                        phone: h.emergencyMobile,
                        telHref: h.telHref,
                        coords: `${h.lat.toFixed(5)}, ${h.lng.toFixed(5)}`,
                        lat: h.lat,
                        lng: h.lng,
                        placeName: h.name,
                      })
                    }
                  >
                    <div className="flex flex-col items-center">
                      {(viewInfo.zoom >= 11 || h.distanceKm <= 8) && (
                        <div className="rounded-md bg-[#0B1120]/95 border border-sky-400 px-1.5 py-0.5 text-[10px] font-bold text-sky-300 shadow whitespace-nowrap mb-0.5 max-w-[165px] truncate">
                          সরকারি: {h.name}
                        </div>
                      )}
                      <div className="flex h-6 px-1.5 items-center justify-center rounded-md bg-[#0284C7] border-2 border-white text-[10px] font-extrabold text-white shadow-md">
                        স+
                      </div>
                    </div>
                  </AdvancedMarkerWithRef>
                ))}

            {/* Distinct Private Hospitals Layer (Purple বে+ Markers with Emergency Mobile) */}
            {layers.privateHospitals &&
              hospitalSuggestions
                .filter((h) => h.type === 'private')
                .map((h) => (
                  <AdvancedMarkerWithRef
                    key={`prv-hosp-${h.id}`}
                    position={{ lat: h.lat, lng: h.lng }}
                    zIndex={885}
                    title={h.name}
                    onMarkerClick={(marker) =>
                      setSelectedInfo({
                        anchor: marker,
                        title: `🩺 ${h.name}`,
                        subtitle: `প্রাইভেট / বেসরকারি হাসপাতাল · ${formatDistanceBn(h.distanceKm)} দূরে`,
                        details: `${h.address} · হটলাইন: ${h.hotline} · ${h.services}`,
                        phone: `ইমার্জেন্সি মোবাইল: ${h.emergencyMobile}`,
                        telHref: h.telHref,
                        coords: `${h.lat.toFixed(5)}, ${h.lng.toFixed(5)}`,
                        lat: h.lat,
                        lng: h.lng,
                        placeName: h.name,
                      })
                    }
                  >
                    <div className="flex flex-col items-center">
                      {(viewInfo.zoom >= 11 || h.distanceKm <= 8) && (
                        <div className="rounded-md bg-[#0B1120]/95 border border-purple-400 px-1.5 py-0.5 text-[10px] font-bold text-purple-300 shadow whitespace-nowrap mb-0.5 max-w-[175px] truncate">
                          প্রাইভেট: {h.name} · {h.hotline}
                        </div>
                      )}
                      <div className="flex h-6 px-1.5 items-center justify-center rounded-md bg-[#9333EA] border-2 border-white text-[10px] font-extrabold text-white shadow-md">
                        বে+
                      </div>
                    </div>
                  </AdvancedMarkerWithRef>
                ))}

            {/* Resource Depots Layer */}
            {layers.resources &&
              resourceHubs.map((rh) => (
                <AdvancedMarkerWithRef
                  key={`resource-${rh.id}`}
                  position={{ lat: rh.lat, lng: rh.lng }}
                  zIndex={600}
                  title={rh.warehouse_location}
                  onMarkerClick={(marker) =>
                    setSelectedInfo({
                      anchor: marker,
                      title: rh.warehouse_location,
                      subtitle: `${rh.resource_name}: ${formatBnNumber(rh.quantity_available)} ${rh.unit}`,
                      details: rh.organization_name,
                    })
                  }
                >
                  <div className="h-3.5 w-3.5 rounded-full bg-[#38BDF8] border-2 border-white shadow" />
                </AdvancedMarkerWithRef>
              ))}

            {/* Volunteer Coverage Zones */}
            {layers.volunteers &&
              volunteerZones.map((vz, idx) => (
                <Circle
                  key={`vzone-${idx}-${vz.region_zone}`}
                  center={{ lat: vz.zone_lat, lng: vz.zone_lng }}
                  radius={12000}
                  strokeColor="#12B8A6"
                  strokeOpacity={0.65}
                  strokeWeight={1.5}
                  fillColor="#12B8A6"
                  fillOpacity={0.12}
                />
              ))}

            {/* Anchored InfoWindow */}
            {selectedInfo && (
              <InfoWindow
                anchor={selectedInfo.anchor}
                pixelOffset={[0, -4]}
                onCloseClick={() => setSelectedInfo(null)}
              >
                <div className="min-w-[215px] max-w-[300px] text-slate-900 p-0.5 space-y-1.5">
                  <p className="font-bold text-xs">{selectedInfo.title}</p>
                  <p className="text-[11px] font-semibold text-emerald-700">{selectedInfo.subtitle}</p>
                  <p className="text-[11px] text-slate-700">{selectedInfo.details}</p>
                  {selectedInfo.phone && (
                    <p className="font-mono text-[11px] font-bold text-purple-800">{selectedInfo.phone}</p>
                  )}
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {selectedInfo.telHref && (
                      <a
                        href={selectedInfo.telHref}
                        className="inline-flex items-center gap-1 rounded bg-[#12B8A6] px-2 py-1 text-[11px] font-bold text-[#0B1120] hover:bg-[#0ea594]"
                      >
                        📞 সরাসরি জরুরি কল
                      </a>
                    )}
                    {typeof selectedInfo.lat === 'number' && typeof selectedInfo.lng === 'number' && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            startRouteTo(
                              selectedInfo.lat!,
                              selectedInfo.lng!,
                              selectedInfo.placeName || selectedInfo.title
                            )
                          }
                          className="inline-flex items-center gap-1 rounded bg-[#0284C7] px-2 py-1 text-[11px] font-bold text-white hover:bg-sky-700 cursor-pointer"
                        >
                          🧭 ম্যাপ ধরে রুট দেখুন
                        </button>
                        <a
                          href={`https://www.google.com/maps/dir/?api=1&origin=${anchorCoords.lat},${anchorCoords.lng}&destination=${selectedInfo.lat},${selectedInfo.lng}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:border-sky-500"
                        >
                          গুগল ম্যাপ ডিরেকশন ↗
                        </a>
                      </>
                    )}
                  </div>
                  {selectedInfo.coords && (
                    <p className="font-mono text-[10px] text-slate-500">{selectedInfo.coords}</p>
                  )}
                </div>
              </InfoWindow>
            )}
          </GoogleMap>
        )}

        <div
          role="group"
          aria-label="ম্যাপের ধরন"
          className="absolute bottom-3 right-3 z-[1100] inline-flex overflow-hidden rounded-lg border border-slate-200 bg-white/95 p-1 shadow-lg backdrop-blur dark:border-slate-700 dark:bg-[#0B1120]/95"
        >
          {([
            ['roadmap', 'ডিফল্ট'],
            ['satellite', 'স্যাটেলাইট'],
            ['terrain', 'ভূ-প্রকৃতি'],
          ] as const).map(([style, label]) => (
            <button
              key={style}
              type="button"
              aria-pressed={mapStyle === style}
              onClick={() => setMapStyle(style)}
              className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                mapStyle === style
                  ? 'bg-[#12B8A6] text-[#0B1120]'
                  : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Active Driving Route Floating Bar */}
        {activeRoute && (
          <div className="absolute top-3 left-3 right-14 z-20 rounded-xl border border-[#12B8A6]/70 bg-[#0B1120]/94 backdrop-blur-md px-3.5 py-2.5 text-white shadow-xl flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-[#12B8A6] inline-flex items-center gap-1.5">
                <Navigation className="h-3.5 w-3.5 shrink-0" />
                ম্যাপ ধরে যাওয়ার পথ: {activeRoute.label}
              </p>
              {routeSummary?.error ? (
                <p className="mt-0.5 text-[11px] text-amber-300">{routeSummary.error}</p>
              ) : routeSummary && (routeSummary.distanceText || routeSummary.durationText) ? (
                <p className="mt-0.5 text-xs text-slate-200 font-mono">
                  দূরত্ব: {routeSummary.distanceText} · আনুমানিক সময়: {routeSummary.durationText}
                </p>
              ) : (
                <p className="mt-0.5 text-[11px] text-slate-300">
                  {liveLocation?.placeName || 'বর্তমান অবস্থান'} থেকে সড়ক পথ হিসাব করা হচ্ছে...
                </p>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href={`https://www.google.com/maps/dir/?api=1&origin=${anchorCoords.lat},${anchorCoords.lng}&destination=${activeRoute.lat},${activeRoute.lng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-lg bg-[#12B8A6] px-2.5 py-1.5 text-[11px] font-bold text-[#0B1120] hover:bg-[#0ea594]"
              >
                গুগল ম্যাপে পথ দেখুন ↗
              </a>
              <button
                type="button"
                onClick={() => {
                  setActiveRoute(null);
                  setRouteSummary(null);
                }}
                className="rounded-lg border border-slate-600 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-slate-800 cursor-pointer"
              >
                রুট বন্ধ করুন
              </button>
            </div>
          </div>
        )}

        {/* Quick Floating Recommendation Pill Inside Map */}
        {shelterSuggestions.length > 0 && shelterSuggestions[0].available > 0 && (
          <button
            type="button"
            onClick={() => flyToLocation(shelterSuggestions[0].lat, shelterSuggestions[0].lng, 16)}
            className="absolute bottom-3 left-3 z-20 max-w-[calc(100%-5rem)] rounded-xl border border-[#22C55E]/60 bg-[#0B1120]/90 backdrop-blur-md px-3 py-2 text-left shadow-lg hover:bg-[#0B1120] cursor-pointer"
          >
            <div className="flex items-center gap-2 text-[11px] font-bold text-[#4ADE80]">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">
                নিকটতম আশ্রয়: {shelterSuggestions[0].name} · {formatBnNumber(shelterSuggestions[0].available)} জন ফাঁকা (
                {formatDistanceBn(shelterSuggestions[0].distanceKm)})
              </span>
            </div>
          </button>
        )}
      </div>

      {/* Location-Aware Map Suggestions Panel (Shelters, Hospitals with Emergency Numbers, Refuges, Damage Counts & 999 Hotlines) */}
      <div className="border-t border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-[#0B1120]/80 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#22C55E]" />
            <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
              আপনার লোকেশন অনুযায়ী ম্যাপ সাজেশন ({liveLocation?.placeName || 'বর্তমান ম্যাপ কেন্দ্র'})
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="rounded-md bg-[#22C55E]/15 border border-[#22C55E]/35 px-2 py-0.5 font-semibold text-emerald-700 dark:text-[#4ADE80]">
              মোট খালি আসন: {formatBnNumber(totalOpenBeds)} জন
            </span>
            <span className="rounded-md bg-sky-500/15 border border-sky-500/35 px-2 py-0.5 font-semibold text-sky-700 dark:text-sky-300">
              সরকারি হাসপাতাল: {formatBnNumber(govHospitalCount)}টি
            </span>
            <span className="rounded-md bg-purple-500/15 border border-purple-500/35 px-2 py-0.5 font-semibold text-purple-700 dark:text-purple-300">
              প্রাইভেট হাসপাতাল: {formatBnNumber(privateHospitalCount)}টি
            </span>
            <span className="rounded-md bg-[#EF4444]/15 border border-[#EF4444]/35 px-2 py-0.5 font-semibold text-red-700 dark:text-red-300">
              ক্ষতিগ্রস্ত এলাকা: {formatBnNumber(damageSuggestions.length)}টি
            </span>
          </div>
        </div>

        {/* Quick Emergency Hotline Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-500/30 bg-red-500/5 px-3 py-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-red-600 dark:text-red-300">
            <PhoneCall className="h-3.5 w-3.5" />
            তাৎক্ষণিক জরুরি হটলাইন:
          </span>
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            {EMERGENCY_HOTLINES.slice(0, 5).map((hotline) => (
              <a
                key={`map-hotline-${hotline.id}`}
                href={hotline.telHref}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111B2E] px-2.5 py-1 font-semibold text-slate-800 dark:text-slate-100 hover:border-[#EF4444]"
              >
                <span className="font-mono font-extrabold text-[#EF4444]">{hotline.number}</span>
                <span className="text-slate-500 dark:text-slate-400">({hotline.title})</span>
              </a>
            ))}
          </div>
        </div>

        {/* Road Accident / Progressive Range Hospital Finder (1km -> 4-5km -> 10-15km -> 20-25km) */}
        <div
          ref={accidentFinderRef}
          className="rounded-2xl border border-sky-500/35 bg-white dark:bg-[#111B2E] p-4 space-y-3.5 shadow-sm"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-md bg-red-500/15 border border-red-500/35 px-2 py-0.5 text-[11px] font-bold text-red-600 dark:text-red-300">
                  <AlertTriangle className="h-3 w-3" />
                  সড়ক দুর্ঘটনা ও জরুরি চিকিৎসা রেঞ্জ ফাইন্ডার
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  (ম্যাপে যেকোনো সড়কে ক্লিক করে দুর্ঘটনাস্থল পরিবর্তন করতে পারবেন)
                </span>
              </div>
              <h4 className="mt-1.5 text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                {liveLocation?.placeName || 'বর্তমান অবস্থান'} থেকে দূরত্ব অনুযায়ী নিকটস্থ হাসপাতাল (১ · ৫ · ১৫ · ২৫ কি.মি.)
              </h4>
              {hospitalRangeAnalysis.progressiveStatusText && (
                <p className="mt-1 text-xs font-medium text-sky-700 dark:text-sky-300">
                  {hospitalRangeAnalysis.progressiveStatusText}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ['government', `শুধু সরকারি (${formatBnNumber(hospitalRangeAnalysis.within25Gov.length)})`],
                  ['all', `সব হাসপাতাল (${formatBnNumber(hospitalRangeAnalysis.within25All.length)})`],
                  ['private', `প্রাইভেট (${formatBnNumber(hospitalRangeAnalysis.within25Private.length)})`],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setRangeTypeFilter(key)}
                  className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                    rangeTypeFilter === key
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
              <button
                type="button"
                onClick={() => setShowRangeRing((v) => !v)}
                className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold border cursor-pointer ${
                  showRangeRing
                    ? 'border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                    : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {showRangeRing ? 'রেঞ্জ বৃত্ত লুকান' : 'ম্যাপে রেঞ্জ বৃত্ত দেখুন'}
              </button>
            </div>
          </div>

          {/* Which Hospital Is Closest Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {hospitalRangeAnalysis.nearestGov && (
              <div className="rounded-xl border border-sky-500/40 bg-sky-500/8 p-3 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-[10px] font-bold uppercase tracking-wide text-sky-700 dark:text-sky-300">
                    সবচেয়ে কাছের সরকারি হাসপাতাল
                  </span>
                  <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                    {hospitalRangeAnalysis.nearestGov.name}
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 font-mono">
                    দূরত্ব: {formatDistanceBn(hospitalRangeAnalysis.nearestGov.distanceKm)} · জরুরি: {hospitalRangeAnalysis.nearestGov.hotline}
                  </p>
                </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <a
                        href={hospitalRangeAnalysis.nearestGov.telHref}
                        className="rounded-lg bg-[#0284C7] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-sky-700"
                      >
                        কল করুন
                      </a>
                      <button
                        type="button"
                        onClick={() =>
                          startRouteTo(
                            hospitalRangeAnalysis.nearestGov!.lat,
                            hospitalRangeAnalysis.nearestGov!.lng,
                            hospitalRangeAnalysis.nearestGov!.name
                          )
                        }
                        className="rounded-lg border border-sky-500/40 bg-white dark:bg-[#0B1120] px-2.5 py-1.5 text-[11px] font-semibold text-sky-700 dark:text-sky-300 cursor-pointer"
                      >
                        রুট দেখুন
                      </button>
                    </div>
                  </div>
                )}

                {hospitalRangeAnalysis.nearestAny && (
                  <div className="rounded-xl border border-[#12B8A6]/40 bg-[#12B8A6]/8 p-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-[10px] font-bold uppercase tracking-wide text-[#0e9485] dark:text-[#12B8A6]">
                        সবচেয়ে কাছের যেকোনো হাসপাতাল (তাৎক্ষণিক সেবা)
                      </span>
                      <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                        {hospitalRangeAnalysis.nearestAny.name}
                      </p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 font-mono">
                        {hospitalRangeAnalysis.nearestAny.type === 'government' ? 'সরকারি' : 'প্রাইভেট'} ·{' '}
                        {formatDistanceBn(hospitalRangeAnalysis.nearestAny.distanceKm)} দূরে · {hospitalRangeAnalysis.nearestAny.hotline}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <a
                        href={hospitalRangeAnalysis.nearestAny.telHref}
                        className="rounded-lg bg-[#12B8A6] px-2.5 py-1.5 text-[11px] font-bold text-[#0B1120] hover:bg-[#0ea594]"
                      >
                        কল করুন
                      </a>
                      <button
                        type="button"
                        onClick={() =>
                          startRouteTo(
                            hospitalRangeAnalysis.nearestAny!.lat,
                            hospitalRangeAnalysis.nearestAny!.lng,
                            hospitalRangeAnalysis.nearestAny!.name
                          )
                        }
                        className="rounded-lg border border-[#12B8A6]/40 bg-white dark:bg-[#0B1120] px-2.5 py-1.5 text-[11px] font-semibold text-[#0e9485] dark:text-[#12B8A6] cursor-pointer"
                      >
                        রুট দেখুন
                      </button>
                    </div>
                  </div>
                )}
              </div>

          {/* 4 Progressive Distance Stepper Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {hospitalRangeAnalysis.bands.map((band) => {
              const active = hospitalRangeAnalysis.effectiveBandId === band.id;
              const isAutoRecommended = hospitalRangeAnalysis.recommendedBandId === band.id;
              const primaryCount =
                rangeTypeFilter === 'government'
                  ? band.government.length
                  : rangeTypeFilter === 'private'
                    ? band.private.length
                    : band.all.length;
              return (
                <button
                  key={`band-${band.id}`}
                  type="button"
                  onClick={() => {
                    setHospitalRangeBand(band.id);
                    setShowRangeRing(true);
                    flyToLocation(anchorCoords.lat, anchorCoords.lng, band.zoom);
                  }}
                  className={`rounded-xl border p-2.5 text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-[#0284C7] bg-sky-500/12 ring-2 ring-[#0284C7]/25'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1120] hover:border-sky-400'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-extrabold text-slate-900 dark:text-white">{band.title}</span>
                    {isAutoRecommended && (
                      <span className="rounded bg-[#22C55E]/20 px-1 py-0.5 text-[9px] font-bold text-emerald-700 dark:text-[#4ADE80]">
                        নিকটতম
                      </span>
                    )}
                  </div>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">{band.subtitle}</p>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] font-semibold">
                    <span className="text-sky-700 dark:text-sky-300">
                      সরকারি: {formatBnNumber(band.government.length)}টি
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">
                      মোট: {formatBnNumber(band.all.length)}
                    </span>
                  </div>
                  {primaryCount === 0 && (
                    <p className="mt-0.5 text-[10px] text-amber-600 dark:text-amber-400">এই রেঞ্জে নেই</p>
                  )}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => {
                setHospitalRangeBand('all');
                setShowRangeRing(true);
                flyToLocation(anchorCoords.lat, anchorCoords.lng, 11);
              }}
              className={`col-span-2 sm:col-span-1 rounded-xl border p-2.5 text-left transition-colors cursor-pointer ${
                hospitalRangeAnalysis.effectiveBandId === 'all'
                  ? 'border-[#12B8A6] bg-[#12B8A6]/12 ring-2 ring-[#12B8A6]/25'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1120] hover:border-[#12B8A6]'
              }`}
            >
              <span className="text-xs font-extrabold text-slate-900 dark:text-white">সব রেঞ্জ (০–২৫)</span>
              <p className="text-[10px] text-slate-500 dark:text-slate-400">সকল দূরত্ব একসাথে</p>
              <div className="mt-1.5 flex items-center justify-between text-[11px] font-semibold">
                <span className="text-sky-700 dark:text-sky-300">
                  সরকারি: {formatBnNumber(hospitalRangeAnalysis.within25Gov.length)}টি
                </span>
                <span className="text-slate-500 dark:text-slate-400">
                  মোট: {formatBnNumber(hospitalRangeAnalysis.within25All.length)}
                </span>
              </div>
            </button>
          </div>

          {/* Hospitals List in Selected Range */}
          {hospitalRangeAnalysis.hospitalsInActiveBand.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-60 overflow-y-auto pr-1">
              {hospitalRangeAnalysis.hospitalsInActiveBand.map((h, idx) => {
                const isGov = h.type === 'government';
                return (
                  <div
                    key={`range-hosp-${h.id}`}
                    className={`rounded-xl border p-3 bg-slate-50 dark:bg-[#0B1120] flex flex-col justify-between gap-2 ${
                      isGov ? 'border-sky-500/35' : 'border-purple-500/35'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            isGov
                              ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                              : 'bg-purple-500/15 text-purple-700 dark:text-purple-300'
                          }`}
                        >
                          {isGov ? 'সরকারি হাসপাতাল' : 'প্রাইভেট হাসপাতাল'}
                        </span>
                        <span className="rounded bg-[#12B8A6]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#0e9485] dark:text-[#12B8A6]">
                          {idx === 0 ? `#১ সবচেয়ে কাছে · ` : ''}
                          {formatDistanceBn(h.distanceKm)}
                        </span>
                      </div>
                      <h5 className="text-xs font-bold text-slate-900 dark:text-white leading-snug">{h.name}</h5>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">{h.address}</p>
                      <p className="font-mono text-[11px] text-[#0e9485] dark:text-[#12B8A6] break-words">
                        হটলাইন: {h.hotline} · {h.emergencyMobile}
                      </p>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200 dark:border-slate-800 text-[11px]">
                      <a href={h.telHref} className="font-bold text-[#12B8A6] hover:underline">
                        📞 জরুরি কল
                      </a>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => startRouteTo(h.lat, h.lng, h.name)}
                          className="font-bold text-[#0284C7] hover:underline cursor-pointer"
                        >
                          রুট দেখুন
                        </button>
                        <button
                          type="button"
                          onClick={() => flyToLocation(h.lat, h.lng, 16)}
                          className="font-semibold text-[#38BDF8] hover:underline cursor-pointer"
                        >
                          ম্যাপে দেখুন
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-amber-500/40 bg-amber-500/5 p-3 text-center text-xs text-slate-600 dark:text-slate-300 space-y-2">
              <p>
                এই নির্বাচিত রেঞ্জে (
                {hospitalRangeAnalysis.activeBandObj?.title || '০–২৫ কি.মি.'}) কোনো{' '}
                {rangeTypeFilter === 'government' ? 'সরকারি হাসপাতাল' : 'হাসপাতাল'} পাওয়া যায়নি।
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                {rangeTypeFilter === 'government' && hospitalRangeAnalysis.within25All.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setRangeTypeFilter('all');
                      setHospitalRangeBand('auto');
                    }}
                    className="rounded-lg bg-[#12B8A6] px-3 py-1 text-xs font-bold text-[#0B1120] cursor-pointer"
                  >
                    সরকারি + প্রাইভেট সব হাসপাতাল দেখুন
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setHospitalRangeBand('all');
                    setShowRangeRing(true);
                  }}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1 text-xs font-semibold cursor-pointer"
                >
                  ২৫ কি.মি. সম্পূর্ণ রেঞ্জ দেখুন
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
          {/* Column 1: Registered Shelters with Exact Empty Beds */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-3 space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-800 dark:text-slate-100">
              <span className="inline-flex items-center gap-1.5">
                <Home className="h-3.5 w-3.5 text-[#22C55E]" />
                আশ্রয়কেন্দ্র ও খালি আসন
              </span>
              <span className="text-[11px] text-slate-400">দূরত্ব অনুযায়ী</span>
            </div>
            <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
              {shelterSuggestions.map((s) => (
                <button
                  key={`sug-shelter-${s.id}`}
                  type="button"
                  onClick={() => flyToLocation(s.lat, s.lng, 16)}
                  className="w-full text-left rounded-lg border border-slate-200 dark:border-slate-800 hover:border-[#22C55E] bg-slate-50 dark:bg-[#0B1120] p-2.5 transition-colors cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white leading-snug">
                      {s.name}
                    </span>
                    <span
                      className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                        s.available > 0
                          ? 'bg-[#22C55E]/15 text-emerald-700 dark:text-[#4ADE80]'
                          : 'bg-red-500/15 text-red-600 dark:text-red-400'
                      }`}
                    >
                      {s.available > 0 ? `${formatBnNumber(s.available)} জন ফাঁকা` : 'আসন পূর্ণ'}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                    {s.location_name}-এ {formatBnNumber(s.available)} জন ফাঁকা আছে ·{' '}
                    <span className="font-semibold text-[#12B8A6]">{formatDistanceBn(s.distanceKm)} দূরে</span>
                  </p>
                </button>
              ))}
            </div>
          </div>

          {/* Column 2: Nearest Government & Private Hospitals with Emergency Numbers */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-3 space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-800 dark:text-slate-100">
              <span className="inline-flex items-center gap-1.5">
                <Hospital className="h-3.5 w-3.5 text-[#38BDF8]" />
                সরকারি ও প্রাইভেট হাসপাতাল
              </span>
              <span className="text-[11px] text-slate-400">ইমার্জেন্সি নম্বর</span>
            </div>
            <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
              {hospitalSuggestions.slice(0, 12).map((h) => {
                const isGov = h.type === 'government';
                return (
                  <div
                    key={`sug-hosp-${h.id}`}
                    className={`rounded-lg border p-2.5 bg-slate-50 dark:bg-[#0B1120] space-y-1.5 ${
                      isGov ? 'border-sky-500/30' : 'border-purple-500/30'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => flyToLocation(h.lat, h.lng, 16)}
                        className="text-left text-xs font-semibold text-slate-900 dark:text-white hover:text-[#38BDF8] leading-snug cursor-pointer"
                      >
                        {h.name}
                      </button>
                      <span
                        className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                          isGov
                            ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                            : 'bg-purple-500/15 text-purple-700 dark:text-purple-300'
                        }`}
                      >
                        {isGov ? 'সরকারি' : 'প্রাইভেট'}
                      </span>
                    </div>
                    <p className="font-mono text-[11px] text-[#0e9485] dark:text-[#12B8A6] break-words">
                      জরুরি: {h.hotline} · {h.emergencyMobile}
                    </p>
                    <div className="flex items-center justify-between gap-2 text-[10px] text-slate-500 dark:text-slate-400">
                      <span>{formatDistanceBn(h.distanceKm)} দূরে</span>
                      <div className="flex items-center gap-2">
                        <a href={h.telHref} className="font-bold text-[#12B8A6] hover:underline">
                          কল করুন
                        </a>
                        <button
                          type="button"
                          onClick={() => startRouteTo(h.lat, h.lng, h.name)}
                          className="font-semibold text-[#0284C7] hover:underline cursor-pointer"
                        >
                          রুট
                        </button>
                        <button
                          type="button"
                          onClick={() => flyToLocation(h.lat, h.lng, 16)}
                          className="font-semibold text-[#38BDF8] hover:underline cursor-pointer"
                        >
                          ম্যাপে দেখুন
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Column 3: Hyper-local Nearby Safe Refuge Places around User Location */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-3 space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-800 dark:text-slate-100">
              <span className="inline-flex items-center gap-1.5">
                <Building2 className="h-3.5 w-3.5 text-emerald-400" />
                আশেপাশে আশ্রয় নেওয়ার স্থান
              </span>
              <span className="text-[11px] text-slate-400">২.৫ কি.মি. পরিধি</span>
            </div>
            <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
              {liveLocation && liveLocation.nearbyRefuges.length > 0 ? (
                liveLocation.nearbyRefuges.map((r, idx) => (
                  <button
                    key={`sug-refuge-${idx}-${r.name}`}
                    type="button"
                    onClick={() => flyToLocation(r.lat, r.lng, 18)}
                    className="w-full text-left rounded-lg border border-slate-200 dark:border-slate-800 hover:border-emerald-400 bg-slate-50 dark:bg-[#0B1120] p-2.5 transition-colors cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white leading-snug">
                        {r.name}
                      </span>
                      <span className="shrink-0 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                        {formatDistanceBn(r.distanceKm)}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {r.typeLabel || 'নিরাপদ ভবন'} · জরুরি আশ্রয়ের উপযোগী
                    </p>
                  </button>
                ))
              ) : (
                <div className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 p-3 text-center text-[11px] text-slate-500 dark:text-slate-400 space-y-2">
                  <p>আপনার আশেপাশের স্কুল, কলেজ বা কমিউনিটি সেন্টারগুলো ম্যাপে হাইলাইট করতে লোকেশন নির্বাচন করুন।</p>
                  <button
                    type="button"
                    onClick={() => detectDeviceLocation(17)}
                    className="rounded-lg bg-[#12B8A6] px-2.5 py-1 text-[11px] font-semibold text-[#0B1120] cursor-pointer"
                  >
                    কাছাকাছি আশ্রয়স্থল খুঁজুন
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Column 4: Affected / Damaged Areas Summary */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-3 space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-800 dark:text-slate-100">
              <span className="inline-flex items-center gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5 text-[#EF4444]" />
                কোথায় কতজন ক্ষতিগ্রস্ত হয়েছেন
              </span>
              <span className="text-[11px] text-slate-400">সক্রিয় তথ্য</span>
            </div>
            <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
              {damageSuggestions.map((d) => (
                <button
                  key={d.key}
                  type="button"
                  onClick={() => flyToLocation(d.lat, d.lng, d.zoom)}
                  className="w-full text-left rounded-lg border border-slate-200 dark:border-slate-800 hover:border-red-400 bg-slate-50 dark:bg-[#0B1120] p-2.5 transition-colors cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white leading-snug">
                      {d.title}
                    </span>
                    <span className="shrink-0 rounded bg-red-500/15 px-1.5 py-0.5 text-[10px] font-bold text-red-600 dark:text-red-300">
                      {formatBnNumber(d.affectedCount)} জন ক্ষতি
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                    {d.title}-এ {formatBnNumber(d.affectedCount)} জন ক্ষতিগ্রস্ত হয়েছেন · {labelBn(SEVERITY_BN, d.severity)} ·{' '}
                    {formatDistanceBn(d.distanceKm)} দূরে
                  </p>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1120]/60 px-4 py-2.5 text-xs text-slate-600 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#12B8A6] ring-2 ring-[#12B8A6]/30" />
            আপনার লাইভ পিন
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-flex h-4 w-4 items-center justify-center rounded-sm bg-[#22C55E] text-[9px] font-bold text-[#0B1120]">
              আ
            </span>
            আশ্রয়কেন্দ্র
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-flex h-4 px-1 items-center justify-center rounded-sm bg-[#0284C7] text-[9px] font-bold text-white">
              স+
            </span>
            সরকারি হাসপাতাল
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-flex h-4 px-1 items-center justify-center rounded-sm bg-[#9333EA] text-[9px] font-bold text-white">
              বে+
            </span>
            প্রাইভেট / বেসরকারি হাসপাতাল
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
            সম্ভাব্য নিরাপদ স্থান
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#EF4444]" />
            ক্ষতিগ্রস্ত এলাকা
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rotate-45 bg-[#F59E0B]" />
            যাচাইকৃত ঘটনা
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#38BDF8]" />
            ত্রাণ ডিপো
          </span>
        </div>
        <span>গুগল ম্যাপস স্যাটেলাইট ও প্লেসেস দ্বারা চালিত।</span>
      </div>
    </div>
  );
};
