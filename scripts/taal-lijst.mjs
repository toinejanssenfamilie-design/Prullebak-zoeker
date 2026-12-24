// Welke Nederlandse teksten hebben nog geen Engels?   node scripts/taal-lijst.mjs [--alles] [map]
// Leest alle html- en js-bestanden zonder de app te starten. Teksten met ${...} worden met voorbeelden ingevuld.
// --alles toont ook losse woorden in kleine letters, meestal code. Stopt met code 1 als er iets ontbreekt.
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const all = process.argv.includes('--alles'), dir = process.argv.slice(2).find(a => !a.startsWith('-')) || join(dirname(fileURLToPath(import.meta.url)), '..');
const read = f => readFileSync(join(dir, f), 'utf8');
const box = vm.createContext({}); let list;
vm.runInContext(read('js/x-taal.js'), box);
const start = box.PBTaal.start; box.PBTaal.start = l => { list = l; start(l); };
vm.runInContext(read('js/taal-en.js'), box);
const known = s => box.PBTaal.find(s) != null || box.PBTaal.stays(s);

const SAMPLES = ['5', 'Glasbak', 'glasbak', 'noorden', '22 december', 'Kleverparkweg', '1,2 km', '1', 'is', ''];
function covered(parts) {   // parts: vaste stukken rond de gaten
  const holes = parts.length - 1; if (!holes) return known(parts[0]);
  if (holes > 4) return false;
  for (let i = 0; i < SAMPLES.length ** holes; i++) { let s = parts[0], k = i; for (let h = 1; h <= holes; h++) { s += SAMPLES[k % SAMPLES.length] + parts[h]; k = Math.floor(k / SAMPLES.length); } if (known(s)) return true; }
  return false;
}
// Haalt alle teksten uit JavaScript: [{ parts, line, before }]
function strings(src) {
  const out = []; let i = 0;
  const line = p => src.slice(0, p).split('\n').length;
  function code(end) {
    let last = '';
    while (i < src.length) {
      const c = src[i], two = src.slice(i, i + 2);
      if (two === '//') { while (i < src.length && src[i] !== '\n') i++; continue; }
      if (two === '/*') { const e = src.indexOf('*/', i + 2); i = e < 0 ? src.length : e + 2; continue; }
      if (c === end) return;
      if (c === '{') { i++; code('}'); i++; last = '}'; continue; }
      if (c === "'" || c === '"') { const p = i++; let s = ''; while (i < src.length && src[i] !== c) { if (src[i] === '\\') s += escaped(); else s += src[i++]; } i++; out.push({ parts: [s], line: line(p), before: src.slice(Math.max(0, p - 60), p), after: src.slice(i, i + 3) }); last = 'a'; continue; }
      if (c === '`') { const p = i++; const parts = ['']; while (i < src.length && src[i] !== '`') { if (src[i] === '\\') parts[parts.length - 1] += escaped(); else if (src.startsWith('${', i)) { i += 2; code('}'); i++; parts.push(''); } else parts[parts.length - 1] += src[i++]; } i++; out.push({ parts, line: line(p), before: src.slice(Math.max(0, p - 60), p), after: src.slice(i, i + 3) }); last = 'a'; continue; }
      if (c === '/' && (!last || /[(,=:[!&|?{};+\-*%<>~^]/.test(last) || /\b(return|typeof|case|in|of)\s*$/.test(src.slice(Math.max(0, i - 9), i)))) { i++; let set = false; while (i < src.length && src[i] !== '\n' && (set || src[i] !== '/')) { if (src[i] === '\\') i++; else if (src[i] === '[') set = true; else if (src[i] === ']') set = false; i++; } i++; while (/[a-z]/.test(src[i] || '')) i++; last = 'a'; continue; }
      if (!/\s/.test(c)) last = c;
      i++;
    }
  }
  function escaped() {
    const c = src[i + 1]; let m;
    if ((m = /^\\u\{([\da-f]+)\}|^\\u([\da-f]{4})|^\\x([\da-f]{2})/i.exec(src.slice(i, i + 12)))) { i += m[0].length; return String.fromCodePoint(parseInt(m[1] || m[2] || m[3], 16)); }
    i += 2; return { n: '\n', t: '\t', r: '', '\n': '' }[c] ?? c;
  }
  code(null); return out;
}
const NOT = ['te weinig bakken: ', 'MapLibre laden lukt niet', 'Bearer ', 'Content-Type', 'Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa',   // logboek en code, nooit op het scherm
  'Open in ', 'De plek is ', 'De bak', 'De plek', '${…} is in het ${…}.'];   // begin van een zin die in zijn geheel wel Engels heeft; en de stem, die alleen Nederlands spreekt
const CODE = /(className|classList\.\w+\(|querySelector(All)?\(|closest\(|matches\(|(add|remove)EventListener\(|[gs]etAttribute\(|\$\(|\bic\(|addIcon\(|\bdata\(|\bon\(|emit\(|getItem\(|setItem\(|console\.\w+\(|import|from|cssText|getElementById\(|createElement\(|startsWith\(|includes\(|append\(L\.|case|\bcss\()\s*[:=+]*\s*(\w+\s*\+\s*)?$/;
const SHOWN = /(textContent|placeholder|title|alt|'aria-label'|toast\(|btn\(|link\(|round\(|openPage\()\s*[:=]?\s*$/;
function judge({ parts, before }) {   // 2 = zeker tekst, 1 = misschien, 0 = code
  const s = parts.join(' ').replace(/\s+/g, ' ').trim();
  if (!/\p{L}{2}/u.test(s) || /^[<#.\[@*]|^(https?:|data:|image\/|js\/|css\/|icons\/|--)|use strict/.test(s) || /[{};]\s*$|=>|url\(|\w\(|^\w+[:=]\S|[a-z]="|"\w+"\s*[:~]|^\S+\.(js|css|svg|png|json|html)$|^[A-Z_\d-]+$|[a-z]_|\/[a-z]+\/|^[MmLl]\s?-?\d/.test(s) || CODE.test(before)) return 0;
  if (SHOWN.test(before) || /^\p{Lu}[\p{Ll}\s,.!?…:]/u.test(s) && !/^(Enter|Escape|Tab|Space|Arrow\w+|Error|HTTP|GET|POST|Google|UTC)\b/.test(s) || /\p{L} \p{L}+.*[.!?…:]$/u.test(s)) return 2;
  return 1;
}
let gaps = 0; const doubt = [];
const report = (where, s, sure) => { if (sure) { gaps++; console.log(`${where}  ${s}`); } else doubt.push(`${where}  ${s}`); };
for (const f of readdirSync(dir).filter(f => f.endsWith('.html'))) {
  const h = read(f).replace(/<!--[\s\S]*?-->|<(script|style)[\s\S]*?<\/\1>/g, m => m.replace(/[^\n]/g, ' ')), at = p => `${f}:${h.slice(0, p).split('\n').length}`;
  const plain = s => s.replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/&copy;/g, '©').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
  for (const m of h.matchAll(/>([^<>]+)</g)) { const s = plain(m[1]); if (/\p{L}/u.test(s) && !known(s)) report(at(m.index + 1), s, true); }
  for (const m of h.matchAll(/\s(?:aria-label|title|placeholder|alt)="([^"]+)"/g)) { const s = plain(m[1]); if (/\p{L}/u.test(s) && !known(s)) report(at(m.index + 1), s, true); }
}
for (const f of readdirSync(join(dir, 'js')).filter(f => f.endsWith('.js') && !/^(x-taal|taal-\w+|thema)\.js$/.test(f))) {
  const seen = new Set();
  for (const x of strings(read('js/' + f))) {
    const s = x.parts.join('${…}'); if (seen.has(s) || NOT.includes(s) || list.stukken.includes(s)) continue; seen.add(s);
    const level = judge(x); if (level && !covered(x.parts)) report(`js/${f}:${x.line}`, s, level === 2);
  }
}
// Een Engelse tekst mag niet zelf weer een Nederlandse sleutel met andere vertaling zijn.
for (const en of Object.values(list.teksten)) if (!en.includes('{')) { const again = box.PBTaal.find(en); if (again != null && again !== en) { gaps++; console.log(`dubbel vertaald: ${en} -> ${again}`); } }
if (all && doubt.length) console.log('\nMisschien ook tekst:\n' + doubt.join('\n'));
console.log(gaps ? `\n${gaps} zonder Engels. Zet ze in js/taal-en.js.` : 'Alles heeft Engels.', doubt.length && !all ? `(${doubt.length} twijfelgevallen: --alles)` : '');
process.exitCode = gaps ? 1 : 0;
