// Andere handige plekken (wc, water, textiel, batterijen, milieustraat, statiegeld) uit OpenStreetMap-tags halen en samenvoegen.
import '../js/bakken.js';
import { raster } from './bronnen.mjs';

const ELECTRONICS = ['electrical_appliances', 'small_electrical_appliances', 'small_appliances', 'electrical_items', 'mobile_phones'];
const GUESTS = /^(restaurant|cafe|bar|pub|fast_food|food_court|ice_cream|biergarten|cinema|theatre|nightclub|camp_site|caravan_site|hotel|hostel|motel|guest_house|museum|zoo|theme_park|marina|sports_centre|fitness_centre|swimming_pool|water_park|golf_course|doctors|dentist|clinic|pharmacy|bank|place_of_worship)$/;
const NOT_PUBLIC = /^(school|kindergarten|childcare|prison|office|company)$/;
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
  // Een wc in een gebouw (bibliotheek, tankstation, station): alleen als de tags zeggen dat hij er is.
  const ta = t['toilets:access'] || '', inside = t.amenity !== 'toilets' && (t.toilets === 'yes' || t.toilets !== 'no' && !t.shop && /^(yes|limited)$/.test(t['toilets:wheelchair'] || '')) && t.building !== 'toilets' && !/^(private|no|employees|staff)$/.test(ta) && !NOT_PUBLIC.test(t.amenity || t.office || '') && (t.name || t.amenity || t.shop || t.tourism || t.leisure);
  const guests = /^customers$/.test(ta || t.access || '') || inside && !/^(yes|public|permissive)$/.test(ta) && (GUESTS.test(t.amenity || t.tourism || t.leisure || '') || !!t.shop);
  if (t.amenity === 'toilets' || t.building === 'toilets' && !t.amenity || inside) types.push('wc');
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
    f: /^(yes|no|donation)$/.test(inside ? t['toilets:fee'] || '' : t.fee || '') ? (inside ? t['toilets:fee'] : t.fee) : undefined,
    c: inside || t.fee === 'no' ? undefined : text(t.charge, 30),
    a: types.includes('wc') && guests ? 'customers' : /^(customers|residents|permit)$/.test(t.access || '') ? t.access : undefined, v: types.includes('wc') && inside ? 1 : undefined,
    w: types.includes('wc') && /^(yes|no|limited)$/.test(t['toilets:wheelchair'] || (inside ? '' : t.wheelchair) || '') ? t['toilets:wheelchair'] || t.wheelchair : undefined,
    s: types.includes('water') && t.seasonal && t.seasonal !== 'no' ? 1 : undefined,
    g: /locatie geschat/i.test(t.fixme || '') ? 1 : undefined,
    b: bat ? 1 : undefined, e: el ? 1 : undefined
  };
  return [+lat.toFixed(6), +lon.toFixed(6), types.join(','), `${e.type}/${e.id}`, JSON.parse(JSON.stringify(i))];
}
// Twee automaten of textielbakken naast elkaar zijn voor de gebruiker één plek. De plek met de meeste weetjes blijft.
// Een wc "in een gebouw" vervalt als de wc zelf ook op de kaart staat, en een wc uit de BGT als OpenStreetMap hem al kent.
export function merge(rows) {
  const out = [], grid = raster(), ver = r => /^(bgt|gemeente)\//.test(r[3]), rank = r => (r[3].startsWith('bgt/') ? -200 : ver(r) ? -150 : 0) + (r[4].v ? -100 : 0) + Object.keys(r[4]).length;
  for (const r of [...rows].sort((a, b) => rank(b) - rank(a))) {
    const p = { lat: r[0], lon: r[1], r }, close = m => grid.near(p).some(o => o.r[2] === r[2] && PB.distance(o, p) < m);
    if (/^(statiegeld|textiel)$/.test(r[2]) && close(12) || r[2] === 'wc' && close(ver(r) ? 25 : r[4].v ? 20 : 3)) continue;
    out.push(r); grid.add(p);
  }
  return out;
}
