import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPlaces, savePlace, removePlace } from '../js/places.js';

function fakeStorage(initial = {}) {
  const m = new Map(Object.entries(initial));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
}

test('boş depoda liste boş', () => {
  assert.deepEqual(loadPlaces(fakeStorage()), []);
});

test('bozuk veri boş liste verir', () => {
  assert.deepEqual(loadPlaces(fakeStorage({ 'antalya-ulasim.places': '{bozuk' })), []);
  assert.deepEqual(loadPlaces(fakeStorage({ 'antalya-ulasim.places': '{"a":1}' })), []);
});

test('kaydedilen yer geri okunur', () => {
  const st = fakeStorage();
  const p = savePlace({ label: 'Okul', address: 'Cumhuriyet Lisesi', placeId: 'abc' }, st);
  assert.ok(p.id);
  const list = loadPlaces(st);
  assert.equal(list.length, 1);
  assert.equal(list[0].label, 'Okul');
  assert.equal(list[0].placeId, 'abc');
});

test('yer silinir', () => {
  const st = fakeStorage();
  const a = savePlace({ label: 'Ev', address: 'Lara', placeId: null }, st);
  savePlace({ label: 'Okul', address: 'Muratpaşa', placeId: null }, st);
  removePlace(a.id, st);
  assert.deepEqual(loadPlaces(st).map((p) => p.label), ['Okul']);
});

test('koordinatlı yer kaydedilir', () => {
  const st = fakeStorage();
  savePlace({ label: 'Durak', address: '36.88, 30.7', placeId: null, latLng: { latitude: 36.88, longitude: 30.7 } }, st);
  assert.deepEqual(loadPlaces(st)[0].latLng, { latitude: 36.88, longitude: 30.7 });
});
