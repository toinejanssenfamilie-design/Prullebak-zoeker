// Toiletten en watertappunten uit OpenStreetMap-tags halen en samenvoegen.
import '../js/basis.js';
import { raster } from './bronnen.mjs';

const GUESTS = /^(restaurant|cafe|bar|pub|fast_food|food_court|ice_cream|biergarten|cinema|theatre|nightclub|camp_site|caravan_site|hotel|hostel|motel|guest_house|museum|zoo|theme_park|marina|sports_centre|fitness_centre|swimming_pool|water_park|golf_course|doctors|dentist|clinic|pharmacy|bank|place_of_worship)$/;
const NOT_PUBLIC = /^(school|kindergarten|childcare|prison|office|company)$/, DICHT = /^(private|no|employees|staff)$/;
const text = (s, n) => typeof s === 'string' && s.trim() ? s.trim().slice(0, n) : undefined, eerste = (...x) => x.find(v => typeof v === 'string' && v.trim());

// Plekken waar bijna altijd een toilet is, ook al staat dat niet in de gegevens. De app zegt er duidelijk bij dat het niet is nagekeken.
const KETEN = /^(mc ?donald'?s|burger king|kfc|hema|ikea|de bijenkorf|bijenkorf|la place|intratuin|van der valk.*)$/i;
const ONBEMAND = /\b(tango|tinq|firezone|argos|avia xpress|esso express|shell express|total ?energies express|tamoil express|amigo|haan|ok|supertank|onbemand|express|makro)\b/i;
function kans(t) {
  const naam = t.name || t.brand || '', keten = KETEN.test(t.brand || '') || KETEN.test(t.name || '');
  if (!naam) return false;
  // Cafés en restaurants waar je kunt zitten: 2, die laat de app alleen zien als je erom vraagt.
  if (/^(restaurant|cafe|pub|bar|biergarten)$/.test(t.amenity || '') && !keten && !/^(only|yes)$/.test(t.takeaway || '') && t.indoor_seating !== 'no') return 2;
  if (/^(library|hospital|townhall)$/.test(t.amenity || '') || t.shop === 'mall' || t.highway === 'services') return true;
  if (t.amenity === 'fast_food' || t.amenity === 'restaurant' || t.shop === 'department_store' || t.shop === 'furniture' || t.shop === 'variety_store') return keten && t.takeaway !== 'only';
  if (t.shop === 'garden_centre') return /intratuin|tuincentrum|groenrijk|tuinland|life ?& ?garden|garden ?center/i.test(naam);
  // Een tankstation met een winkel. Onbemande pompen hebben er geen.
  if (t.amenity === 'fuel') return t.automated !== 'yes' && t.self_service !== 'only' && !ONBEMAND.test([t.name, t.brand, t.operator].join(' ')) && (t.shop && t.shop !== 'no' || /^(24\/7|.*\d-.*)$/.test(t.opening_hours || '') && /shop|kiosk|convenience/.test(Object.keys(t).join() + (t.shop || '')) || !!t['opening_hours:shop'] || !!t['opening_hours:kiosk']);
  return false;
}
// Voor wie: m alleen mannen, v alleen vrouwen, b iedereen.
function voorWie(t) {
  const y = k => /^(yes|designated|only)$/.test(t[k] || t['toilets:' + k] || ''), m = y('male') || y('men'), v = y('female') || y('women'), urinoir = /^urinals?$/.test(t['toilets:position'] || '') || t.urinal === 'only' || /^urinoir$/i.test(t.name || '');
  if (y('unisex') || m && v || t.gender_segregated === 'yes' || t.gender_segregated === 'no') return { x: 'b' };
  if (urinoir && !v) return { x: 'm', u: 1 };
  return m ? { x: 'm' } : v ? { x: 'v' } : {};
}

const adres = t => { const s = text(t['addr:street'] || t['addr:place'], 50); return s && [s + (t['addr:housenumber'] ? ' ' + t['addr:housenumber'].trim().slice(0, 8) : ''), text(t['addr:city'], 40)].filter(Boolean).join(', '); };
const site = s => { try { const u = new URL(/^https?:/i.test(s) ? s : 'https://' + s); return /^https?:$/.test(u.protocol) && /\.[a-z]{2,}$/i.test(u.hostname) && !u.username && u.href.length <= 120 ? u.href : undefined; } catch { return undefined; } };
const dag = s => /^20[12]\d-[01]\d(-[0-3]\d)?$/.test(s || '') ? s : undefined;   // wanneer iemand voor het laatst ging kijken

// OpenStreetMap-element -> [lat, lon, soorten, osm-id, weetjes], of null als de tags niet duidelijk genoeg zijn.
export function fromOsm(e) {
  const t = e.tags || {}, lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon;
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (DICHT.test(t.access || '')) return null;
  if (t.disused === 'yes' || t.abandoned === 'yes' || /^(closed|broken|out_of_order|non-operational)$/.test(t.operational_status || '') || /^(closed|off)$/.test(t.opening_hours || '')) return null;
  const types = [], ta = t['toilets:access'] || (/^(customers|public|permissive)$/.test(t.toilets || '') ? t.toilets : ''), los = t.amenity === 'toilets' || t.building === 'toilets' && !t.amenity;
  // Een wc in een gebouw (bibliotheek, tankstation, station): als de tags zeggen dat hij er is.
  const genoemd = /^(yes|customers|public|permissive|\d+)$/.test(t.toilets || '') || t.toilets !== 'no' && !t.shop && /^(yes|limited)$/.test(t['toilets:wheelchair'] || '');
  const mag = !los && !DICHT.test(ta) && t.toilets !== 'no' && !NOT_PUBLIC.test(t.amenity || t.office || ''), inside = mag && genoemd && !!(t.name || t.amenity || t.shop || t.tourism || t.leisure), misschien = mag && !inside && kans(t);
  const guests = /^customers$/.test(ta || t.access || '') || misschien || inside && !/^(yes|public|permissive)$/.test(ta) && (GUESTS.test(t.amenity || t.tourism || t.leisure || '') || !!t.shop);
  if (los || inside || misschien) types.push('wc');
  if (t.amenity === 'drinking_water' && t.drinking_water !== 'no' || /^water_(tap|point)$/.test(t.man_made || '') && t.drinking_water === 'yes' || t.amenity === 'fountain' && t.drinking_water === 'yes') types.push('water');
  if (!types.length) return null;
  const wc = types[0] === 'wc', fee = los || !wc ? eerste(t.fee, t['toilets:fee']) : t['toilets:fee'], bedrag = fee === 'no' ? undefined : los || !wc ? eerste(t.charge, t['toilets:charge']) : t['toilets:charge'];
  const rol = wc ? t['toilets:wheelchair'] || (los ? t.wheelchair : '') : '', luier = eerste(t.changing_table, t['toilets:changing_table'], t.diaper);
  const i = {
    n: text(t.name, 70) || (misschien ? text(t.brand, 70) : undefined),
    h: text(eerste(t['toilets:opening_hours'], t['opening_hours:toilets'], misschien || inside ? eerste(t['opening_hours:shop'], t['opening_hours:kiosk']) : '', t.opening_hours), 160),
    f: /^(yes|no|donation)$/.test(fee || '') ? fee : bedrag ? 'yes' : undefined,
    c: text(bedrag, 30),
    a: wc && guests ? 'customers' : /^(customers|residents|permit)$/.test(t.access || '') ? t.access : undefined, v: wc && !los ? 1 : undefined, k: misschien ? +misschien : undefined,
    w: /^(yes|no|limited)$/.test(rol) ? rol : undefined, ...(wc && voorWie(t)), l: wc && /^(yes|limited|room|\d+)$/.test(luier || '') ? 1 : undefined,
    s: !wc && t.seasonal && t.seasonal !== 'no' ? 1 : undefined,
    g: /locatie geschat/i.test(t.fixme || '') ? 1 : undefined,
    p: adres(t), ...(misschien ? {} : {   // bij gewone cafés en restaurants laten we dit weg, dat maakt de lijst te groot
      e: /^-?\d{1,2}$/.test(t.level || '') && t.level !== '0' ? +t.level : undefined, b: los ? text(t.operator, 50) : undefined, r: wc && /^(yes|hot|cold)$/.test(t.shower || '') ? 1 : undefined,
      d: /[<>{}]/.test(t['description:nl'] || t.description || '') ? undefined : text(t['description:nl'] || t.description, 140), t: site(eerste(t.website, t['contact:website'])), m: dag(eerste(t['check_date:toilets'], t.check_date, t['survey:date']))
    })
  };
  return [+lat.toFixed(6), +lon.toFixed(6), types.join(','), `${e.type}/${e.id}`, JSON.parse(JSON.stringify(i))];
}
// Een wc "in een gebouw" vervalt als de wc zelf ook op de kaart staat, en een wc uit de BGT of van een gemeente als OpenStreetMap hem al kent.
// Wat de lijst van de gemeente wel weet en OpenStreetMap niet (prijs, tijden, rolstoel, voor wie), nemen we dan over.
export function merge(rows) {
  const out = [], grid = raster(), ver = r => /^(bgt|gemeente)\//.test(r[3]), rank = r => (r[3].startsWith('bgt/') ? -300 : ver(r) ? -100 : 0) + (r[4].k ? -200 : r[4].v ? -50 : 0) + Object.keys(r[4]).length;
  for (const r of [...rows].sort((a, b) => rank(b) - rank(a))) {
    const p = { lat: r[0], lon: r[1], r }, m = ver(r) ? (r[2] === 'water' ? 40 : 25) : r[4].k ? 40 : r[4].v ? 20 : 3, er = grid.near(p).filter(o => o.r[2] === r[2] && PB.distance(o, p) < m).sort((a, b) => PB.distance(a, p) - PB.distance(b, p))[0];
    if (er) { const i = er.r[4]; if (r[3].startsWith('gemeente/') && !er.r[3].startsWith('gemeente/')) { if (!i.f && !i.c) for (const k of ['f', 'c']) if (r[4][k]) i[k] = r[4][k]; for (const k of ['h', 'w', 'l', 'n', 'p']) if (!i[k] && r[4][k]) i[k] = r[4][k]; if (!i.x && r[4].x) { i.x = r[4].x; if (r[4].u) i.u = 1; } } continue; }
    out.push(r); grid.add(p);
  }
  return out;
}
