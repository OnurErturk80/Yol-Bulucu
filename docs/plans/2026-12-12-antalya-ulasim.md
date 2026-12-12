# Antalya Ulaşım Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Telefon için sade, Türkçe bir toplu taşıma yol tarifi web uygulaması (Antalya).

**Architecture:** Derleme adımı olmayan statik site (HTML + ES modülleri). Rota verisi
tarayıcıdan doğrudan Google Routes API `computeRoutes` (TRANSIT), adres önerisi Places API (New)
`places:autocomplete`. Saf mantık (`format.js`, `places.js`, `links.js`) `node --test` ile test edilir;
UI (`app.js`) Playwright ile elle/duman testi.

**Tech Stack:** Vanilla JS (ES2022 modülleri), CSS, PWA manifest + service worker, Node 20+ `node:test`, Playwright (duman testi).

**Spec:** `docs/2026-12-12-antalya-ulasim-design.md`

## Global Constraints
- Tüm arayüz metni Türkçe. `languageCode: "tr"`, `regionCode: "TR"`.
- API anahtarı yalnızca `js/config.js` içinde (`export const GOOGLE_API_KEY`); repo'ya örnek dosya `js/config.example.js` girer, gerçek `config.js` `.gitignore`'da.
- Routes endpoint: `https://routes.googleapis.com/directions/v2:computeRoutes`, başlıklar `X-Goog-Api-Key`, `X-Goog-FieldMask`.
- Field mask: `routes.duration,routes.localizedValues,routes.legs.steps.travelMode,routes.legs.steps.staticDuration,routes.legs.steps.distanceMeters,routes.legs.steps.startLocation,routes.legs.steps.transitDetails`
- Places endpoint: `https://places.googleapis.com/v1/places:autocomplete`, Antalya merkezli bias: `{circle:{center:{latitude:36.8969,longitude:30.7133},radius:40000}}`, `includedRegionCodes:["tr"]`.
- Sonuç ekranı: en iyi rota büyük, en fazla 2 alternatif küçük.
- Kapsam dışı: canlı takip, AntalyaKart, hesap/giriş.

## Review Focus
1. Google boş yanıt `{}` döner (rota yok) → "Bu yolculuk için rota bulunamadı" + "Google Haritalar'da aç" düğmesi. (Task 1 `toRoutes({})` testi, Task 4 UI)
2. Art arda gelen yürüme adımları tek adımda birleşmeli (Google tek yürüyüşü çok parçaya böler). (Task 1 testi)
3. Hat kısa adı yok (`nameShort` eksik, tramvaylarda olabilir) → `name`'e düş, o da yoksa araç türü adı. (Task 1 testi)
4. API hatası / internet yok / anahtar reddi (403) → kullanıcı dostu Türkçe mesaj + Haritalar bağlantısı; ham hata gösterilmez. (Task 3 testi)
5. Konum izni reddedilir → "Nereden" kutusu boş kalır, "Konumunu alamadım, başlangıç yerini yaz" mesajı. (Task 4 duman testi)

---

### Task 1: Rota sadeleştirme (`format.js`)

**Files:**
- Create: `js/format.js`, `test/format.test.js`, `test/fixtures/route-two-buses.json`, `package.json` (`"type":"module"`, `"test":"node --test"`), `.gitignore`

**Interfaces:**
- Produces:
  - `toRoutes(apiResponse: object) -> SimpleRoute[]` (en fazla 3, Google sırasıyla)
  - `SimpleRoute = { totalMinutes: number, arrivalText: string|null, steps: Step[] }`
  - `Step = { type:'walk', minutes:number, meters:number, to:string } | { type:'ride', line:string, vehicle:string, color:string|null, headsign:string, fromStop:string, toStop:string, departText:string, arriveText:string, stopCount:number, fromLatLng:{latitude,longitude} }`
  - `parseDuration("300s") -> 5` (dakika, yukarı yuvarla, en az 1)

- [ ] **Step 1: Write failing tests** (`test/format.test.js`)
  - `toRoutes({})` → `[]`
  - fixture (Yürü, Yürü, Otobüs KC06, Yürü, Otobüs 08, Yürü): ilk rotanın `steps.map(s=>s.type)` → `['walk','ride','walk','ride','walk']`; ilk walk `minutes` iki parçanın toplamı, `to` = ilk ride'ın `fromStop`.
  - son walk `to === 'Varış noktası'`.
  - ride: `line==='KC06'`, `stopCount===8`, `departText==='08:12'`.
  - `nameShort` yokken `line === transitLine.name`; ikisi de yoksa `vehicle.name.text`.
  - `parseDuration('30s')===1`, `parseDuration('301s')===6`.
  - 5 rotalı yanıt → uzunluk 3.
- [ ] **Step 2:** `npm test` → FAIL (modül yok)
- [ ] **Step 3:** `js/format.js`'i yaz. `vehicle` Türkçe: `BUS→'Otobüs'`, `TRAM/LIGHT_RAIL→'Tramvay'`, `RAIL/HEAVY_RAIL/COMMUTER_TRAIN→'Tren'`, diğer → `vehicle.name.text`. `arrivalText` son ride'ın `arriveText` (yoksa null).
- [ ] **Step 4:** `npm test` → PASS
- [ ] **Step 5:** Commit `feat: rota yanıtını sade adımlara çevir`

### Task 2: Kayıtlı yerler ve bağlantılar (`places.js`, `links.js`)

**Files:**
- Create: `js/places.js`, `js/links.js`, `test/places.test.js`, `test/links.test.js`

**Interfaces:**
- Produces:
  - `Place = { id:string, label:string, address:string, placeId:string|null }`
  - `loadPlaces(storage=localStorage) -> Place[]`; `savePlace(place: Omit<Place,'id'>, storage) -> Place`; `removePlace(id, storage) -> void`. Anahtar: `'antalya-ulasim.places'`.
  - `mapsUrl(origin: string|null, destination: string) -> string` → `https://www.google.com/maps/dir/?api=1&travelmode=transit&destination=...` (+ `&origin=...` varsa), `encodeURIComponent`.

- [ ] **Step 1: Write failing tests:** sahte storage (`{getItem,setItem}` Map tabanlı); boş → `[]`; bozuk JSON → `[]`; kaydet→yükle aynı label; sil; `mapsUrl(null,'Muratpaşa Lisesi')` `origin=` içermez ve `destination=Muratpa%C5%9Fa%20Lisesi` içerir.
- [ ] **Step 2:** `npm test` → FAIL
- [ ] **Step 3:** Uygula (`id` = `crypto.randomUUID()`).
- [ ] **Step 4:** `npm test` → PASS
- [ ] **Step 5:** Commit `feat: kayıtlı yerler ve Google Haritalar bağlantısı`

### Task 3: Google istemcisi (`google.js`)

**Files:**
- Create: `js/google.js`, `js/config.example.js`, `test/google.test.js`

**Interfaces:**
- Consumes: `GOOGLE_API_KEY` from `js/config.js`
- Produces:
  - `Endpoint = { address?:string, placeId?:string, latLng?:{latitude,longitude} }`
  - `fetchRoutes({origin:Endpoint, destination:Endpoint, departureTime?:Date}, {key, fetch=globalThis.fetch}) -> Promise<object>` (ham yanıt; Task 1'e verilir)
  - `autocomplete(input:string, {key, fetch}) -> Promise<{placeId:string, text:string}[]>` (input < 3 karakter → `[]`, istek atılmaz)
  - Hata: `class FriendlyError extends Error` — mesajlar: ağ hatası → `'İnternet bağlantısı yok gibi görünüyor.'`; 403 → `'Google anahtarı çalışmıyor. Ayarları kontrol et.'`; diğer → `'Rota alınamadı, birazdan tekrar dene.'`

- [ ] **Step 1: Write failing tests** (sahte `fetch`): istek gövdesi `travelMode==='TRANSIT'`, `computeAlternativeRoutes===true`, `languageCode==='tr'`; başlıkta field mask Global Constraints'teki tam değer; `latLng` → `{location:{latLng}}`, `placeId` → `{placeId}`, `address` → `{address}`; `departureTime` ISO; 403 → `FriendlyError` belirtilen metin; `fetch` reject → ağ mesajı; autocomplete `'ab'` → fetch çağrılmaz; yanıt `suggestions[].placePrediction` → `{placeId, text: text.text}`.
- [ ] **Step 2:** `npm test` → FAIL
- [ ] **Step 3:** Uygula.
- [ ] **Step 4:** `npm test` → PASS
- [ ] **Step 5:** Commit `feat: Google Routes ve Places istemcisi`

### Task 4: Arayüz (`index.html`, `style.css`, `app.js`)

**Files:**
- Create: `index.html`, `css/style.css`, `js/app.js`, `test/smoke.mjs` (Playwright, `fetch` ve konum taklitli)

**Interfaces:**
- Consumes: Task 1–3'ün tüm dışa aktarımları.

Ekranlar (tek sayfa, `hidden` ile geçiş):
- **Ana:** "Nereden" (varsayılan "📍 Konumum"; izin reddi → Review Focus 5), "Nereye" (öneri listesi, 300 ms debounce), "Ne zaman" (Şimdi / saat seç), büyük "Yol tarifi" düğmesi, altında kayıtlı yer düğmeleri (dokunca hedef olur ve hemen arar), "⚙ Yerlerim".
- **Sonuç:** üstte `X dk · varış HH:MM`; adımlar numaralı büyük kartlar: walk → `🚶 N dk yürü → {to}`; ride → renkli hat rozeti `{line}` + `{vehicle}'e bin ({headsign} yönü) · {departText}`, ikinci satır `{stopCount} durak sonra {toStop}'da in`; ride kartında "Haritada göster" (`https://www.google.com/maps/search/?api=1&query=lat,lng`). Altta "Diğer seçenekler" (2 küçük özet: süre + hat listesi; dokununca büyür). Her zaman en altta "Google Haritalar'da aç". Boş/hata → Review Focus 1/4.
- **Yerlerim:** liste + sil; ekle formu (ad + adres önerisi).
- Stil: min. 18px gövde, 48px dokunma hedefi, yüksek kontrast, tek sütun, açık tema.

- [ ] **Step 1:** `test/smoke.mjs` yaz: Task 1 fixture'ı döndüren sahte fetch ile "Nereye"ye yaz, öneri seç, tarif al → `.step` sayısı 5, ilk ride kartı "KC06" içerir; boş yanıtta "rota bulunamadı" metni; konum reddinde uyarı metni. 390×844 ekran görüntüsü al.
- [ ] **Step 2:** `node test/smoke.mjs` → FAIL
- [ ] **Step 3:** Arayüzü uygula.
- [ ] **Step 4:** `node test/smoke.mjs` → PASS; ekran görüntüsüne bak (kalabalık değil, okunaklı).
- [ ] **Step 5:** Commit `feat: sade arayüz`

### Task 5: Telefona kurulum ve anahtar rehberi

**Files:**
- Create: `manifest.webmanifest`, `sw.js` (yalnızca statik dosyaları önbellekler; Google isteklerini önbelleğe almaz), `icons/icon-192.png`, `icons/icon-512.png`, `KURULUM.md`

- [ ] **Step 1:** Manifest (`name:"Antalya Ulaşım"`, `display:"standalone"`, `lang:"tr"`) ve SW'yi ekle, `index.html`'e bağla.
- [ ] **Step 2:** `KURULUM.md` (Türkçe, ebeveyn için): Google Cloud proje → faturalandırma → "Routes API" ve "Places API (New)" etkinleştir → API anahtarı oluştur → **HTTP yönlendiren** kısıtı (uygulama adresi) + **API kısıtı** (yalnız bu iki API) → `js/config.js`'e yapıştır → GitHub Pages ile yayınla → telefonda "Ana ekrana ekle".
- [ ] **Step 3:** Duman testi tekrar → PASS; Lighthouse yerine Playwright ile manifest'in yüklendiğini doğrula.
- [ ] **Step 4:** Commit `feat: PWA ve kurulum rehberi`
