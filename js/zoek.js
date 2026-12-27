// Zoeken naar een straat of plaats. Nederland: PDOK, terwijl je typt. België, Duitsland, het VK en Madeira: onze eigen lijst met plaatsen (data/p/),
// en voor een straat Nominatim van OpenStreetMap. Dat laatste mag alleen als iemand er zelf om vraagt, dus nooit tijdens het typen.
(function (root) {
  'use strict';
  const land = c => { try { return new Intl.DisplayNames([root.document?.documentElement.lang === 'en' ? 'en' : 'nl'], { type: 'region' }).of(c.toUpperCase()); } catch { return ''; } };
  const LAND = Object.fromEntries(['be', 'de', 'gb', 'pt'].map(c => [c, land(c)])), kaal = s => s.toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[^a-z0-9]/g, '');
  const bestand = s => { const k = kaal(s).slice(0, 2); return /^[a-z]{2}$/.test(k) ? k : null; };
  const gehad = new Map(), haal = async (url, ms = 9000) => { const r = await fetch(url, { signal: AbortSignal.timeout(ms) }); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); };
  // Typ je er een plaats bij ('Grote Markt Haarlem'), dan gaat die voor op wat dichtbij is.
  async function nl(q, c) {
    const woorden = q.split(/[\s,]+/).map(kaal).filter(w => w.length > 2), mist = p => { const n = kaal(p.name); return woorden.filter(w => !n.includes(w)).length; };
    const orde = l => l.map((p, i) => [mist(p), i, p]).sort((x, y) => x[0] - y[0] || x[1] - y[1]).map(x => x[2]);
    const hier = c && PB.inNL(c) ? c : null, eerst = orde(await pdok(q, hier)); if (!hier || woorden.length < 2 || eerst.length && !mist(eerst[0])) return eerst;
    const overal = orde(await pdok(q).catch(() => [])); return overal.length && (!eerst.length || mist(overal[0]) < mist(eerst[0])) ? overal : eerst;
  }
  async function pdok(q, c) {
    const u = new URLSearchParams({ q, rows: 40, fl: 'weergavenaam,type,centroide_ll', fq: 'type:(weg OR adres OR postcode OR woonplaats)', ...(c && { lat: c.lat.toFixed(2), lon: c.lon.toFixed(2) }) }), uit = [];
    for (const d of (await haal('https://api.pdok.nl/bzk/locatieserver/search/v3_1/free?' + u)).response.docs) { const m = /POINT\(([\d.]+) ([\d.]+)\)/.exec(d.centroide_ll), p = m && { lon: +m[1], lat: +m[2], name: String(d.weergavenaam), plaats: d.type === 'woonplaats' }; if (p && PB.inGebied(p)) uit.push(p); }
    return uit;
  }
  // Rij: [naam, lat, lon, land, rang (0 stad, 1 plaats, 2 dorp of wijk), stad in de buurt]. De grootste staan voorop.
  async function verder(q, c) {
    const f = bestand(q), k = kaal(q); if (!f) return [];
    if (!gehad.has(f)) { const p = haal(`data/p/${f}.json`).then(d => Array.isArray(d.p) ? d.p : []); gehad.set(f, p); p.catch(() => gehad.delete(f)); }
    const uit = (await gehad.get(f)).filter(r => Array.isArray(r) && typeof r[0] === 'string' && Object.hasOwn(LAND, r[3]) && PB.inGebied({ lat: r[1], lon: r[2] }) && kaal(r[0]).startsWith(k))
      .map(r => { const p = { lat: r[1], lon: r[2] }; return { ...p, name: [r[0], r[5], LAND[r[3]]].filter(Boolean).join(', '), rang: r[4], gelijk: kaal(r[0]) === k, ver: c ? PB.distance(c, p) : 0 }; });
    return uit.sort((a, b) => b.gelijk - a.gelijk || a.rang - b.rang || (a.rang ? a.ver - b.ver : 0)).slice(0, 5);
  }
  root.PBZoek = {
    // Geeft { rows, fout }. Een grote plaats over de grens met precies deze naam gaat voor, behalve als er ook een Nederlandse plaats zo heet.
    async typ(q, c) {
      const buiten = !!c && PB.inGebied(c) && !PB.inNL(c), [a, b] = await Promise.allSettled([nl(q, c), verder(q, c)]), hier = a.value || [], daar = b.value || [], k = kaal(q);
      const eigen = hier.some(p => p.plaats && kaal(p.name.split(',')[0]) === k), voor = eigen ? [] : daar.filter(p => p.gelijk && p.rang < 2), rest = daar.filter(p => !voor.includes(p));
      const rows = buiten ? [...daar, ...hier.slice(0, 2)] : [...voor, ...hier.slice(0, 5 - voor.length), ...rest.slice(0, 2)];
      return { rows: rows.slice(0, 7), fout: a.status === 'rejected' && !rows.length };
    },
    async straat(q, c) {
      const u = new URLSearchParams({ q, format: 'jsonv2', limit: 12, countrycodes: 'be,de,gb,pt', addressdetails: 1, 'accept-language': 'nl', ...(c && !PB.inNL(c) && { viewbox: [c.lon - .5, c.lat + .3, c.lon + .5, c.lat - .3].map(x => x.toFixed(1)).join() }) });
      return (await haal('https://nominatim.openstreetmap.org/search?' + u, 12000)).map(d => {
        const t = d.address || {}, plaats = t.city || t.town || t.village || t.municipality || t.suburb || '', naam = [t.road || d.name, t.road && t.house_number].filter(Boolean).join(' ');
        return { lat: +d.lat, lon: +d.lon, name: [...new Set([d.name && d.name !== t.road ? d.name : '', naam, plaats, LAND[t.country_code]].filter(Boolean))].join(', ') || String(d.display_name || '') };
      }).filter(p => Number.isFinite(p.lat) && Number.isFinite(p.lon) && PB.inGebied(p) && p.name).slice(0, 6);
    },
    kaal, bestand
  };
})(globalThis);
