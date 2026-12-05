export interface NearbyOsmFacility {
  id: number;
  osmType: 'node' | 'way' | 'relation';
  category: 'hospital' | 'clinic' | 'police';
  name: string;
  address: string;
  lat: number;
  lng: number;
}

interface OverpassElement {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';
export const NEARBY_FACILITY_RADIUS_METERS = 10_000;

export async function fetchNearbyOsmFacilities(
  lat: number,
  lng: number,
  signal: AbortSignal
): Promise<NearbyOsmFacility[]> {
  if (!Number.isFinite(lat) || Math.abs(lat) > 90 || !Number.isFinite(lng) || Math.abs(lng) > 180) {
    throw new Error('Invalid map coordinates for nearby search.');
  }

  const query = `
[out:json][timeout:25];
(
  nwr(around:${NEARBY_FACILITY_RADIUS_METERS},${lat},${lng})["amenity"~"^(hospital|clinic|doctors|police)$"];
  nwr(around:${NEARBY_FACILITY_RADIUS_METERS},${lat},${lng})["healthcare"~"^(hospital|clinic)$"];
);
out center tags 200;
`;
  const response = await fetch(OVERPASS_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
    body: `data=${encodeURIComponent(query)}`,
    signal: AbortSignal.any([signal, AbortSignal.timeout(30_000)]),
  });
  if (!response.ok) {
    throw new Error(`OpenStreetMap nearby search failed (${response.status}).`);
  }
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new Error('OpenStreetMap nearby search returned an invalid response.');
  }

  const result = (await response.json()) as {
    elements?: OverpassElement[];
    osm3s?: { timestamp_osm_base?: string };
  };
  if (
    !result.osm3s?.timestamp_osm_base ||
    !/^\d{4}-\d{2}-\d{2}T/.test(result.osm3s.timestamp_osm_base) ||
    !Number.isFinite(Date.parse(result.osm3s.timestamp_osm_base))
  ) {
    throw new Error('OpenStreetMap server returned an unavailable map database.');
  }
  const seen = new Set<string>();
  const facilities: NearbyOsmFacility[] = [];

  for (const element of result.elements || []) {
    const tags = element.tags || {};
    const amenity = tags.amenity || '';
    const healthcare = tags.healthcare || '';
    const category: NearbyOsmFacility['category'] =
      amenity === 'police' ? 'police' : amenity === 'hospital' || healthcare === 'hospital' ? 'hospital' : 'clinic';
    const latValue = element.lat ?? element.center?.lat;
    const lngValue = element.lon ?? element.center?.lon;
    if (
      typeof latValue !== 'number' ||
      typeof lngValue !== 'number' ||
      !Number.isFinite(latValue) ||
      !Number.isFinite(lngValue) ||
      Math.abs(latValue) > 90 ||
      Math.abs(lngValue) > 180
    ) {
      continue;
    }

    const name = tags.name || tags['name:bn'] || tags['name:en'] || (category === 'police' ? 'নামহীন থানা' : 'নামহীন চিকিৎসাকেন্দ্র');
    const uniqueKey = `${category}:${name.toLocaleLowerCase()}:${latValue.toFixed(5)}:${lngValue.toFixed(5)}`;
    if (seen.has(uniqueKey)) continue;
    seen.add(uniqueKey);

    const address =
      tags['addr:full'] ||
      [tags['addr:street'], tags['addr:suburb'], tags['addr:city'] || tags['addr:district']]
        .filter(Boolean)
        .join(', ') ||
      'OpenStreetMap-এ ঠিকানা দেওয়া নেই';
    facilities.push({
      id: element.id,
      osmType: element.type,
      category,
      name,
      address,
      lat: latValue,
      lng: lngValue,
    });
  }

  return facilities;
}
