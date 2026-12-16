import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fetchRoutes, autocomplete, FriendlyError, FIELD_MASK } from '../js/google.js';

const MASK = 'routes.duration,routes.localizedValues,routes.legs.steps.travelMode,routes.legs.steps.staticDuration,routes.legs.steps.distanceMeters,routes.legs.steps.startLocation,routes.legs.steps.transitDetails';

function fakeFetch(response = { ok: true, status: 200, body: {} }) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url, init, body: init?.body ? JSON.parse(init.body) : null });
    if (response instanceof Error) throw response;
    return { ok: response.ok, status: response.status, json: async () => response.body };
  };
  fn.calls = calls;
  return fn;
}

test('rota isteği toplu taşıma, alternatifler ve Türkçe ister', async () => {
  const f = fakeFetch({ ok: true, status: 200, body: { routes: [] } });
  const out = await fetchRoutes({ origin: { address: 'Lara' }, destination: { placeId: 'P1' } }, { key: 'K', fetch: f });
  assert.deepEqual(out, { routes: [] });
  const { url, init, body } = f.calls[0];
  assert.equal(url, 'https://routes.googleapis.com/directions/v2:computeRoutes');
  assert.equal(init.method, 'POST');
  assert.equal(init.headers['X-Goog-Api-Key'], 'K');
  assert.equal(init.headers['X-Goog-FieldMask'], MASK);
  assert.equal(FIELD_MASK, MASK);
  assert.equal(body.travelMode, 'TRANSIT');
  assert.equal(body.computeAlternativeRoutes, true);
  assert.equal(body.languageCode, 'tr');
  assert.equal(body.regionCode, 'TR');
  assert.deepEqual(body.origin, { address: 'Lara, Antalya' });
  assert.deepEqual(body.destination, { placeId: 'P1' });
  assert.equal('departureTime' in body, false);
});

test('konum ve çıkış saati doğru biçimde gider', async () => {
  const f = fakeFetch({ ok: true, status: 200, body: {} });
  const d = new Date('2026-12-14T05:00:00Z');
  await fetchRoutes({ origin: { latLng: { latitude: 36.9, longitude: 30.7 } }, destination: { address: 'Okul' }, departureTime: d }, { key: 'K', fetch: f });
  const { body } = f.calls[0];
  assert.deepEqual(body.origin, { location: { latLng: { latitude: 36.9, longitude: 30.7 } } });
  assert.equal(body.departureTime, '2026-12-14T05:00:00.000Z');
});

test('403 anahtar hatası anlaşılır mesaj verir', async () => {
  const f = fakeFetch({ ok: false, status: 403, body: { error: { message: 'API key not valid' } } });
  await assert.rejects(
    fetchRoutes({ origin: { address: 'a' }, destination: { address: 'b' } }, { key: 'K', fetch: f }),
    (e) => e instanceof FriendlyError && e.message === 'Google anahtarı çalışmıyor. Ayarları kontrol et.',
  );
});

test('diğer sunucu hataları genel mesaj verir', async () => {
  const f = fakeFetch({ ok: false, status: 500, body: {} });
  await assert.rejects(
    fetchRoutes({ origin: { address: 'a' }, destination: { address: 'b' } }, { key: 'K', fetch: f }),
    { message: 'Rota alınamadı, birazdan tekrar dene.' },
  );
});

test('internet yoksa bağlantı mesajı verir', async () => {
  const f = fakeFetch(new TypeError('Failed to fetch'));
  await assert.rejects(
    fetchRoutes({ origin: { address: 'a' }, destination: { address: 'b' } }, { key: 'K', fetch: f }),
    { message: 'İnternet bağlantısı yok gibi görünüyor.' },
  );
});

test('3 harften kısa aramada istek atılmaz', async () => {
  const f = fakeFetch();
  assert.deepEqual(await autocomplete('ab', { key: 'K', fetch: f }), []);
  assert.equal(f.calls.length, 0);
});

test('adres önerileri Antalya çevresine yönelir ve sadeleşir', async () => {
  const f = fakeFetch({ ok: true, status: 200, body: { suggestions: [
    { placePrediction: { placeId: 'X1', text: { text: 'Cumhuriyet Lisesi, Muratpaşa/Antalya' },
      structuredFormat: { mainText: { text: 'Cumhuriyet Lisesi' }, secondaryText: { text: 'Muratpaşa/Antalya' } } } },
    { queryPrediction: { text: { text: 'lise' } } },
  ] } });
  const out = await autocomplete('Cumhuriyet', { key: 'K', fetch: f });
  assert.deepEqual(out, [{ placeId: 'X1', text: 'Cumhuriyet Lisesi', secondary: 'Muratpaşa/Antalya' }]);
  const { url, body } = f.calls[0];
  assert.equal(url, 'https://places.googleapis.com/v1/places:autocomplete');
  assert.deepEqual(body.locationBias, { circle: { center: { latitude: 36.8969, longitude: 30.7133 }, radius: 40000 } });
  assert.deepEqual(body.includedRegionCodes, ['tr']);
  assert.equal(body.languageCode, 'tr');
});

test('serbest adres Antalya ile sınırlanır, zaten yazılıysa eklenmez', async () => {
  const f = fakeFetch({ ok: true, status: 200, body: {} });
  await fetchRoutes({ origin: { address: 'Cumhuriyet Lisesi' }, destination: { address: 'Kaleiçi, ANTALYA' } }, { key: 'K', fetch: f });
  assert.deepEqual(f.calls[0].body.origin, { address: 'Cumhuriyet Lisesi, Antalya' });
  assert.deepEqual(f.calls[0].body.destination, { address: 'Kaleiçi, ANTALYA' });
});

test('geçersiz anahtar (400 API_KEY_INVALID) anahtar mesajı verir', async () => {
  const f = fakeFetch({ ok: false, status: 400, body: { error: { status: 'INVALID_ARGUMENT', message: 'API key not valid. Please pass a valid API key.',
    details: [{ reason: 'API_KEY_INVALID' }] } } });
  await assert.rejects(
    fetchRoutes({ origin: { address: 'a' }, destination: { address: 'b' } }, { key: 'K', fetch: f }),
    { message: 'Google anahtarı çalışmıyor. Ayarları kontrol et.' },
  );
});

test('anahtar hatası kodla ayırt edilebilir', async () => {
  const f = fakeFetch({ ok: false, status: 403, body: {} });
  await assert.rejects(autocomplete('Kaleiçi', { key: 'K', fetch: f }), (e) => e.code === 'key');
});

test('raylı sistem tercihi isteğe eklenir', async () => {
  const f = fakeFetch({ ok: true, status: 200, body: {} });
  await fetchRoutes({ origin: { address: 'a' }, destination: { address: 'b' }, preferRail: true }, { key: 'K', fetch: f });
  assert.deepEqual(f.calls[0].body.transitPreferences, { allowedTravelModes: ['RAIL'] });
  const g = fakeFetch({ ok: true, status: 200, body: {} });
  await fetchRoutes({ origin: { address: 'a' }, destination: { address: 'b' } }, { key: 'K', fetch: g });
  assert.equal('transitPreferences' in g.calls[0].body, false);
});
