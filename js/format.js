// Google Routes API yanıtını çocuğun okuyacağı sade adımlara çevirir.

const VEHICLE_TR = {
  BUS: 'Otobüs', INTERCITY_BUS: 'Otobüs', TROLLEYBUS: 'Otobüs',
  TRAM: 'Tramvay', LIGHT_RAIL: 'Tramvay',
  RAIL: 'Tren', HEAVY_RAIL: 'Tren', COMMUTER_TRAIN: 'Tren', HIGH_SPEED_TRAIN: 'Tren',
  SUBWAY: 'Metro', METRO_RAIL: 'Metro', FERRY: 'Vapur',
};

export const MAX_ROUTES = 3;

/** "300s" -> dakika (yukarı yuvarlanır, en az 1). Süre yoksa 0. */
export function parseDuration(value) {
  const seconds = parseFloat(value);
  if (!Number.isFinite(seconds) || seconds <= 0) return 0;
  return Math.max(1, Math.ceil(seconds / 60));
}

function seconds(value) {
  const s = parseFloat(value);
  return Number.isFinite(s) ? s : 0;
}

function toRide(step) {
  const td = step.transitDetails ?? {};
  const line = td.transitLine ?? {};
  const vehicleName = VEHICLE_TR[line.vehicle?.type] ?? line.vehicle?.name?.text ?? 'Araç';
  const stops = td.stopDetails ?? {};
  return {
    type: 'ride',
    line: line.nameShort || line.name || vehicleName,
    vehicle: vehicleName,
    color: line.color ?? null,
    textColor: line.textColor ?? null,
    headsign: td.headsign ?? '',
    fromStop: stops.departureStop?.name ?? '',
    toStop: stops.arrivalStop?.name ?? '',
    departText: td.localizedValues?.departureTime?.time?.text ?? '',
    arriveText: td.localizedValues?.arrivalTime?.time?.text ?? '',
    stopCount: td.stopCount ?? 0,
    fromLatLng: stops.departureStop?.location?.latLng ?? step.startLocation?.latLng ?? null,
  };
}

function toSteps(rawSteps) {
  const steps = [];
  let walk = null; // biriken yürüme: { secs, meters }
  const flushWalk = (to) => {
    if (!walk) return;
    steps.push({ type: 'walk', minutes: Math.max(1, Math.ceil(walk.secs / 60)), meters: walk.meters, to });
    walk = null;
  };
  for (const s of rawSteps) {
    if (s.travelMode === 'TRANSIT' && s.transitDetails) {
      const ride = toRide(s);
      flushWalk(ride.fromStop || 'Durak');
      steps.push(ride);
    } else {
      walk ??= { secs: 0, meters: 0 };
      walk.secs += seconds(s.staticDuration);
      walk.meters += s.distanceMeters ?? 0;
    }
  }
  flushWalk('Varış noktası');
  return steps;
}

const CLOCK = new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' });

/** Kapıya varış: son araçtan iniş + sondaki yürüyüş (dakika yukarı yuvarlanır). */
function arrivalAtDoor(rawSteps) {
  const lastRide = rawSteps.findLastIndex((s) => s.travelMode === 'TRANSIT' && s.transitDetails);
  if (lastRide < 0) return null;
  const td = rawSteps[lastRide].transitDetails;
  const at = Date.parse(td.stopDetails?.arrivalTime ?? '');
  if (Number.isNaN(at)) return td.localizedValues?.arrivalTime?.time?.text || null;
  const walkSecs = rawSteps.slice(lastRide + 1).reduce((sum, s) => sum + seconds(s.staticDuration), 0);
  const ms = Math.ceil((at + walkSecs * 1000) / 60000) * 60000;
  return CLOCK.format(new Date(ms));
}

/** Binme kartında "nerede in" satırı. */
export function alightText(step) {
  return step.stopCount > 0 ? `${step.stopCount} durak sonra in` : 'Şu durakta in';
}

/** Ham yanıt -> en fazla 3 sade rota. */
export function toRoutes(apiResponse) {
  const routes = apiResponse?.routes ?? [];
  return routes.slice(0, MAX_ROUTES).map((route) => {
    const rawSteps = (route.legs ?? []).flatMap((leg) => leg.steps ?? []);
    const steps = toSteps(rawSteps);
    return {
      totalMinutes: parseDuration(route.duration),
      arrivalText: arrivalAtDoor(rawSteps),
      steps,
    };
  });
}

const RAIL_VEHICLES = new Set(['Tramvay', 'Tren', 'Metro']);
const hasRail = (route) => route.steps.some((s) => s.type === 'ride' && RAIL_VEHICLES.has(s.vehicle));

/** Normal sonuçlarda raylı sistem yoksa, raylı aramadan gelen ilk tramvaylı/trenli rotayı sona ekler. */
export function mergeRoutes(normal, rail) {
  if (normal.some(hasRail)) return normal;
  const extra = rail.find(hasRail);
  return extra ? [...normal, extra] : normal;
}

export const HEAVY_WALK_MINUTES = 10;

function distanceText(meters) {
  if (meters < 1000) return `${Math.round(meters / 10) * 10} m`;
  return `${(meters / 1000).toFixed(1).replace('.', ',')} km`;
}

/** Rotadaki toplam yürüyüş; 10 dk ve üstü "çok yürürsün" uyarısı. Yürüyüş yoksa null. */
export function walkNote(route) {
  const walks = route.steps.filter((s) => s.type === 'walk');
  if (!walks.length) return null;
  const minutes = walks.reduce((sum, w) => sum + w.minutes, 0);
  const meters = walks.reduce((sum, w) => sum + (w.meters ?? 0), 0);
  const heavy = minutes >= HEAVY_WALK_MINUTES;
  const dist = meters ? ` (${distanceText(meters)})` : '';
  const text = heavy
    ? `⚠️ Çok yürürsün: toplam ${minutes} dk${dist}`
    : `🚶 Toplam ${minutes} dk yürüyüş${dist}`;
  return { minutes, heavy, text };
}
