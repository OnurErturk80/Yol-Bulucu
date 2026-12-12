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
