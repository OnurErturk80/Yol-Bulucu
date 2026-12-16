import { toRoutes, alightText, mergeRoutes, walkNote } from './format.js';
import { currentPosition } from './geo.js';
import { fetchRoutes, autocomplete, FriendlyError } from './google.js';
import { loadPlaces, savePlace, removePlace } from './places.js';
import { mapsUrl, pointUrl, parseLatLng } from './links.js';

const $ = (id) => document.getElementById(id);
let apiKey = null;
const KEY_STORAGE = 'antalya-ulasim.key';

// Seçilen yerler: { placeId?, address } — kutuya elle yazılırsa sadece address.
const choice = { from: null, to: null, place: null };

const VEHICLE_ICON = { 'Otobüs': '🚌', 'Tramvay': '🚋', 'Tren': '🚆', 'Metro': '🚇', 'Vapur': '⛴️' };
const VEHICLE_DATIVE = { 'Otobüs': 'Otobüse', 'Tramvay': 'Tramvaya', 'Tren': 'Trene', 'Metro': 'Metroya', 'Vapur': 'Vapura' };

/** Küçük DOM yardımcısı: metinler her zaman textContent ile yazılır. */
function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else if (k === 'style') Object.assign(node.style, v);
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v);
  }
  for (const c of children.flat()) if (c != null && c !== false) node.append(c);
  return node;
}

function show(screen) {
  for (const id of ['home', 'result', 'places']) $(id).hidden = id !== screen;
  window.scrollTo(0, 0);
}

// ---------- Adres önerileri ----------
function savedMatches(query) {
  const q = query.trim().toLocaleLowerCase('tr');
  return loadPlaces().filter((p) => !q
    || p.label.toLocaleLowerCase('tr').includes(q)
    || p.address.toLocaleLowerCase('tr').includes(q));
}

const placeChoice = (p) => ({ placeId: p.placeId ?? undefined, latLng: p.latLng ?? undefined, address: p.address });

function attachAutocomplete(input, list, key, { saved = false } = {}) {
  let timer = null;
  let seq = 0;

  const pick = (text, value) => {
    seq++; // seçimden sonra gelen eski öneriler listeyi tekrar açmasın
    input.value = text;
    choice[key] = value;
    list.replaceChildren();
  };

  const render = (googleItems = [], query = input.value) => {
    const mine = saved ? savedMatches(query) : [];
    list.replaceChildren(
      ...mine.map((p) => el('li', {
        class: 'suggestion saved',
        onclick: () => pick(p.label, placeChoice(p)),
      }, `⭐ ${p.label}`, el('small', {}, p.address))),
      ...googleItems.map((it) => el('li', {
        class: 'suggestion',
        onclick: () => pick(it.text, { placeId: it.placeId, address: it.secondary ? `${it.text}, ${it.secondary}` : it.text }),
      }, it.text, it.secondary ? el('small', {}, it.secondary) : null)),
    );
  };

  // Dokununca: içinde ne yazarsa yazsın bütün kayıtlı yerler; yazı da seçilsin ki yazınca değişsin.
  if (saved) input.addEventListener('focus', () => { render([], ''); input.select(); });

  input.addEventListener('input', () => {
    const value = input.value;
    const latLng = parseLatLng(value); // yapıştırılan koordinat ya da Haritalar bağlantısı
    choice[key] = latLng ? { latLng, address: value.trim() } : value.trim() ? { address: value.trim() } : null;
    clearTimeout(timer);
    const mine = ++seq; // her tuşta yeni sıra: eski yanıtlar yok sayılır
    render(); // kayıtlı yerler hemen görünsün
    if (latLng) return; // koordinat için öneri aramaya gerek yok
    timer = setTimeout(async () => {
      let items = [];
      try {
        if (apiKey) items = await autocomplete(value, { key: apiKey });
      } catch (e) {
        if (e instanceof FriendlyError && e.code === 'key') {
          $('home-message').textContent = 'Adres önerileri çalışmıyor — ebeveyn Ayarlar\'ı kontrol etmeli.';
        }
      }
      if (mine !== seq) return; // daha yeni bir arama başladı
      render(items);
    }, 300);
  });
  input.addEventListener('blur', () => setTimeout(() => list.replaceChildren(), 250));
}

// ---------- Saat ----------
function departureTime() {
  const v = $('when').value; // "HH:MM" ya da boş
  if (!v) return undefined;
  const [h, m] = v.split(':').map(Number);
  const d = new Date();
  d.setHours(h, m, 0, 0);
  if (d < new Date(Date.now() - 5 * 60000)) d.setDate(d.getDate() + 1); // geçmiş saat → yarın
  return d;
}

// ---------- Arama ----------
let searching = false;
async function search() {
  if (searching) return; // çift dokunma
  const homeMsg = $('home-message');
  homeMsg.textContent = '';
  if (!apiKey) { homeMsg.textContent = 'Google anahtarı ayarlanmamış. Yerlerimi düzenle → Ayarlar bölümüne yapıştır.'; return; }
  if (!choice.to) { homeMsg.textContent = 'Nereye gideceğini yaz.'; $('to').focus(); return; }

  const go = $('go');
  searching = true;
  go.disabled = true;
  go.textContent = 'Aranıyor…';
  try {
    let origin = choice.from;
    if (!origin) {
      try {
        origin = { latLng: await currentPosition() };
      } catch {
        homeMsg.textContent = 'Konumunu alamadım, başlangıç yerini yaz.';
        $('from').focus();
        return;
      }
    }
    const link = mapsUrl(choice.from?.address ?? null, choice.to.address);
    try {
      const request = { origin, destination: choice.to, departureTime: departureTime() };
      // İki soru birden: en iyi rota + raylı sistemle (tramvay/tren) giden rota.
      const [normal, rail] = await Promise.allSettled([
        fetchRoutes(request, { key: apiKey }),
        fetchRoutes({ ...request, preferRail: true }, { key: apiKey }),
      ]);
      if (normal.status === 'rejected') throw normal.reason;
      const railRoutes = rail.status === 'fulfilled' ? toRoutes(rail.value) : [];
      renderResult(mergeRoutes(toRoutes(normal.value), railRoutes), link);
    } catch (e) {
      renderResult([], link, e instanceof FriendlyError ? e.message : 'Bir sorun oldu, birazdan tekrar dene.');
    }
  } finally {
    searching = false;
    go.disabled = false;
    go.textContent = 'Yol tarifi';
  }
}

// ---------- Sonuç ekranı ----------
function stepItem(step) {
  if (step.type === 'walk') {
    return el('li', { class: 'step walk' },
      el('div', { class: 'main' }, `🚶 ${step.minutes} dk yürü`),
      el('div', { class: 'sub' }, `→ ${step.to}` + (step.meters ? ` (${step.meters} m)` : '')));
  }
  const badgeStyle = {};
  if (step.color) badgeStyle.background = step.color;
  if (step.textColor) badgeStyle.color = step.textColor;
  return el('li', { class: 'step ride' },
    el('div', { class: 'main' },
      el('span', { class: 'badge', style: badgeStyle }, step.line),
      el('strong', {}, `${VEHICLE_ICON[step.vehicle] ?? '🚍'} ${VEHICLE_DATIVE[step.vehicle] ?? step.vehicle} bin`),
      step.departText ? ` · Kalkış ${step.departText}` : ''),
    step.fromStop ? el('div', { class: 'sub' }, `Bineceğin durak: ${step.fromStop}` + (step.headsign ? ` (${step.headsign} yönü)` : '')) : null,
    el('div', { class: 'main' }, el('strong', {}, `🔔 ${alightText(step)}`), step.toStop ? ` → ${step.toStop}` : ''),
    step.fromLatLng ? el('a', { href: pointUrl(step.fromLatLng), target: '_blank', rel: 'noopener' }, '🗺 Durağı haritada göster') : null);
}

function summaryText(route) {
  return `${route.totalMinutes} dk` + (route.arrivalText ? ` · varış ${route.arrivalText}` : '');
}

function renderResult(routes, link, errorMessage) {
  const [best, ...others] = routes;
  $('maps-link').href = link;
  $('summary').textContent = best ? summaryText(best) : '';
  const note = best ? walkNote(best) : null;
  $('walk-note').textContent = note?.text ?? '';
  $('walk-note').classList.toggle('heavy', !!note?.heavy);
  $('message').textContent = errorMessage
    ?? (best ? '' : 'Bu yolculuk için rota bulunamadı. Google Haritalar\'da deneyebilirsin.');
  $('best').replaceChildren(...(best ? best.steps.map(stepItem) : []));

  const alts = others.map((r) => {
    const lines = r.steps.filter((s) => s.type === 'ride')
      .map((s) => `${VEHICLE_ICON[s.vehicle] ?? '🚍'} ${s.line}`).join(' → ') || '🚶 Yürüyerek';
    const detail = el('ol', { class: 'steps alt-steps', hidden: '' }, r.steps.map(stepItem));
    return el('div', {},
      el('button', { class: 'alt-route', onclick: () => { detail.hidden = !detail.hidden; } },
        el('strong', {}, summaryText(r)), ` · ${lines}`,
        walkNote(r) ? el('div', { class: `walk-note${walkNote(r).heavy ? ' heavy' : ''}` }, walkNote(r).text) : null),
      detail);
  });
  $('alternatives').replaceChildren(...(alts.length ? [el('h3', { class: 'alt-title' }, 'Diğer seçenekler'), ...alts] : []));
  show('result');
}

// ---------- Kayıtlı yerler ----------
function renderSaved() {
  const places = loadPlaces();
  $('saved-list').replaceChildren(...places.map((p) => el('button', {
    class: 'saved-place',
    onclick: () => {
      $('to').value = p.label;
      choice.to = placeChoice(p);
      search();
    },
  }, p.label)));
  $('places-list').replaceChildren(...places.map((p) => el('li', {},
    el('div', {}, el('strong', {}, p.label), el('small', {}, p.address)),
    el('button', { class: 'remove', onclick: () => { removePlace(p.id); renderSaved(); } }, 'Sil'))));
  if (!places.length) $('places-list').replaceChildren(el('li', {}, 'Henüz kayıtlı yer yok.'));
}

function setup() {
  attachAutocomplete($('from'), $('from-suggestions'), 'from', { saved: true });
  attachAutocomplete($('to'), $('to-suggestions'), 'to', { saved: true });
  $('swap').addEventListener('click', () => {
    [$('from').value, $('to').value] = [$('to').value, $('from').value];
    [choice.from, choice.to] = [choice.to, choice.from];
  });
  attachAutocomplete($('place-address'), $('place-suggestions'), 'place');
  $('go').addEventListener('click', search);
  $('back').addEventListener('click', () => show('home'));
  $('open-places').addEventListener('click', () => show('places'));
  $('places-back').addEventListener('click', () => { renderSaved(); show('home'); });
  $('place-here').addEventListener('click', async () => {
    const status = $('place-here-status');
    status.textContent = 'Konum alınıyor…';
    try {
      const latLng = await currentPosition();
      const text = `${latLng.latitude.toFixed(5)}, ${latLng.longitude.toFixed(5)}`;
      $('place-address').value = text;
      choice.place = { latLng, address: text };
      status.textContent = 'Bulunduğun nokta alındı ✓';
    } catch {
      status.textContent = 'Konumunu alamadım. Konum iznini kontrol et.';
    }
  });
  $('place-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const label = $('place-label').value.trim();
    const place = choice.place ?? ($('place-address').value.trim() ? { address: $('place-address').value.trim() } : null);
    if (!label || !place) return;
    savePlace({ label, address: place.address, placeId: place.placeId ?? null, latLng: place.latLng ?? null });
    $('place-form').reset();
    choice.place = null;
    renderSaved();
  });
  $('api-key-save').addEventListener('click', () => {
    const value = $('api-key').value.trim();
    if (value) localStorage.setItem(KEY_STORAGE, value); else localStorage.removeItem(KEY_STORAGE);
    apiKey = value || null;
    $('home-message').textContent = '';
    $('api-key-status').textContent = value ? 'Kaydedildi ✓' : 'Silindi.';
  });
  renderSaved();
}

setup();
// Anahtar: önce uygulamada girilen, yoksa js/config.js.
apiKey = localStorage.getItem(KEY_STORAGE);
if (!apiKey) {
  try { ({ GOOGLE_API_KEY: apiKey } = await import('./config.js')); } catch { apiKey = null; }
}
$('api-key').value = localStorage.getItem(KEY_STORAGE) ?? '';
if (!apiKey) $('home-message').textContent = 'Google anahtarı ayarlanmamış. Yerlerimi düzenle → Ayarlar bölümüne yapıştır.';

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
