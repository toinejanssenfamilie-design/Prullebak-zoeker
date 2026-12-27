// Is iets nu open? Leest de openingstijden van OpenStreetMap. true, false of null (weten we niet zeker).
(function (root) {
  'use strict';
  const D = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'], min = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
  function days(s) {   // 'Mo-Fr,Su' -> [1,2,3,4,5,0]; null bij iets onbekends
    const out = new Set();
    for (const p of s.split(',')) {
      if (p === 'PH' || p === 'SH') continue;   // feestdagen kennen we niet
      const [a, b] = p.split('-').map(x => D.indexOf(x)); if (a < 0 || b === -1) return null;
      for (let i = a; ; i = (i + 1) % 7) { out.add(i); if (b === undefined || i === b) break; }
    }
    return out;
  }
  // Feestdagen (PH) per land. Pasen volgens de regel van Gauss/Butcher; na is het aantal dagen na eerste paasdag.
  const FEEST = {
    nl: { na: [0, 1, 39, 49, 50], md: [101, 1225, 1226] }, be: { na: [0, 1, 39, 49, 50], md: [101, 501, 721, 815, 1101, 1111, 1225] },
    de: { na: [-2, 0, 1, 39, 49, 50], md: [101, 501, 1003, 1225, 1226] }, gb: { na: [-2, 0, 1], md: [101, 1225, 1226] },
    pt: { na: [-2, 0, 60], md: [101, 425, 501, 610, 701, 815, 1005, 1101, 1201, 1208, 1225, 1226] }   // met de eigen dagen van Madeira: 1 juli en 26 december
  };
  function feest(t, land) {
    const y = t.getFullYear(), a = y % 19, b = y / 100 | 0, c = y % 100, h = (19 * a + b - (b >> 2) - ((b - ((b + 8) / 25 | 0) + 1) / 3 | 0) + 15) % 30, l = (32 + 2 * (b % 4) + 2 * (c >> 2) - h - c % 4) % 7, m = (a + 11 * h + 22 * l) / 451 | 0, n = h + l - 7 * m + 114;
    const na = Math.round((Date.UTC(y, t.getMonth(), t.getDate()) - Date.UTC(y, (n / 31 | 0) - 1, n % 31 + 1)) / 864e5), dag = t.getDate(), mnd = t.getMonth() + 1, md = mnd * 100 + dag, f = Object.hasOwn(FEEST, land || '') ? FEEST[land] : FEEST.nl;
    if (f.na.includes(na) || f.md.includes(md)) return true;
    if (f === FEEST.nl) return md === (new Date(y, 3, 27).getDay() ? 427 : 426);
    return f === FEEST.gb && t.getDay() === 1 && (mnd === 5 && (dag <= 7 || dag > 24) || mnd === 8 && dag > 24);   // bank holidays: eerste en laatste maandag van mei, laatste van augustus
  }
  function read(h) {   // -> per dag een lijst met [van, tot] in minuten, of null
    const week = Array.from({ length: 7 }, () => []); if (h.includes('"')) return null;   // een voorwaarde in woorden: dan weten we het niet
    const rules = h.replace(/\s*-\s*/g, '-').replace(/(\d\d:\d\d|off|closed),\s*(?=(?:Mo|Tu|We|Th|Fr|Sa|Su|PH)\b)/g, '$1;+').replace(/,\s+/g, ',').split(';').map(s => s.trim()).filter(Boolean);
    for (let r of rules) {
      const erbij = r[0] === '+'; if (erbij) r = r.slice(1);   // na een komma: komt erbij, vervangt niet
      const m = /^((?:Mo|Tu|We|Th|Fr|Sa|Su|PH|SH)(?:[-,](?:Mo|Tu|We|Th|Fr|Sa|Su|PH|SH))*)?:?\s*(24\/7|off|closed|(?:\d{1,2}:\d\d-\d{1,2}:\d\d)(?:,\d{1,2}:\d\d-\d{1,2}:\d\d)*)?$/.exec(r); if (!m || !m[1] && !m[2]) return null;
      const on = m[1] ? days(m[1]) : new Set([0, 1, 2, 3, 4, 5, 6]); if (!on) return null;
      const times = /^(off|closed)$/.test(m[2] || '') ? [] : !m[2] || m[2] === '24/7' ? [[0, 1440]] : m[2].split(',').map(t => { const [a, b] = t.split('-').map(min); return [a, b <= a ? b + 1440 : b]; });
      for (const d of on) week[d] = erbij ? [...week[d], ...times] : times; if (/PH/.test(m[1] || '')) week.ph = times;
    }
    return rules.length ? week : null;
  }
  const klok = m => String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  const PBOpen = root.PBOpen = (h, now = new Date(), land) => {
    if (typeof h !== 'string' || !h) return null; if (/^24\/7$/.test(h.trim())) return true;
    const w = read(h); if (!w || feest(now, land) && !w.ph) return null;
    const t = now.getHours() * 60 + now.getMinutes(), d = now.getDay();
    return (feest(now, land) ? w.ph : w[d]).some(([a, b]) => t >= a && t < b) || w[(d + 6) % 7].some(([, b]) => t + 1440 < b);
  };
  // Per dag wat er op het bordje zou staan, vanaf maandag: [{ dag: 1, uren: '08:00 tot 18:00' | '' (dicht) | 'altijd', nu }]. null als we het niet zeker weten.
  PBOpen.week = (h, now = new Date()) => {
    if (typeof h !== 'string' || !h || /^24\/7$/.test(h.trim())) return null; const w = read(h); if (!w) return null;
    return [1, 2, 3, 4, 5, 6, 0].map(d => ({ dag: d, nu: d === now.getDay(), uren: w[d].some(([a, b]) => b - a >= 1440) ? 'altijd' : [...w[d]].sort((a, b) => a[0] - b[0]).map(([a, b]) => `${klok(a)} tot ${klok(b)}`).join(', ') }));
  };
  // Tot hoe laat nog open, of hoe laat weer open vandaag: { tot: '18:00' } of { om: '13:00' }.
  PBOpen.straks = (h, now = new Date(), land) => {
    if (PBOpen(h, now, land) === null || /^24\/7$/.test(h.trim())) return {}; const w = read(h), t = now.getHours() * 60 + now.getMinutes(), d = now.getDay();
    const alle = [...(feest(now, land) ? w.ph : w[d]), ...w[(d + 6) % 7].map(([a, b]) => [a - 1440, b - 1440])], nu = alle.filter(([a, b]) => t >= a && t < b).sort((a, b) => b[1] - a[1])[0];
    if (nu) return nu[1] - nu[0] >= 1440 ? {} : { tot: klok(nu[1]) }; const later = alle.filter(([a]) => a > t).sort((a, b) => a[0] - b[0])[0]; return later ? { om: klok(later[0]) } : {};
  };
})(globalThis);
