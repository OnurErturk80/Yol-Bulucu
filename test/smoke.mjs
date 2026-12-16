// Arayüz duman testi: node test/smoke.mjs
// Google istekleri ve config.js taklit edilir; gerçek anahtar gerekmez.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const root = new URL('..', import.meta.url).pathname;
const fixture = readFileSync(new URL('./fixtures/route-two-buses.json', import.meta.url), 'utf8');
const PORT = 8765;
const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: root, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));

const browser = await chromium.launch();
let failed = false;

async function newPage({ geo = true, routes = fixture, config = true, placesStatus = 200, routesStatus = 200 } = {}) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    locale: 'tr-TR',
    ...(geo ? { geolocation: { latitude: 36.88, longitude: 30.70 }, permissions: ['geolocation'] } : {}),
  });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/js/config.js', (r) => config
    ? r.fulfill({ contentType: 'text/javascript', body: "export const GOOGLE_API_KEY = 'TEST';" })
    : r.fulfill({ status: 404, body: '' }));
  page.keys = [];
  await page.route('https://places.googleapis.com/**', (r) => r.fulfill({ status: placesStatus, contentType: 'application/json', body: JSON.stringify({ suggestions: [
    { placePrediction: { placeId: 'OKUL', text: { text: 'Cumhuriyet Lisesi' }, structuredFormat: { mainText: { text: 'Cumhuriyet Lisesi' }, secondaryText: { text: 'Muratpaşa/Antalya' } } } },
  ] }) }));
  page.requests = [];
  await page.route('https://routes.googleapis.com/**', (r) => { page.requests.push(JSON.parse(r.request().postData())); page.keys.push(r.request().headers()['x-goog-api-key']); r.fulfill({ status: routesStatus, contentType: 'application/json', body: routes }); });
  await page.goto(`http://127.0.0.1:${PORT}/index.html`);
  return { page, errors, context };
}

async function check(name, fn) {
  try { await fn(); console.log('ok -', name); }
  catch (e) { failed = true; console.log('not ok -', name, '\n  ', e.message); }
}

await check('adres seç, tarif al, adımlar görünsün', async () => {
  const { page, errors } = await newPage();
  await page.fill('#to', 'Cumhuriyet');
  await page.click('.suggestion >> text=Cumhuriyet Lisesi');
  await page.click('#go');
  await page.waitForSelector('#result:not([hidden]) .step');
  assert.equal(await page.locator('#best .step').count(), 5);
  assert.match(await page.locator('#best .ride').first().innerText(), /KC06/);
  assert.match(await page.locator('#best .ride').first().innerText(), /8 durak sonra/);
  assert.match(await page.locator('#summary').innerText(), /30 dk/);
  assert.match(await page.locator('#walk-note').innerText(), /Toplam 8 dk yürüyüş/);
  assert.deepEqual(page.requests[0].destination, { placeId: 'OKUL' });
  assert.ok(page.requests[0].origin.location, 'konumdan başlamalı');
  assert.ok(await page.locator('#maps-link').isVisible());
  await page.screenshot({ path: `${root}test/screen-result.png`, fullPage: true });
  assert.deepEqual(errors, []);
});

await check('kayıtlı yer düğmesi tek dokunuşla arar', async () => {
  const { page } = await newPage();
  await page.click('#open-places');
  await page.fill('#place-label', 'Okul');
  await page.fill('#place-address', 'Cumhuriyet');
  await page.click('#place-form .suggestion >> text=Cumhuriyet Lisesi');
  await page.click('#place-save');
  await page.click('#places-back');
  await page.screenshot({ path: `${root}test/screen-home.png`, fullPage: true });
  await page.click('.saved-place >> text=Okul');
  await page.waitForSelector('#result:not([hidden]) .step');
  assert.deepEqual(page.requests[0].destination, { placeId: 'OKUL' });
});

await check('rota yoksa anlaşılır mesaj ve Haritalar bağlantısı', async () => {
  const { page } = await newPage({ routes: '{}' });
  await page.fill('#to', 'Uzak bir yer');
  await page.click('#go');
  await page.waitForSelector('#result:not([hidden])');
  assert.match(await page.locator('#message').innerText(), /rota bulunamadı/i);
  assert.ok(await page.locator('#maps-link').isVisible());
});

await check('geçersiz anahtar sonuç ekranında anahtar mesajı ve Haritalar bağlantısı gösterir', async () => {
  const { page } = await newPage({ routesStatus: 400, routes: JSON.stringify({ error: { message: 'API key not valid.', details: [{ reason: 'API_KEY_INVALID' }] } }) });
  await page.fill('#to', 'Kaleiçi');
  await page.click('#go');
  await page.waitForSelector('#result:not([hidden])');
  assert.match(await page.locator('#message').innerText(), /anahtarı çalışmıyor/);
  assert.ok(await page.locator('#maps-link').isVisible());
});

await check('adres önerileri anahtar yüzünden çalışmazsa ipucu çıkar', async () => {
  const { page } = await newPage({ placesStatus: 403 });
  await page.fill('#to', 'Kaleiçi');
  await page.waitForSelector('#home-message:not(:empty)');
  assert.match(await page.locator('#home-message').innerText(), /Adres önerileri çalışmıyor/);
});

await check('konum izni yoksa başlangıç yazması istenir', async () => {
  const { page } = await newPage({ geo: false });
  await page.fill('#to', 'Kaleiçi');
  await page.click('#go');
  await page.waitForSelector('#home-message:not(:empty)');
  assert.match(await page.locator('#home-message').innerText(), /Konumunu alamadım/);
  assert.equal(page.requests.length, 0);
});

await check('anahtar uygulama içinden girilir ve hatırlanır', async () => {
  const { page } = await newPage({ config: false });
  assert.match(await page.locator('#home-message').innerText(), /anahtar/i);
  await page.click('#open-places');
  await page.click('#settings summary');
  await page.fill('#api-key', 'ELLE-GIRILEN');
  await page.click('#api-key-save');
  await page.reload();
  assert.equal(await page.locator('#home-message').innerText(), '');
  await page.fill('#to', 'Kaleiçi');
  await page.click('#go');
  await page.waitForSelector('#result:not([hidden]) .step');
  assert.equal(page.keys[0], 'ELLE-GIRILEN');
});

await check('uygulama telefona kurulabilir (manifest + service worker)', async () => {
  const { page } = await newPage();
  const manifest = await page.evaluate(async () => {
    const href = document.querySelector('link[rel=manifest]')?.href;
    return href ? (await fetch(href)).json() : null;
  });
  assert.equal(manifest?.name, 'Antalya Ulaşım');
  assert.equal(manifest?.display, 'standalone');
  assert.ok(manifest.icons.some((i) => i.sizes === '512x512'));
  const sw = await page.evaluate(() => navigator.serviceWorker.ready.then((r) => !!r.active));
  assert.ok(sw);
});

async function addPlace(page, label, search, pick) {
  await page.click('#open-places');
  await page.fill('#place-label', label);
  await page.fill('#place-address', search);
  await page.click(`#place-form .suggestion >> text=${pick}`);
  await page.click('#place-save');
  await page.click('#places-back');
}

await check('kayıtlı yer "Nereden" kutusunda seçilebilir', async () => {
  const { page } = await newPage({ geo: false });
  await addPlace(page, 'Okul', 'Cumhuriyet', 'Cumhuriyet Lisesi');
  await page.click('#from');
  await page.click('#from-suggestions .suggestion >> text=Okul');
  assert.equal(await page.inputValue('#from'), 'Okul');
  await page.fill('#to', 'Kaleiçi');
  await page.click('#go');
  await page.waitForSelector('#result:not([hidden]) .step');
  assert.deepEqual(page.requests[0].origin, { placeId: 'OKUL' });
});

await check('yazınca kayıtlı yerler süzülür', async () => {
  const { page } = await newPage();
  await addPlace(page, 'Okul', 'Cumhuriyet', 'Cumhuriyet Lisesi');
  await page.fill('#to', 'Ok');
  const items = await page.locator('#to-suggestions .suggestion').allInnerTexts();
  assert.ok(items.some((t) => t.includes('Okul')));
  await page.fill('#to', 'Zz');
  assert.equal(await page.locator('#to-suggestions .suggestion >> text=Okul').count(), 0);
});

await check('tramvaylı rota diğer seçeneklerde görünür', async () => {
  const railFixture = JSON.parse(fixture);
  const td = railFixture.routes[0].legs[0].steps[2].transitDetails;
  td.transitLine = { name: 'Fatih - Meydan', nameShort: 'T1', vehicle: { type: 'LIGHT_RAIL', name: { text: 'Tramvay' } } };
  railFixture.routes[0].legs[0].steps.splice(3, 2);
  const { page } = await newPage();
  await page.unroute('https://routes.googleapis.com/**');
  await page.route('https://routes.googleapis.com/**', (r) => {
    const body = JSON.parse(r.request().postData());
    r.fulfill({ contentType: 'application/json', body: body.transitPreferences ? JSON.stringify(railFixture) : fixture });
  });
  await page.fill('#to', 'Kaleiçi');
  await page.click('#go');
  await page.waitForSelector('#result:not([hidden]) .step');
  const alts = await page.locator('.alt-route').allInnerTexts();
  assert.ok(alts.some((t) => t.includes('🚋') && t.includes('T1')), alts.join(' | '));
  assert.ok(alts.every((t) => /yürü/.test(t)), 'her seçenekte yürüyüş bilgisi olmalı: ' + alts.join(' | '));
});

await check('Nereye dolu olsa da dokununca tüm kayıtlı yerler çıkar', async () => {
  const { page } = await newPage();
  await addPlace(page, 'Okul', 'Cumhuriyet', 'Cumhuriyet Lisesi');
  await page.fill('#to', 'Kaleiçi');
  await page.click('#from');
  await page.click('#to');
  assert.equal(await page.locator('#to-suggestions .suggestion >> text=Okul').count(), 1);
});

await check('koordinat yapıştırılarak yer kaydedilir ve rota o noktaya çıkar', async () => {
  const { page } = await newPage();
  await page.click('#open-places');
  await page.fill('#place-label', 'Okul (tramvay)');
  await page.fill('#place-address', '36.8841, 30.7056');
  await page.click('#place-save');
  await page.click('#places-back');
  await page.click('.saved-place >> text=Okul (tramvay)');
  await page.waitForSelector('#result:not([hidden]) .step');
  assert.deepEqual(page.requests[0].destination, { location: { latLng: { latitude: 36.8841, longitude: 30.7056 } } });
});

await check('"Şu an buradayım" ile bulunulan nokta kaydedilir', async () => {
  const { page } = await newPage();
  await page.click('#open-places');
  await page.fill('#place-label', 'Durak');
  await page.click('#place-here');
  await page.waitForFunction(() => document.querySelector('#place-address').value.includes('36.88'));
  await page.click('#place-save');
  await page.click('#places-back');
  await page.click('.saved-place >> text=Durak');
  await page.waitForSelector('#result:not([hidden]) .step');
  assert.deepEqual(page.requests[0].destination, { location: { latLng: { latitude: 36.88, longitude: 30.7 } } });
});

await check('⇅ düğmesi Nereden ile Nereye\'yi değiştirir', async () => {
  const { page } = await newPage();
  await page.fill('#from', 'Lara');
  await page.fill('#to', 'Kaleiçi');
  await page.click('#swap');
  assert.equal(await page.inputValue('#from'), 'Kaleiçi');
  assert.equal(await page.inputValue('#to'), 'Lara');
  await page.click('#go');
  await page.waitForSelector('#result:not([hidden]) .step');
  assert.deepEqual(page.requests[0].origin, { address: 'Kaleiçi, Antalya' });
  assert.deepEqual(page.requests[0].destination, { address: 'Lara, Antalya' });
});

await browser.close();
server.kill();
console.log(failed ? 'SMOKE FAIL' : 'SMOKE PASS');
process.exit(failed ? 1 : 0);
