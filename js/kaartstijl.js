// Hoe de kaart eruitziet: rustige kleuren in het groen van de app, licht en donker.
// Lagen volgens het open OpenMapTiles-schema (openmaptiles.org/schema), tegels van OpenFreeMap.
(function () {
  'use strict';
  const LICHT = {
    land: '#eef2ea', woon: '#e9ede5', werk: '#e6e8e6', gras: '#d6e8cc', bos: '#c3dfb8', zand: '#f4ecd2', park: '#cde6c3', sport: '#c6e3c4', zorg: '#f0e8e4',
    water: '#a8d3e4', beek: '#9acadd', huis: '#dde2d8', huisrand: '#cbd3c7', straat: '#ffffff', straatrand: '#cfd8ce', weg: '#fff4cf', wegrand: '#dccf9d', snel: '#ffe39a', snelrand: '#d3b663',
    pad: '#a9b9a5', plein: '#f8faf5', spoor: '#a7b2ac', tekst: '#2b3b34', bij: '#52625b', rand: '#ffffff', watertekst: '#2a6680', groentekst: '#2f6a3c', nummer: '#66756d'
  };
  const DONKER = {
    land: '#17241f', woon: '#1a2823', werk: '#1c2927', gras: '#1c3426', bos: '#1b3a28', zand: '#2f2f24', park: '#1d3d2b', sport: '#1f4231', zorg: '#262b2a',
    water: '#123a4c', beek: '#174558', huis: '#22332c', huisrand: '#2f443b', straat: '#3a4f46', straatrand: '#101a16', weg: '#54685a', wegrand: '#111b17', snel: '#76704a', snelrand: '#14170f',
    pad: '#4f665b', plein: '#2b3d36', spoor: '#5d7168', tekst: '#e3ede8', bij: '#adbfb6', rand: '#13201b', watertekst: '#8cc4dc', groentekst: '#93cfa2', nummer: '#93a69d'
  };
  // Letters komen van het toestel zelf (geen lettertypen downloaden). De eerste naam bepaalt alleen de dikte.
  const VET = ['Kaart Semibold', '-apple-system', 'system-ui', 'Roboto', 'Arial'], GEWOON = ['Kaart Medium', '-apple-system', 'system-ui', 'Roboto', 'Arial'];
  const NAAM = ['coalesce', ['get', 'name:nl'], ['get', 'name:latin'], ['get', 'name']];
  const breed = (...p) => ['interpolate', ['exponential', 1.6], ['zoom'], ...p], glad = (...p) => ['interpolate', ['linear'], ['zoom'], ...p];
  const soort = (...x) => ['in', ['get', 'class'], ['literal', x]], vlak = ['==', ['geometry-type'], 'Polygon'], lijn = ['==', ['geometry-type'], 'LineString'];
  const SNEL = ['motorway', 'trunk'], HOOFD = ['primary', 'secondary', 'tertiary'], KLEIN = ['minor', 'busway', 'raceway', 'service', 'track'];

  // Rekent de straal van een cirkel in meters om naar pixels, op elk zoomniveau precies goed.
  const straal = (m, lat) => { const px = m / (78271.517 * Math.cos(lat * Math.PI / 180)); return ['interpolate', ['exponential', 2], ['zoom'], 0, px, 24, px * 2 ** 24]; };

  function maak(donker) {
    const k = donker ? DONKER : LICHT, rond = { 'line-cap': 'round', 'line-join': 'round' };
    const L = (id, laag, type, filter, paint, layout, extra) => ({ id, type, source: 'ofm', 'source-layer': laag, ...(filter && { filter }), paint, ...(layout && { layout }), ...extra });
    const wit = { 'text-color': k.tekst, 'text-halo-color': k.rand, 'text-halo-width': 1.8, 'text-halo-blur': .3 };
    const w = { klein: breed(12, .4, 14, 2.2, 16, 9, 18, 27), hoofd: breed(10, .8, 13, 3, 16, 14, 18, 36), snel: breed(9, 1, 13, 4.5, 16, 17, 18, 42) };
    const meer = (x, n) => x.map((v, i) => i > 3 && i % 2 === 0 ? v + n : v);
    const tunnel = ['case', ['==', ['get', 'brunnel'], 'tunnel'], .35, 1];
    return [
      { id: 'land', type: 'background', paint: { 'background-color': k.land } },
      L('woon', 'landuse', 'fill', soort('residential', 'suburb', 'quarter', 'neighbourhood'), { 'fill-color': k.woon }),
      L('werk', 'landuse', 'fill', soort('industrial', 'commercial', 'retail', 'garages', 'railway'), { 'fill-color': k.werk }, null, { minzoom: 11 }),
      L('zorg', 'landuse', 'fill', soort('hospital', 'school', 'university', 'college', 'kindergarten'), { 'fill-color': k.zorg }, null, { minzoom: 12 }),
      L('gras', 'landcover', 'fill', soort('grass', 'farmland', 'wetland'), { 'fill-color': k.gras, 'fill-opacity': glad(11, .6, 15, 1) }, null, { minzoom: 9 }),
      L('bos', 'landcover', 'fill', soort('wood'), { 'fill-color': k.bos }),
      L('zand', 'landcover', 'fill', soort('sand'), { 'fill-color': k.zand }),
      L('park', 'park', 'fill', vlak, { 'fill-color': k.park, 'fill-opacity': .45 }, null, { minzoom: 9 }),
      L('sport', 'landuse', 'fill', soort('pitch', 'playground', 'stadium', 'track', 'zoo', 'theme_park', 'cemetery'), { 'fill-color': k.sport }, null, { minzoom: 12 }),
      L('water', 'water', 'fill', ['!=', ['get', 'brunnel'], 'tunnel'], { 'fill-color': k.water }),
      L('beek', 'waterway', 'line', ['!=', ['get', 'brunnel'], 'tunnel'], { 'line-color': k.beek, 'line-width': breed(12, .6, 15, 2, 18, 8) }, rond, { minzoom: 11 }),
      L('huis', 'building', 'fill', null, { 'fill-color': k.huis, 'fill-outline-color': k.huisrand, 'fill-opacity': glad(13.6, 0, 14.6, .9) }, null, { minzoom: 13.5 }),
      L('plein', 'transportation', 'fill', ['all', vlak, soort('path', 'minor', 'service')], { 'fill-color': k.plein }, null, { minzoom: 13 }),
      L('pad', 'transportation', 'line', ['all', lijn, soort('path')], { 'line-color': k.pad, 'line-width': breed(14, .8, 16, 1.6, 18, 3.2), 'line-dasharray': [2.4, 1.6], 'line-opacity': glad(14, 0, 14.8, 1) }, { 'line-join': 'round' }, { minzoom: 14 }),
      L('spoor', 'transportation', 'line', ['all', lijn, soort('rail', 'transit')], { 'line-color': k.spoor, 'line-width': breed(11, .7, 16, 2.4, 18, 4), 'line-opacity': tunnel }, null, { minzoom: 10 }),
      L('straat-rand', 'transportation', 'line', ['all', lijn, soort(...KLEIN)], { 'line-color': k.straatrand, 'line-width': meer(w.klein, 1.6), 'line-opacity': glad(12.5, 0, 13.6, 1) }, rond, { minzoom: 12.5 }),
      L('weg-rand', 'transportation', 'line', ['all', lijn, soort(...HOOFD)], { 'line-color': k.wegrand, 'line-width': meer(w.hoofd, 1.8), 'line-opacity': tunnel }, rond, { minzoom: 9 }),
      L('snel-rand', 'transportation', 'line', ['all', lijn, soort(...SNEL)], { 'line-color': k.snelrand, 'line-width': meer(w.snel, 2), 'line-opacity': tunnel }, rond, { minzoom: 8 }),
      L('straat', 'transportation', 'line', ['all', lijn, soort(...KLEIN)], { 'line-color': k.straat, 'line-width': w.klein }, rond, { minzoom: 12 }),
      L('weg', 'transportation', 'line', ['all', lijn, soort(...HOOFD)], { 'line-color': k.weg, 'line-width': w.hoofd }, rond, { minzoom: 8 }),
      L('snel', 'transportation', 'line', ['all', lijn, soort(...SNEL)], { 'line-color': k.snel, 'line-width': w.snel }, rond),
      // hier komen lijnen en cirkels van de app (zie VOOR in kaart.js)
      L('nummer', 'housenumber', 'symbol', null, { 'text-color': k.nummer, 'text-halo-color': k.rand, 'text-halo-width': 1 }, { 'text-field': ['get', 'housenumber'], 'text-font': GEWOON, 'text-size': 11, 'text-padding': 6 }, { minzoom: 17.3 }),
      L('waternaam', 'waterway', 'symbol', ['has', 'name'], { 'text-color': k.watertekst, 'text-halo-color': k.rand, 'text-halo-width': 1.2 }, { 'symbol-placement': 'line', 'symbol-spacing': 380, 'text-field': NAAM, 'text-font': GEWOON, 'text-size': glad(13, 12, 17, 15), 'text-letter-spacing': .06 }, { minzoom: 13 }),
      L('meernaam', 'water_name', 'symbol', null, { 'text-color': k.watertekst, 'text-halo-color': k.rand, 'text-halo-width': 1.2 }, { 'text-field': NAAM, 'text-font': GEWOON, 'text-size': 13, 'text-max-width': 7 }),
      L('straatnaam', 'transportation_name', 'symbol', ['all', soort(...KLEIN, 'path'), ['has', 'name']], wit, { 'symbol-placement': 'line', 'symbol-spacing': 260, 'text-field': NAAM, 'text-font': VET, 'text-size': glad(14, 11.5, 16, 14, 18, 17), 'text-max-angle': 35, 'text-padding': 3 }, { minzoom: 14.2 }),
      L('wegnaam', 'transportation_name', 'symbol', ['all', soort(...HOOFD, ...SNEL), ['has', 'name']], wit, { 'symbol-placement': 'line', 'symbol-spacing': 300, 'text-field': NAAM, 'text-font': VET, 'text-size': glad(12, 11.5, 16, 15, 18, 18), 'text-max-angle': 35 }, { minzoom: 12.5 }),
      L('groennaam', 'poi', 'symbol', ['all', soort('park'), ['has', 'name']], { 'text-color': k.groentekst, 'text-halo-color': k.rand, 'text-halo-width': 1.4 }, { 'text-field': NAAM, 'text-font': GEWOON, 'text-size': 13, 'text-max-width': 8 }, { minzoom: 14.5 }),
      L('station', 'poi', 'symbol', ['all', soort('railway'), ['==', ['get', 'subclass'], 'station']], { ...wit, 'text-color': k.watertekst }, { 'text-field': ['concat', 'Station ', NAAM], 'text-font': VET, 'text-size': 14, 'text-max-width': 8 }, { minzoom: 13 }),
      L('buurt', 'place', 'symbol', soort('suburb', 'quarter', 'neighbourhood', 'hamlet'), { ...wit, 'text-color': k.bij, 'text-opacity': glad(15.2, 1, 16, 0) }, { 'text-field': NAAM, 'text-font': VET, 'text-size': 13, 'text-max-width': 8, 'text-letter-spacing': .03 }, { minzoom: 12, maxzoom: 16 }),
      L('plaats', 'place', 'symbol', soort('city', 'town', 'village'), { ...wit, 'text-opacity': glad(14.5, 1, 15.3, 0) }, { 'text-field': NAAM, 'text-font': VET, 'text-size': ['match', ['get', 'class'], 'city', 22, 'town', 18, 15], 'text-max-width': 8, 'symbol-sort-key': ['match', ['get', 'class'], 'city', 0, 'town', 1, 2] }, { maxzoom: 15.3 })
    ];
  }
  window.PBStijl = { maak, straal, VET, VOOR: 'nummer' };
})();
