// Schreibt Schnappschüsse der DB-Tafeln (über den Proxy der App) für die S6-Prognose mit.
// Aufruf: node logger.mjs [Minuten Laufzeit] [Abstand in Minuten]  -> data/JJJJ-MM-TT/HHMM.json.gz
import { gzipSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
const PROXY = 'https://welcher-zug-zur-uni.vercel.app/api/tafel';
const MIN = 60000;
const DAUER = +(process.argv[2] || 0), ABSTAND = +(process.argv[3] || 5);
// Bahnhof, Tafel, Fenster-Starts relativ zu jetzt (min); jede Abfrage deckt ca. 30 min ab
const TAFELN = [
  ['8001790', 'arrivals', [-15, 15, 45]],   // Engen: Zubringer IC/RE, S6 vor der Wende
  ['8001790', 'departures', [-15, 15, 45]], // Engen: S6-Starts, Richtung der Zubringer
  ['8000073', 'departures', [-15, 15]],     // Singen: S6 und andere Züge Richtung Radolfzell
  ['8000880', 'departures', [-15, 15]],     // Radolfzell
  ['8003416', 'arrivals', [-15, 15]],       // Konstanz-Wollmatingen
];
const berlin = d => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZoneName: 'longOffset' }).formatToParts(d).map(x => [x.type, x.value]));
  let off = p.timeZoneName.replace('GMT', '') || '+00:00'; if (off.length === 3) off += ':00';
  return { date: `${p.year}-${p.month}-${p.day}`, hm: `${p.hour}${p.minute}`, iso: `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:00${off}`, h: +p.hour };
};
const kompakt = (e, causes, andere = {}) => ({
  id: e.journeyId, l: e.transport?.line?.name, n: e.transport?.journeyNumber, ty: e.transport?.type,
  p: e.timeSchedule, t: e.time, tt: e.timeType, s: e.status ?? undefined,
  ab: /CANCEL/i.test(JSON.stringify([e.timeType, e.status, e.cancelled, e.canceled, e.isCancelled])) ? 1 : undefined,
  z: e.transport?.direction?.stopPlaces?.[0]?.evaNumber, o: e.journeyInfo?.origin?.evaNumber,
  v: (e.transport?.via || []).map(x => x.evaNumber),
  g: (e.messages || []).map(i => causes[i]).filter(Boolean),
  m: (e.messages || []).map(i => andere[i]).filter(Boolean),
  gl: e.platform ?? e.platformSchedule ?? undefined,
});
async function tafel(eva, typ, start) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(`${PROXY}?eva=${eva}&typ=${typ}&start=${encodeURIComponent(berlin(start).iso)}`);
      if (r.ok) {
        const j = await r.json();
        const causes = Object.fromEntries((j.messages?.risCauseCodes || []).map(m => [m.messageID, m.code]));
        // alle übrigen Meldungen (Attribute, Hinweise, Qualität wie "Ein Wagen fehlt"): Gruppe:Code bzw. Text
        const andere = {};
        for (const [grp, lst] of Object.entries(j.messages || {})) if (grp !== 'risCauseCodes' && Array.isArray(lst))
          for (const m of lst) andere[m.messageID] = `${grp}:${m.code ?? (m.descriptions?.[0]?.text || '').slice(0, 120)}`;
        return (j[typ] || []).map(e => kompakt(e, causes, andere));
      }
    } catch {}
    await new Promise(r => setTimeout(r, 3000));
  }
  return null;
}
async function schnappschuss() {
  const jetzt = new Date(), b = {};
  for (const [eva, typ, fenster] of TAFELN) {
    const m = new Map(); let fehler = 0;
    for (const f of fenster) {
      const l = await tafel(eva, typ, new Date(jetzt.getTime() + f * MIN));
      if (!l) { fehler++; continue; }
      for (const e of l) m.set(e.id + '|' + e.p, e);
    }
    b[`${eva}_${typ[0]}`] = { fehler, e: [...m.values()] };
  }
  return { t: jetzt.toISOString(), b };
}
const ende = Date.now() + DAUER * MIN, snaps = [];
do {
  const h = berlin(new Date()).h;
  if (h >= 4 || h < 2) { // nachts 2-4 Uhr fährt keine S6
    const s = await schnappschuss(); snaps.push(s);
    console.log(s.t, Object.entries(s.b).map(([k, v]) => `${k}:${v.e.length}${v.fehler ? '!' + v.fehler : ''}`).join(' '));
  }
  if (Date.now() + ABSTAND * MIN > ende) break;
  await new Promise(r => setTimeout(r, ABSTAND * MIN - (Date.now() % (ABSTAND * MIN))));
} while (Date.now() < ende);
if (snaps.length) {
  const b = berlin(new Date(snaps[0].t)); mkdirSync(`data/${b.date}`, { recursive: true });
  const f = `data/${b.date}/${b.hm}.json.gz`;
  writeFileSync(f, gzipSync(JSON.stringify(snaps)));
  console.log('geschrieben', f, snaps.length, 'Schnappschüsse');
}
