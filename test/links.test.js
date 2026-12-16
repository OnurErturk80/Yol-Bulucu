import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mapsUrl } from '../js/links.js';

test('başlangıç yoksa origin eklenmez', () => {
  const url = mapsUrl(null, 'Muratpaşa Lisesi');
  assert.ok(url.startsWith('https://www.google.com/maps/dir/?api=1&travelmode=transit'));
  assert.ok(!url.includes('origin='));
  assert.ok(url.includes('destination=Muratpa%C5%9Fa%20Lisesi'));
});

test('başlangıç varsa origin eklenir', () => {
  const url = mapsUrl('Lara', 'Kaleiçi');
  assert.ok(url.includes('origin=Lara'));
  assert.ok(url.includes('destination=Kalei%C3%A7i'));
});

test('durak konumu bağlantısı', async () => {
  const { pointUrl } = await import('../js/links.js');
  assert.equal(pointUrl({ latitude: 36.88, longitude: 30.7 }), 'https://www.google.com/maps/search/?api=1&query=36.88,30.7');
});

test('koordinat metinden ve Google Haritalar bağlantısından okunur', async () => {
  const { parseLatLng } = await import('../js/links.js');
  assert.deepEqual(parseLatLng('36.8841, 30.7056'), { latitude: 36.8841, longitude: 30.7056 });
  assert.deepEqual(parseLatLng('36.8841,30.7056'), { latitude: 36.8841, longitude: 30.7056 });
  assert.deepEqual(parseLatLng('https://www.google.com/maps/place/X/@36.8841,30.7056,17z'), { latitude: 36.8841, longitude: 30.7056 });
  assert.deepEqual(parseLatLng('https://maps.google.com/?q=36.8841,30.7056'), { latitude: 36.8841, longitude: 30.7056 });
  assert.equal(parseLatLng('Kaleiçi'), null);
  assert.equal(parseLatLng('Atatürk Cd. 12, 07100'), null);
  assert.equal(parseLatLng('136.1, 30.7'), null);
});
