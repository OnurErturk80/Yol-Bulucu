import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { toRoutes, parseDuration, alightText, mergeRoutes, walkNote } from '../js/format.js';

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
  assert.equal(r.arrivalText, '08:40');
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

test('varış saati son yürüyüşü de içerir', () => {
  const [r] = toRoutes(fixture());
  // son durağa 08:38 varış + 100 sn yürüyüş → 08:40 (dakika yukarı)
  assert.equal(r.arrivalText, '08:40');
});

test('arrivalTime yoksa son durak saatine düşer', () => {
  const data = fixture();
  delete data.routes[0].legs[0].steps[4].transitDetails.stopDetails.arrivalTime;
  assert.equal(toRoutes(data)[0].arrivalText, '08:38');
});

test('hat yazı rengi taşınır', () => {
  const [r] = toRoutes(fixture());
  assert.equal(r.steps[1].textColor, '#000000');
  assert.equal(r.steps[3].textColor, null);
});

test('inilecek yer metni durak sayısı yoksa sayı söylemez', () => {
  assert.equal(alightText({ stopCount: 8 }), '8 durak sonra in');
  assert.equal(alightText({ stopCount: 0 }), 'Şu durakta in');
  assert.equal(alightText({}), 'Şu durakta in');
});

const ride = (line, vehicle) => ({ type: 'ride', line, vehicle });
const route = (min, ...rides) => ({ totalMinutes: min, arrivalText: null, steps: rides });

test('normal sonuçlarda tramvay yoksa tramvaylı rota alternatif olarak eklenir', () => {
  const normal = [route(30, ride('KC06', 'Otobüs')), route(35, ride('08', 'Otobüs'))];
  const rail = [route(40, ride('T1', 'Tramvay'))];
  const out = mergeRoutes(normal, rail);
  assert.deepEqual(out.map((r) => r.totalMinutes), [30, 35, 40]);
});

test('normal sonuçlarda zaten tramvay varsa ekleme yapılmaz', () => {
  const normal = [route(30, ride('KC06', 'Otobüs')), route(32, ride('T1', 'Tramvay'))];
  const rail = [route(40, ride('T1', 'Tramvay'))];
  assert.equal(mergeRoutes(normal, rail).length, 2);
});

test('raylı yanıtta tramvay yoksa (sadece otobüs) eklenmez', () => {
  const normal = [route(30, ride('KC06', 'Otobüs'))];
  assert.equal(mergeRoutes(normal, [route(31, ride('KC06', 'Otobüs'))]).length, 1);
  assert.equal(mergeRoutes(normal, []).length, 1);
});

test('normal rota yoksa tramvaylı rota en iyi rota olur', () => {
  const out = mergeRoutes([], [route(40, ride('T1', 'Tramvay'))]);
  assert.equal(out[0].steps[0].line, 'T1');
});

const walk = (minutes, meters) => ({ type: 'walk', minutes, meters, to: 'x' });

test('yürüyüş notu tüm yürüme adımlarını toplar', () => {
  const r = route(30, walk(4, 300), ride('KC06', 'Otobüs'), walk(2, 150));
  assert.deepEqual(walkNote(r), { minutes: 6, heavy: false, text: '🚶 Toplam 6 dk yürüyüş (450 m)' });
});

test('10 dk ve üstü yürüyüşte uyarı verir, km Türkçe yazılır', () => {
  const r = route(40, walk(12, 1000), ride('T1', 'Tramvay'), walk(6, 420));
  assert.deepEqual(walkNote(r), { minutes: 18, heavy: true, text: '⚠️ Çok yürürsün: toplam 18 dk (1,4 km)' });
});

test('hiç yürüyüş yoksa not boş', () => {
  assert.equal(walkNote(route(20, ride('KC06', 'Otobüs'))), null);
});

test('fixture: ilk rota 8 dk yürüyüş', () => {
  const [r] = toRoutes(fixture());
  assert.equal(walkNote(r).text, '🚶 Toplam 8 dk yürüyüş (450 m)');
});
