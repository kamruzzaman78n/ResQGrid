import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { Disaster, DisasterArea, Incident, ResourceHub, Shelter, VolunteerZone } from '../types';
import type { NearbyHospitalPlace, NearbyRefugePlace } from '../lib/location';
import { formatDistanceBn, haversineKm } from '../lib/location';
import { formatBnNumber } from '../lib/bnLabels';
import {
  fetchNearbyOsmFacilities,
  NEARBY_FACILITY_RADIUS_METERS,
  type NearbyOsmFacility,
} from '../lib/openStreetMap';

interface LeafletMapFallbackProps {
  center: { lat: number; lng: number };
  zoom: number;
  cameraTarget: { lat: number; lng: number; zoom: number; seq: number };
  zoomControlState: { seq: number; delta: number };
  mapStyle: 'satellite' | 'roadmap' | 'terrain';
  disasters: Disaster[];
  areas: DisasterArea[];
  incidents: Incident[];
  shelters: Shelter[];
  hospitals: NearbyHospitalPlace[];
  refuges: NearbyRefugePlace[];
  resourceHubs: ResourceHub[];
  volunteerZones: VolunteerZone[];
  liveLocation: { lat: number; lng: number; placeName: string; accuracy: number } | null;
  layers: {
    disasters: boolean;
    incidents: boolean;
    shelters: boolean;
    govHospitals: boolean;
    privateHospitals: boolean;
    nearbyHospitals: boolean;
    refuges: boolean;
    policeStations: boolean;
    resources: boolean;
    volunteers: boolean;
  };
  onCameraUpdate: (lat: number, lng: number, zoom: number) => void;
  onMapClick: (lat: number, lng: number) => void;
}

function isValidPoint(lat: number, lng: number): boolean {
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
}

function createBaseTileLayer(mapStyle: 'satellite' | 'roadmap' | 'terrain'): L.TileLayer {
  const tileOptions = {
    roadmap: {
      url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    },
    satellite: {
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      maxZoom: 19,
      attribution: 'Tiles &copy; Esri — Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community',
    },
    terrain: {
      url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
      maxZoom: 17,
      attribution: '&copy; OpenStreetMap contributors, SRTM | Map style: OpenTopoMap',
    },
  }[mapStyle];

  return L.tileLayer(tileOptions.url, {
    maxZoom: tileOptions.maxZoom,
    attribution: tileOptions.attribution,
  });
}

function addMarker(
  layer: L.LayerGroup,
  lat: number,
  lng: number,
  color: string,
  glyph: string,
  title: string,
  details: string
): void {
  if (!isValidPoint(lat, lng)) return;
  const icon = L.divIcon({
    className: '',
    html: `<span style="display:flex;align-items:center;justify-content:center;width:30px;height:30px;border:2px solid white;border-radius:50%;background:${color};color:white;font-weight:700;font-size:14px;box-shadow:0 2px 6px #0008">${glyph}</span>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
  });
  const popup = L.DomUtil.create('div');
  const heading = L.DomUtil.create('strong', '', popup);
  heading.textContent = title;
  const description = L.DomUtil.create('div', '', popup);
  description.textContent = details;
  L.marker([lat, lng], { icon }).addTo(layer).bindPopup(popup);
}

export function LeafletMapFallback({
  center,
  zoom,
  cameraTarget,
  zoomControlState,
  mapStyle,
  disasters,
  areas,
  incidents,
  shelters,
  hospitals,
  refuges,
  resourceHubs,
  volunteerZones,
  liveLocation,
  layers,
  onCameraUpdate,
  onMapClick,
}: LeafletMapFallbackProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef<L.LayerGroup | null>(null);
  const onCameraUpdateRef = useRef(onCameraUpdate);
  const onMapClickRef = useRef(onMapClick);
  const lastLoadedNearbyLocationRef = useRef<{ lat: number; lng: number } | null>(null);
  const [nearbyFacilities, setNearbyFacilities] = useState<NearbyOsmFacility[]>([]);
  const [nearbyStatus, setNearbyStatus] = useState<'idle' | 'loading' | 'loaded' | 'error'>('idle');
  const [nearbyError, setNearbyError] = useState<string | null>(null);
  const [nearbyRetrySequence, setNearbyRetrySequence] = useState(0);
  onCameraUpdateRef.current = onCameraUpdate;
  onMapClickRef.current = onMapClick;

  useEffect(() => {
    if (!liveLocation) {
      setNearbyFacilities([]);
      setNearbyStatus('idle');
      setNearbyError(null);
      lastLoadedNearbyLocationRef.current = null;
      return;
    }

    const lastLoaded = lastLoadedNearbyLocationRef.current;
    if (
      lastLoaded &&
      haversineKm(lastLoaded.lat, lastLoaded.lng, liveLocation.lat, liveLocation.lng) < 0.25
    ) {
      setNearbyStatus('loaded');
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setNearbyStatus('loading');
      setNearbyError(null);
      void fetchNearbyOsmFacilities(liveLocation.lat, liveLocation.lng, controller.signal)
        .then((facilities) => {
          lastLoadedNearbyLocationRef.current = { lat: liveLocation.lat, lng: liveLocation.lng };
          setNearbyFacilities(facilities);
          setNearbyStatus('loaded');
        })
        .catch((error: unknown) => {
          if (controller.signal.aborted) return;
          setNearbyError(error instanceof Error ? error.message : 'OpenStreetMap nearby search failed.');
          setNearbyStatus('error');
        });
    }, 500);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [liveLocation?.lat, liveLocation?.lng, nearbyRetrySequence]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const map = L.map(container, { zoomControl: true, scrollWheelZoom: true }).setView(
      [center.lat, center.lng],
      zoom
    );
    createBaseTileLayer(mapStyle).addTo(map);
    const markers = L.layerGroup().addTo(map);
    mapRef.current = map;
    markersRef.current = markers;

    map.on('moveend', () => {
      const currentCenter = map.getCenter();
      onCameraUpdateRef.current(
        Number(currentCenter.lat.toFixed(5)),
        Number(currentCenter.lng.toFixed(5)),
        map.getZoom()
      );
    });
    map.on('click', (event: L.LeafletMouseEvent) => {
      onMapClickRef.current(event.latlng.lat, event.latlng.lng);
    });

    return () => {
      map.remove();
      mapRef.current = null;
      markersRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.eachLayer((layer) => {
      if (layer instanceof L.TileLayer) map.removeLayer(layer);
    });
    createBaseTileLayer(mapStyle).addTo(map);
  }, [mapStyle]);

  useEffect(() => {
    if (cameraTarget.seq === 0) return;
    mapRef.current?.flyTo([cameraTarget.lat, cameraTarget.lng], cameraTarget.zoom);
  }, [cameraTarget]);

  useEffect(() => {
    if (zoomControlState.seq === 0) return;
    const map = mapRef.current;
    if (map) map.setZoom(Math.max(3, Math.min(19, map.getZoom() + zoomControlState.delta)));
  }, [zoomControlState]);

  useEffect(() => {
    const markers = markersRef.current;
    if (!markers) return;
    markers.clearLayers();

    if (liveLocation) {
      if (isValidPoint(liveLocation.lat, liveLocation.lng)) {
        L.circle([liveLocation.lat, liveLocation.lng], {
          radius: Math.max(20, liveLocation.accuracy),
          color: '#12B8A6',
          fillColor: '#12B8A6',
          fillOpacity: 0.12,
        }).addTo(markers);
      }
      addMarker(markers, liveLocation.lat, liveLocation.lng, '#12B8A6', '●', 'আপনার অবস্থান', liveLocation.placeName);
    }

    if (layers.disasters) {
      for (const disaster of disasters) {
        addMarker(markers, disaster.center_lat, disaster.center_lng, '#EF4444', '!', disaster.title, `${disaster.category} · ${disaster.severity}`);
      }
      for (const area of areas) {
        if (isValidPoint(area.lat, area.lng)) {
          L.circle([area.lat, area.lng], {
            radius: Math.max(500, area.radius_km * 1000),
            color: '#F97316',
            fillColor: '#F97316',
            fillOpacity: 0.12,
          }).addTo(markers);
        }
        addMarker(markers, area.lat, area.lng, '#F97316', '!', area.area_name, `ঝুঁকি: ${area.risk_level}`);
      }
    }
    if (layers.incidents) {
      for (const incident of incidents) {
        addMarker(markers, incident.lat, incident.lng, '#F59E0B', '!', incident.title, `${incident.location_name} · ${incident.status}`);
      }
    }
    if (layers.shelters) {
      for (const shelter of shelters) {
        addMarker(markers, shelter.lat, shelter.lng, '#22C55E', 'S', shelter.name, `${shelter.location_name} · ${shelter.status}`);
      }
    }
    for (const hospital of hospitals) {
      const visible = hospital.type === 'government' ? layers.govHospitals : layers.privateHospitals;
      if (visible) {
        addMarker(
          markers,
          hospital.lat,
          hospital.lng,
          hospital.type === 'government' ? '#0284C7' : '#9333EA',
          '+',
          hospital.name,
          `${hospital.address} · ${hospital.type === 'government' ? 'সরকারি' : 'বেসরকারি'}`
        );
      }
    }
    if (layers.nearbyHospitals) {
      for (const facility of nearbyFacilities) {
        if (facility.category === 'police') continue;
        const distance = liveLocation
          ? haversineKm(liveLocation.lat, liveLocation.lng, facility.lat, facility.lng)
          : 0;
        const distanceLabel = liveLocation ? ` · ${formatDistanceBn(distance)} দূরে` : '';
        addMarker(
          markers,
          facility.lat,
          facility.lng,
          facility.category === 'hospital' ? '#0369A1' : '#0EA5E9',
          '+',
          facility.name,
          `${facility.category === 'hospital' ? 'হাসপাতাল' : 'ক্লিনিক'} · ${facility.address}${distanceLabel}`
        );
      }
    }
    if (layers.policeStations) {
      for (const facility of nearbyFacilities) {
        if (facility.category !== 'police') continue;
        const distance = liveLocation
          ? haversineKm(liveLocation.lat, liveLocation.lng, facility.lat, facility.lng)
          : 0;
        const distanceLabel = liveLocation ? ` · ${formatDistanceBn(distance)} দূরে` : '';
        addMarker(
          markers,
          facility.lat,
          facility.lng,
          '#DC2626',
          'থ',
          facility.name,
          `থানা · ${facility.address}${distanceLabel}`
        );
      }
    }
    if (layers.refuges) {
      for (const refuge of refuges) {
        addMarker(markers, refuge.lat, refuge.lng, '#10B981', 'R', refuge.name, refuge.address);
      }
    }
    if (layers.resources) {
      for (const hub of resourceHubs) {
        addMarker(markers, hub.lat, hub.lng, '#0EA5E9', 'R', hub.resource_name, `${hub.warehouse_location} · ${hub.quantity_available} ${hub.unit}`);
      }
    }
    if (layers.volunteers) {
      for (const zone of volunteerZones) {
        addMarker(markers, zone.zone_lat, zone.zone_lng, '#14B8A6', 'V', zone.region_zone, `সক্রিয় স্বেচ্ছাসেবক: ${zone.active_count}`);
      }
    }
  }, [
    disasters,
    areas,
    incidents,
    shelters,
    hospitals,
    nearbyFacilities,
    refuges,
    resourceHubs,
    volunteerZones,
    liveLocation,
    layers,
  ]);

  return (
    <div className="relative h-full w-full">
      <div ref={containerRef} className="h-full w-full min-h-[340px]" />
      <div className="absolute left-3 top-3 z-[1000] max-w-[min(90%,420px)] rounded-md bg-white/95 px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow">
        <div>
          {mapStyle === 'satellite' ? 'স্যাটেলাইট ·' : mapStyle === 'terrain' ? 'OpenTopoMap ·' : 'OpenStreetMap ·'}{' '}
          বাড়িঘরের footprint দেখতে জুম করুন
        </div>
        {nearbyStatus === 'loading' && <div className="mt-1">১০ কিমির মধ্যে হাসপাতাল ও থানা খোঁজা হচ্ছে…</div>}
        {nearbyStatus === 'loaded' && liveLocation && (
          <div className="mt-1">
            {formatBnNumber(nearbyFacilities.filter((facility) => facility.category !== 'police').length)} চিকিৎসাকেন্দ্র
            {' · '}
            {formatBnNumber(nearbyFacilities.filter((facility) => facility.category === 'police').length)} থানা
            {' · '}
            {formatBnNumber(NEARBY_FACILITY_RADIUS_METERS / 1000)} কিমি
          </div>
        )}
        {nearbyStatus === 'idle' && !liveLocation && (
          <div className="mt-1">কাছের হাসপাতাল ও থানা দেখতে GPS চালু করুন বা map-এ আপনার জায়গায় click করুন।</div>
        )}
        {nearbyStatus === 'error' && (
          <div className="mt-1 flex items-center gap-2 text-red-700">
            <span>{nearbyError || 'কাছের জায়গার তথ্য লোড হয়নি।'}</span>
            <button
              type="button"
              className="underline"
              onClick={() => {
                lastLoadedNearbyLocationRef.current = null;
                setNearbyRetrySequence((value) => value + 1);
              }}
            >
              আবার চেষ্টা
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
