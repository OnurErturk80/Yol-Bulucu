// Yedek: Google Haritalar'ı toplu taşıma tarifiyle açan bağlantılar.
export function mapsUrl(origin, destination) {
  let url = 'https://www.google.com/maps/dir/?api=1&travelmode=transit';
  if (origin) url += `&origin=${encodeURIComponent(origin)}`;
  return url + `&destination=${encodeURIComponent(destination)}`;
}

export function pointUrl({ latitude, longitude }) {
  return `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;
}

/** "36.88, 30.70", "…/@36.88,30.70,17z" ya da "?q=36.88,30.70" → { latitude, longitude }; değilse null. */
export function parseLatLng(text) {
  const t = (text ?? '').trim();
  const m = t.match(/@(-?\d+\.\d+),\s*(-?\d+\.\d+)/)
    || t.match(/[?&](?:q|query)=(-?\d+\.\d+),\s*(-?\d+\.\d+)/)
    || t.match(/^(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)$/);
  if (!m) return null;
  const latitude = Number(m[1]);
  const longitude = Number(m[2]);
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  return { latitude, longitude };
}
