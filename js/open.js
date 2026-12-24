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
  function read(h) {   // -> per dag een lijst met [van, tot] in minuten, of null
    const week = Array.from({ length: 7 }, () => []);
    const rules = h.replace(/"[^"]*"/g, '').replace(/\s*-\s*/g, '-').replace(/(\d\d:\d\d|off|closed),\s*(?=(?:Mo|Tu|We|Th|Fr|Sa|Su|PH)\b)/g, '$1;').replace(/,\s+/g, ',').split(';').map(s => s.trim()).filter(Boolean);
    for (const r of rules) {
      const m = /^((?:Mo|Tu|We|Th|Fr|Sa|Su|PH|SH)(?:[-,](?:Mo|Tu|We|Th|Fr|Sa|Su|PH|SH))*)?:?\s*(24\/7|off|closed|(?:\d{1,2}:\d\d-\d{1,2}:\d\d)(?:,\d{1,2}:\d\d-\d{1,2}:\d\d)*)?$/.exec(r); if (!m || !m[1] && !m[2]) return null;
      const on = m[1] ? days(m[1]) : new Set([0, 1, 2, 3, 4, 5, 6]); if (!on) return null;
      const times = /^(off|closed)$/.test(m[2] || '') ? [] : !m[2] || m[2] === '24/7' ? [[0, 1440]] : m[2].split(',').map(t => { const [a, b] = t.split('-').map(min); return [a, b <= a ? b + 1440 : b]; });
      for (const d of on) week[d] = times;
    }
    return rules.length ? week : null;
  }
  root.PBOpen = (h, now = new Date()) => {
    if (typeof h !== 'string' || !h) return null; if (/^24\/7$/.test(h.trim())) return true;
    const w = read(h); if (!w) return null;
    const t = now.getHours() * 60 + now.getMinutes(), d = now.getDay();
    return w[d].some(([a, b]) => t >= a && t < b) || w[(d + 6) % 7].some(([, b]) => t + 1440 < b);
  };
})(globalThis);
