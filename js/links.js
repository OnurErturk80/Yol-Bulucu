// Yedek: Google Haritalar'ı toplu taşıma tarifiyle açan bağlantılar.
export function mapsUrl(origin, destination) {
  let url = 'https://www.google.com/maps/dir/?api=1&travelmode=transit';
  if (origin) url += `&origin=${encodeURIComponent(origin)}`;
  return url + `&destination=${encodeURIComponent(destination)}`;
}

export function pointUrl({ latitude, longitude }) {
  return `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;
}
