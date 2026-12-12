// Google Routes API ve Places API (New) ile konuşan küçük istemci.

const ROUTES_URL = 'https://routes.googleapis.com/directions/v2:computeRoutes';
const AUTOCOMPLETE_URL = 'https://places.googleapis.com/v1/places:autocomplete';
const ANTALYA = { latitude: 36.8969, longitude: 30.7133 };

export const FIELD_MASK = [
  'routes.duration', 'routes.localizedValues',
  'routes.legs.steps.travelMode', 'routes.legs.steps.staticDuration', 'routes.legs.steps.distanceMeters',
  'routes.legs.steps.startLocation', 'routes.legs.steps.transitDetails',
].join(',');

export class FriendlyError extends Error {
  constructor(message, cause) {
    super(message);
    this.name = 'FriendlyError';
    this.cause = cause;
  }
}

function toWaypoint(endpoint) {
  if (endpoint.latLng) return { location: { latLng: endpoint.latLng } };
  if (endpoint.placeId) return { placeId: endpoint.placeId };
  return { address: endpoint.address };
}

async function post(url, body, headers, fetchFn) {
  let res;
  try {
    res = await fetchFn(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
    });
  } catch (e) {
    throw new FriendlyError('İnternet bağlantısı yok gibi görünüyor.', e);
  }
  if (res.status === 403) throw new FriendlyError('Google anahtarı çalışmıyor. Ayarları kontrol et.');
  if (!res.ok) throw new FriendlyError('Rota alınamadı, birazdan tekrar dene.');
  return res.json();
}

export async function fetchRoutes({ origin, destination, departureTime }, { key, fetch: fetchFn = globalThis.fetch }) {
  const body = {
    origin: toWaypoint(origin),
    destination: toWaypoint(destination),
    travelMode: 'TRANSIT',
    computeAlternativeRoutes: true,
    languageCode: 'tr',
    regionCode: 'TR',
  };
  if (departureTime) body.departureTime = departureTime.toISOString();
  return post(ROUTES_URL, body, { 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': FIELD_MASK }, fetchFn);
}

export async function autocomplete(input, { key, fetch: fetchFn = globalThis.fetch }) {
  if (!input || input.trim().length < 3) return [];
  const data = await post(AUTOCOMPLETE_URL, {
    input: input.trim(),
    languageCode: 'tr',
    includedRegionCodes: ['tr'],
    locationBias: { circle: { center: ANTALYA, radius: 40000 } },
  }, { 'X-Goog-Api-Key': key }, fetchFn);
  return (data.suggestions ?? [])
    .map((s) => s.placePrediction)
    .filter(Boolean)
    .map((p) => ({
      placeId: p.placeId,
      text: p.structuredFormat?.mainText?.text ?? p.text?.text ?? '',
      secondary: p.structuredFormat?.secondaryText?.text ?? '',
    }));
}
