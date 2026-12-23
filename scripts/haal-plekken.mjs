// Haalt andere handige plekken op (wc, water, textiel, batterijen, milieustraat, statiegeld) en schrijft data/plekken.json.
// Lukt dat niet, dan blijft de versie van de live site. De browser vraagt dit nooit zelf aan Overpass.
import { mkdir, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import '../js/bakken.js';

const MINIMUM = 30;
const SERVERS = ['https://overpass-api.de/api/interpreter', 'https://ovp.dresel.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
const A = PB.AREA;
const QUERY = `[out:json][timeout:60][bbox:${A.south},${A.west},${A.north},${A.east}];(nwr["amenity"~"^(toilets|drinking_water|recycling)$"];nwr["man_made"~"^(water_tap|water_point)$"]["drinking_water"="yes"];nwr["vending"~"bottle_return"];nwr["recycling:batteries"="yes"];);out center tags;`;

const ELECTRONICS = ['electrical_appliances', 'small_electrical_appliances', 'small_appliances', 'electrical_items', 'mobile_phones'];
const text = (s, n) => typeof s === 'string' && s.trim() ? s.trim().slice(0, n) : undefined;

// OpenStreetMap-element -> [lat, lon, soorten, osm-id, weetjes], of null als de tags niet duidelijk genoeg zijn.
export function fromOsm(e) {
  const t = e.tags || {}, lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon;
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (/^(private|no|employees|staff)$/.test(t.access || '')) return null;
  if (t.disused === 'yes' || t.abandoned === 'yes' || /^(closed|broken|out_of_order|non-operational)$/.test(t.operational_status || '') || /^(closed|off)$/.test(t.opening_hours || '')) return null;
  const yes = k => t['recycling:' + k] === 'yes', types = [], kind = t.recycling_type;
  const centre = t.amenity === 'recycling' && kind === 'centre';
  const vending = t.amenity === 'vending_machine' && (t.vending || '').split(';').some(v => v.trim() === 'bottle_return');
  const deposit = vending || t.amenity === 'recycling' && /^(reverse_vending_machine|deposit_return_point|deposit_refund)$/.test(kind || '');
  if (t.amenity === 'toilets' && t.access !== 'customers') types.push('wc');
  if (t.amenity === 'drinking_water' && t.drinking_water !== 'no' || /^water_(tap|point)$/.test(t.man_made || '') && t.drinking_water === 'yes') types.push('water');
  if (centre) types.push('milieustraat');
  // Een automaat die alleen koffiebekers terugneemt, telt niet mee.
  if (deposit && !(yes('cups') && !yes('cans') && !yes('plastic_bottles') && !yes('glass_bottles'))) types.push('statiegeld');
  if (t.amenity === 'recycling' && !centre && !deposit && (yes('clothes') || yes('shoes') || yes('textiles'))) types.push('textiel');
  const bat = yes('batteries'), el = t.amenity === 'recycling' && ELECTRONICS.some(yes);
  if (bat || el) types.push('batterij');
  if (!types.length) return null;
  const i = {
    n: text(t.name, 70) || (types[0] === 'wc' || types[0] === 'water' ? undefined : text(t.operator, 70)),
    h: text(t.opening_hours, 160),
    f: /^(yes|no|donation)$/.test(t.fee || '') ? t.fee : undefined,
    c: t.fee === 'no' ? undefined : text(t.charge, 30),
    a: /^(customers|residents|permit)$/.test(t.access || '') ? t.access : undefined,
    w: types.includes('wc') && /^(yes|no|limited)$/.test(t.wheelchair || '') ? t.wheelchair : undefined,
    s: types.includes('water') && t.seasonal && t.seasonal !== 'no' ? 1 : undefined,
    g: /locatie geschat/i.test(t.fixme || '') ? 1 : undefined,
    b: bat ? 1 : undefined, e: el ? 1 : undefined
  };
  return [+lat.toFixed(6), +lon.toFixed(6), types.join(','), `${e.type}/${e.id}`, JSON.parse(JSON.stringify(i))];
}
// Twee automaten of textielbakken naast elkaar zijn voor de gebruiker één plek. De plek met de meeste weetjes blijft.
export function merge(rows) {
  const out = [], p = r => ({ lat: r[0], lon: r[1] });
  for (const r of [...rows].sort((a, b) => Object.keys(b[4]).length - Object.keys(a[4]).length))
    if (!(/^(statiegeld|textiel)$/.test(r[2]) && out.some(o => o[2] === r[2] && PB.distance(p(o), p(r)) < 12))) out.push(r);
  return out;
}
const valid = d => Array.isArray(d?.places) && d.places.length >= MINIMUM;

export async function download() {
  let last;
  for (const url of SERVERS) {
    try {
      const r = await fetch(url, { method: 'POST', body: new URLSearchParams({ data: QUERY }), signal: AbortSignal.timeout(70000) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const d = await r.json(), places = merge((d.elements || []).map(fromOsm).filter(Boolean));
      if (d.remark || places.length < MINIMUM) throw new Error(d.remark || 'te weinig plekken: ' + places.length);
      return { date: d.osm3s?.timestamp_osm_base || new Date().toISOString(), places };
    } catch (e) { last = new Error(url + ': ' + e.message); }
  }
  throw last;
}
export async function main() {
  let data;
  try { data = await download(); console.log('Nieuw opgehaald:', data.places.length); }
  catch (e) {
    console.log('::warning::Andere plekken ophalen mislukt: ' + e.message);
    try {
      const r = await fetch(process.env.SITE_URL.replace(/\/?$/, '/') + 'data/plekken.json');
      if (!r.ok) throw new Error('HTTP ' + r.status);
      data = await r.json();
      if (!valid(data)) throw new Error('oude lijst onbruikbaar');
      console.log('Oude lijst gehouden:', data.places.length);
    } catch (e2) { data = null; console.log('::warning::Geen oude lijst: ' + e2.message + '. De pagina Andere plekken meldt dan dat laden niet lukt.'); }
  }
  if (data) { await mkdir('data', { recursive: true }); await writeFile('data/plekken.json', JSON.stringify(data)); }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
