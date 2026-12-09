// Known campus/city location coordinates for distance estimation when exact GPS isn't provided.
const LOCATION_COORDS = {
  'campus library': { lat: 12.9716, lng: 77.5946 },
  'library study area': { lat: 12.9718, lng: 77.5947 },
  'library': { lat: 12.9717, lng: 77.5946 },
  'student center': { lat: 12.9725, lng: 77.5955 },
  'cafeteria': { lat: 12.9722, lng: 77.5952 },
  'science block': { lat: 12.9730, lng: 77.5940 },
  'engineering building': { lat: 12.9735, lng: 77.5960 },
  'sports complex': { lat: 12.9705, lng: 77.5970 },
  'main auditorium': { lat: 12.9712, lng: 77.5938 },
  'parking lot': { lat: 12.9700, lng: 77.5930 }
};

export function resolveCoordinates(locationName, lat, lng) {
  if (typeof lat === 'number' && typeof lng === 'number' && !Number.isNaN(lat) && !Number.isNaN(lng)) {
    return { lat, lng, source: 'explicit' };
  }
  const normalized = (locationName || '').toLowerCase();
  for (const [key, coords] of Object.entries(LOCATION_COORDS)) {
    if (normalized.includes(key)) {
      return { ...coords, source: 'preset' };
    }
  }
  return { lat: null, lng: null, source: 'none' };
}

export function haversineKm(lat1, lng1, lat2, lng2) {
  if (lat1 == null || lng1 == null || lat2 == null || lng2 == null) return null;
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
