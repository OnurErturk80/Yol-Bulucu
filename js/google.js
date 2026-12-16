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
  /** code: 'network' | 'key' | 'other' */
  constructor(message, code = 'other', cause) {
    super(message);
    this.name = 'FriendlyError';
    this.code = code;
    this.cause = cause;
  }
}

const KEY_MESSAGE = 'Google anahtarı çalışmıyor. Ayarları kontrol et.';

// Adres serbest yazıldıysa başka şehirdeki aynı adlı yere gitmesin.
function inAntalya(address) {
  return /antalya/i.test(address.toLocaleLowerCase('tr')) ? address : `${address}, Antalya`;
}

async function isKeyError(res) {
  if (res.status === 403) return true;
  if (res.status !== 400) return false;
  try {
    const err = (await res.json())?.error ?? {};
    return (err.details ?? []).some((d) => d.reason === 'API_KEY_INVALID') || /api key/i.test(err.message ?? '');
  } catch {
    return false;
  }
}

function toWaypoint(endpoint) {
  if (endpoint.latLng) return { location: { latLng: endpoint.latLng } };
  if (endpoint.placeId) return { placeId: endpoint.placeId };
  return { address: inAntalya(endpoint.address) };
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
    throw new FriendlyError('İnternet bağlantısı yok gibi görünüyor.', 'network', e);
  }
  if (!res.ok) {
    if (await isKeyError(res)) throw new FriendlyError(KEY_MESSAGE, 'key');
    throw new FriendlyError('Rota alınamadı, birazdan tekrar dene.');
  }
  return res.json();
}

export async function fetchRoutes({ origin, destination, departureTime, preferRail = false }, { key, fetch: fetchFn = globalThis.fetch }) {
  const body = {
    origin: toWaypoint(origin),
    destination: toWaypoint(destination),
    travelMode: 'TRANSIT',
    computeAlternativeRoutes: true,
    languageCode: 'tr',
    regionCode: 'TR',
  };
  if (departureTime) body.departureTime = departureTime.toISOString();
  if (preferRail) body.transitPreferences = { allowedTravelModes: ['RAIL'] };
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
