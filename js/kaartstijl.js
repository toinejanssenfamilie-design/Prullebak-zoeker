// Hoe de kaart eruitziet: rustige, lichte kleuren zodat de spelden opvallen, licht en donker.
// Lagen volgens het open OpenMapTiles-schema (openmaptiles.org/schema), tegels van OpenFreeMap.
(function () {
  'use strict';
  // Weinig kleuren: grond, water, groen en straat. Zo vallen de spelden het meest op.
  const LICHT = {
    land: '#f1f0f5', groen: '#d3e8c8', bos: '#cbe2bf', zand: '#f5eedb', water: '#a5d5f2', huis: '#e4e2ec',
    straat: '#ffffff', straatrand: '#d3d0df', weg: '#ffffff', wegrand: '#c2bed3', snel: '#ffe1b8', snelrand: '#e8bd84',
    pad: '#ffffff', plein: '#faf9fd', spoor: '#c6c3d2', tekst: '#2a2740', bij: '#55516c', rand: '#ffffff', watertekst: '#2f74a0', groentekst: '#4a7a45'
  };
  const DONKER = {
    land: '#1c1a28', groen: '#20352a', bos: '#1f3829', zand: '#2e2b26', water: '#153a56', huis: '#272437',
    straat: '#444059', straatrand: '#13111d', weg: '#58536f', wegrand: '#13111d', snel: '#74603f', snelrand: '#17131f',
    pad: '#3a3650', plein: '#2b283b', spoor: '#4a4660', tekst: '#e7e5f2', bij: '#bdb9d0', rand: '#171523', watertekst: '#84bde4', groentekst: '#8fc295'
  };
  // Letters komen van het toestel zelf (geen lettertypen downloaden). De eerste naam bepaalt alleen de dikte.
  const VET = ['Kaart Semibold', '-apple-system', 'system-ui', 'Roboto', 'Arial'], GEWOON = ['Kaart Medium', '-apple-system', 'system-ui', 'Roboto', 'Arial'];
  const NAAM = ['coalesce', ['get', 'name:nl'], ['get', 'name:latin'], ['get', 'name']];
  const breed = (...p) => ['interpolate', ['exponential', 1.6], ['zoom'], ...p], glad = (...p) => ['interpolate', ['linear'], ['zoom'], ...p];
  const soort = (...x) => ['in', ['get', 'class'], ['literal', x]], vlak = ['==', ['geometry-type'], 'Polygon'], lijn = ['==', ['geometry-type'], 'LineString'];
  const SNEL = ['motorway', 'trunk'], HOOFD = ['primary', 'secondary', 'tertiary'], KLEIN = ['minor', 'busway'], ACHTER = ['service', 'track'];

  // Winkelstraten en pleinen zonder auto's (Grote Markt, Kalverstraat) horen er gewoon bij als straat.
  const LOOP = ['all', soort('path'), ['==', ['get', 'subclass'], 'pedestrian']], STRAAT = ['any', soort(...KLEIN), LOOP];

  // Rekent de straal van een cirkel in meters om naar pixels, op elk zoomniveau precies goed.
  const straal = (m, lat) => { const px = m / (78271.517 * Math.cos(lat * Math.PI / 180)); return ['interpolate', ['exponential', 2], ['zoom'], 0, px, 24, px * 2 ** 24]; };

  function maak(donker, namen) {
    const groot = namen === 'groot' ? 1.3 : 1, maat = (...p) => glad(...p.map((x, i) => i % 2 ? Math.round(x * groot * 10) / 10 : x));
    const k = donker ? DONKER : LICHT, rond = { 'line-cap': 'round', 'line-join': 'round' };
    const L = (id, laag, type, filter, paint, layout, extra) => ({ id, type, source: 'ofm', 'source-layer': laag, ...(filter && { filter }), paint, ...(layout && { layout }), ...extra });
    const wit = { 'text-color': k.tekst, 'text-halo-color': k.rand, 'text-halo-width': 1.8, 'text-halo-blur': .3 };
    const w = { klein: breed(12, .4, 14, 2.2, 16, 9, 18, 27), hoofd: breed(10, .8, 13, 3, 16, 14, 18, 36), snel: breed(9, 1, 13, 4.5, 16, 17, 18, 42) };
    const meer = (x, n) => x.map((v, i) => i > 3 && i % 2 === 0 ? v + n : v);
    const tunnel = ['case', ['==', ['get', 'brunnel'], 'tunnel'], .35, 1];
    return [
      { id: 'land', type: 'background', paint: { 'background-color': k.land } },
      L('bos', 'landcover', 'fill', soort('wood'), { 'fill-color': k.bos }),
      L('gras', 'landcover', 'fill', soort('grass', 'wetland'), { 'fill-color': k.groen, 'fill-opacity': glad(11, .5, 14, 1) }, null, { minzoom: 9 }),
      L('zand', 'landcover', 'fill', soort('sand'), { 'fill-color': k.zand }),
      L('sport', 'landuse', 'fill', soort('pitch', 'playground', 'zoo', 'theme_park', 'cemetery'), { 'fill-color': k.groen }, null, { minzoom: 12 }),
      L('water', 'water', 'fill', ['!=', ['get', 'brunnel'], 'tunnel'], { 'fill-color': k.water }),
      L('beek', 'waterway', 'line', ['!=', ['get', 'brunnel'], 'tunnel'], { 'line-color': k.water, 'line-width': breed(12, .6, 15, 2, 18, 8) }, rond, { minzoom: 12 }),
      // Huizen zijn alleen een zachte ondergrond, zonder randjes.
      L('huis', 'building', 'fill', null, { 'fill-color': k.huis, 'fill-antialias': false, 'fill-opacity': glad(14.6, 0, 15.6, 1) }, null, { minzoom: 14.6 }),
      L('plein', 'transportation', 'fill', ['all', vlak, soort('path', 'minor')], { 'fill-color': k.plein }, null, { minzoom: 14 }),
      L('pad', 'transportation', 'line', ['all', lijn, soort('path'), ['!', LOOP]], { 'line-color': k.pad, 'line-width': breed(15, .8, 17, 1.8, 19, 4), 'line-opacity': glad(15, 0, 15.8, 1) }, rond, { minzoom: 15 }),
      L('spoor', 'transportation', 'line', ['all', lijn, soort('rail'), ['!', ['has', 'service']]], { 'line-color': k.spoor, 'line-width': breed(11, .6, 16, 1.8, 18, 3), 'line-opacity': tunnel }, null, { minzoom: 11 }),
      L('straat-rand', 'transportation', 'line', ['all', lijn, STRAAT], { 'line-color': k.straatrand, 'line-width': meer(w.klein, 1.4), 'line-opacity': glad(13, 0, 14, 1) }, rond, { minzoom: 13 }),
      L('weg-rand', 'transportation', 'line', ['all', lijn, soort(...HOOFD)], { 'line-color': k.wegrand, 'line-width': meer(w.hoofd, 1.6), 'line-opacity': tunnel }, rond, { minzoom: 9 }),
      L('snel-rand', 'transportation', 'line', ['all', lijn, soort(...SNEL)], { 'line-color': k.snelrand, 'line-width': meer(w.snel, 1.6), 'line-opacity': tunnel }, rond, { minzoom: 8 }),
      L('steeg', 'transportation', 'line', ['all', lijn, soort(...ACHTER)], { 'line-color': k.straat, 'line-width': breed(15, .8, 17, 4, 19, 12), 'line-opacity': glad(15.2, 0, 16, 1) }, rond, { minzoom: 15.2 }),
      L('straat', 'transportation', 'line', ['all', lijn, STRAAT], { 'line-color': k.straat, 'line-width': w.klein }, rond, { minzoom: 12.5 }),
      L('weg', 'transportation', 'line', ['all', lijn, soort(...HOOFD)], { 'line-color': k.weg, 'line-width': w.hoofd }, rond, { minzoom: 8 }),
      L('snel', 'transportation', 'line', ['all', lijn, soort(...SNEL)], { 'line-color': k.snel, 'line-width': w.snel }, rond),
      // hier komen lijnen en cirkels van de app (zie VOOR in kaart.js)
      L('waternaam', 'waterway', 'symbol', ['all', ['has', 'name'], soort('river', 'canal')], { 'text-color': k.watertekst, 'text-halo-color': k.rand, 'text-halo-width': 1 }, { 'symbol-placement': 'line', 'symbol-spacing': 700, 'text-field': NAAM, 'text-font': GEWOON, 'text-size': 13, 'text-letter-spacing': .06 }, { minzoom: 14 }),
      // Straatnamen: grote wegen eerst, kleine straten pas als je dichtbij kijkt, en niet steeds herhaald.
      L('straatnaam', 'transportation_name', 'symbol', ['all', STRAAT, ['has', 'name']], { ...wit, 'text-color': k.bij }, { 'symbol-placement': 'line', 'symbol-spacing': 420, 'text-field': NAAM, 'text-font': VET, 'text-size': maat(14.6, 11.5, 16, 13, 18, 16), 'text-max-angle': 35, 'text-padding': 4 }, { minzoom: 14.6 }),
      L('wegnaam', 'transportation_name', 'symbol', ['all', soort(...HOOFD), ['has', 'name']], wit, { 'symbol-placement': 'line', 'symbol-spacing': 600, 'text-field': NAAM, 'text-font': VET, 'text-size': maat(13, 12, 18, 16), 'text-max-angle': 30, 'text-padding': 12 }, { minzoom: 13.6 }),
      L('groennaam', 'poi', 'symbol', ['all', soort('park'), ['has', 'name'], ['<=', ['get', 'rank'], 12]], { 'text-color': k.groentekst, 'text-halo-color': k.rand, 'text-halo-width': 1.2 }, { 'text-field': NAAM, 'text-font': GEWOON, 'text-size': 13, 'text-max-width': 8, 'text-padding': 16 }, { minzoom: 15 }),
      L('station', 'poi', 'symbol', ['all', soort('railway'), ['==', ['get', 'subclass'], 'station']], { ...wit, 'text-color': k.watertekst }, { 'text-field': ['concat', 'Station ', NAAM], 'text-font': VET, 'text-size': 14, 'text-max-width': 8 }, { minzoom: 13 }),
      L('buurt', 'place', 'symbol', soort('suburb', 'quarter', 'neighbourhood'), { ...wit, 'text-color': k.bij, 'text-opacity': glad(14.6, 1, 15.2, 0) }, { 'text-field': NAAM, 'text-font': GEWOON, 'text-size': 13, 'text-max-width': 8, 'text-padding': 20 }, { minzoom: 12.5, maxzoom: 15.2 }),
      L('plaats', 'place', 'symbol', soort('city', 'town', 'village'), { ...wit, 'text-opacity': glad(13.6, 1, 14.4, 0) }, { 'text-field': NAAM, 'text-font': VET, 'text-size': ['match', ['get', 'class'], 'city', 21, 'town', 17, 14], 'text-max-width': 8, 'text-padding': 8, 'symbol-sort-key': ['match', ['get', 'class'], 'city', 0, 'town', 1, 2] }, { maxzoom: 14.4 })
    ];
  }
  window.PBStijl = { maak, straal, VET, VOOR: 'waternaam' };
})();
