// Telefonun konumunu alır. İzin sorusu cevapsız kalsa bile en geç timeoutMs sonra vazgeçer.
export function currentPosition(geolocation = globalThis.navigator?.geolocation, timeoutMs = 12000) {
  return new Promise((resolve, reject) => {
    if (!geolocation) return reject(new Error('no geolocation'));
    const timer = setTimeout(() => reject(new Error('timeout')), timeoutMs);
    geolocation.getCurrentPosition(
      (p) => { clearTimeout(timer); resolve({ latitude: p.coords.latitude, longitude: p.coords.longitude }); },
      (e) => { clearTimeout(timer); reject(e); },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  });
}
