import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { toRoutes, parseDuration } from '../js/format.js';

const fixture = () => JSON.parse(readFileSync(new URL('./fixtures/route-two-buses.json', import.meta.url)));

test('boş yanıt boş liste döner', () => {
  assert.deepEqual(toRoutes({}), []);
});

test('art arda yürüme adımları birleşir', () => {
  const [r] = toRoutes(fixture());
  assert.deepEqual(r.steps.map(s => s.type), ['walk', 'ride', 'walk', 'ride', 'walk']);
  assert.equal(r.steps[0].minutes, 5); // 250s -> 5 dk
  assert.equal(r.steps[0].meters, 310);
  assert.equal(r.steps[0].to, 'Meltem Durağı');
});

test('son yürüme varış noktasına gider', () => {
  const [r] = toRoutes(fixture());
  assert.equal(r.steps.at(-1).to, 'Varış noktası');
});

test('binme adımı hat, durak ve saat bilgisi taşır', () => {
  const [r] = toRoutes(fixture());
  const ride = r.steps[1];
  assert.equal(ride.line, 'KC06');
  assert.equal(ride.vehicle, 'Otobüs');
  assert.equal(ride.color, '#e30613');
  assert.equal(ride.headsign, 'Kepez');
  assert.equal(ride.fromStop, 'Meltem Durağı');
  assert.equal(ride.toStop, 'Kalekapısı');
  assert.equal(ride.stopCount, 8);
  assert.equal(ride.departText, '08:12');
  assert.equal(ride.arriveText, '08:27');
  assert.deepEqual(ride.fromLatLng, { latitude: 36.88, longitude: 30.70 });
});

test('toplam süre ve varış saati', () => {
  const [r] = toRoutes(fixture());
  assert.equal(r.totalMinutes, 30);
  assert.equal(r.arrivalText, '08:38');
});

test('nameShort yoksa hat adına, o da yoksa araç adına düşer', () => {
  const data = fixture();
  const [r] = toRoutes(data);
  assert.equal(r.steps[3].line, '08 Lara Hattı');
  const t = data.routes[0].legs[0].steps[4].transitDetails.transitLine;
  delete t.name;
  assert.equal(toRoutes(data)[0].steps[3].line, 'Otobüs');
});

test('tramvay Türkçe adlandırılır', () => {
  const data = fixture();
  data.routes[0].legs[0].steps[2].transitDetails.transitLine.vehicle = { name: { text: 'Tram' }, type: 'TRAM' };
  assert.equal(toRoutes(data)[0].steps[1].vehicle, 'Tramvay');
});

test('rota sayısı en fazla 3', () => {
  const data = fixture();
  data.routes = Array(5).fill(data.routes[0]);
  assert.equal(toRoutes(data).length, 3);
});

test('parseDuration dakikaya yukarı yuvarlar, en az 1', () => {
  assert.equal(parseDuration('30s'), 1);
  assert.equal(parseDuration('301s'), 6);
  assert.equal(parseDuration(undefined), 0);
});
