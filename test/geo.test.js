import { test } from 'node:test';
import assert from 'node:assert/strict';
import { currentPosition } from '../js/geo.js';

test('konum izni sorusu cevapsız kalırsa arama sonsuza kadar beklemez', async () => {
  const never = { getCurrentPosition() {} };
  await assert.rejects(currentPosition(never, 50), /timeout/);
});

test('konum gelirse enlem/boylam döner', async () => {
  const ok = { getCurrentPosition: (res) => res({ coords: { latitude: 36.9, longitude: 30.7 } }) };
  assert.deepEqual(await currentPosition(ok, 50), { latitude: 36.9, longitude: 30.7 });
});

test('konum yoksa hemen reddeder', async () => {
  await assert.rejects(currentPosition(undefined, 50));
});
