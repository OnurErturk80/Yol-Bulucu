// Kayıtlı yerler (Ev, Okul…) telefonun kendi hafızasında saklanır.
const KEY = 'antalya-ulasim.places';

export function loadPlaces(storage = globalThis.localStorage) {
  try {
    const list = JSON.parse(storage.getItem(KEY) ?? '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function write(list, storage) {
  storage.setItem(KEY, JSON.stringify(list));
}

export function savePlace(place, storage = globalThis.localStorage) {
  const saved = {
    id: crypto.randomUUID(), label: place.label, address: place.address,
    placeId: place.placeId ?? null, latLng: place.latLng ?? null,
  };
  write([...loadPlaces(storage), saved], storage);
  return saved;
}

export function removePlace(id, storage = globalThis.localStorage) {
  write(loadPlaces(storage).filter((p) => p.id !== id), storage);
}
