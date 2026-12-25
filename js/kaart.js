// De kaart. PBKaart.maak('map', {...}) geeft een kaart die je bedient zoals een Leaflet-kaart (setView, fitBounds, on, addLayer...).
// Eronder draait MapLibre (WebGL, vloeiend). Lukt dat niet, dan neemt gewoon Leaflet het over, zonder dat de rest er iets van merkt.
// Zoomgetallen zijn altijd die van Leaflet; MapLibre telt er zelf een minder.
(function () {
  'use strict';
  const TEGELS = 'https://tiles.openfreemap.org/planet', IDEE = 'bakken', OVER = 'overzicht', DICHT = 12;   // onder MapLibre-zoom 12 (Leaflet 13) staan er alleen aantallen
  const BRON = '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> © <a href="https://openmaptiles.org" target="_blank" rel="noopener">OpenMapTiles</a>, data <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';
  const OSM = 'Kaart: <a href="https://www.pdok.nl/introductie/-/article/basisregistratie-topografie-achtergrondkaarten-brt-a-" target="_blank" rel="noopener">Kadaster</a>, toiletten © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';
  const media = q => window.matchMedia(q);
  const rustig = () => document.documentElement.hasAttribute('data-rustig') || media('(prefers-reduced-motion: reduce)').matches;   // data-rustig: zelf gekozen bij Instellingen
  const duur = ms => rustig() ? 0 : ms, stil = o => rustig() ? { ...o, animate: false } : o;
  const donker = () => { const t = document.documentElement.dataset.theme; return t ? t === 'dark' : media('(prefers-color-scheme: dark)').matches; };
  const lnglat = p => { p = L.latLng(p); return [p.lng, p.lat]; };
  const rand = o => {   // Leaflet-ruimte rondom -> MapLibre
    const a = L.point(o?.paddingTopLeft || o?.padding || [0, 0]), b = L.point(o?.paddingBottomRight || o?.padding || [0, 0]);
    return { top: a.y, left: a.x, bottom: b.y, right: b.x };
  };

  const Kaart = L.Evented.extend({
    initialize(id, o) {
      this.o = o; this.options = { minZoom: o.minZoom, maxZoom: o.maxZoom }; this._lagen = {}; this._layers = this._lagen; this._gl = {}; this._panes = {}; this._klaar = false; this._rij = []; this._top = new Set();
      this._container = document.getElementById(id);
      // Eerst een lege, lichte kaart met de bakken erop: dan werken de knoppen meteen. De mooie kaart laadt erachter en neemt het over.
      this._startLeaflet(o.center, Math.round(o.zoom), true);
      this.mooi = this._omhoog().catch(e => { console.warn('Kaart: gewone kaart,', e?.message); this._tegels(); this._opnieuw(); return false; });
      L.Map.prototype._initControlPos.call(this);
      this.attributionControl = L.control.attribution({ position: 'topleft', prefix: false }).addTo(this);
      this.attributionControl.addAttribution(BRON); if (this._gewoon) this._tegels();
      // De bronvermelding klapt na vijf seconden in tot een kleine ⓘ; tikken laat hem weer zien. Weghalen mag niet van OpenStreetMap.
      const bron = this.attributionControl.getContainer(); let klok;
      const dicht = d => {
        clearTimeout(klok); bron.classList.toggle('bron-dicht', d); if (!d) klok = setTimeout(dicht, 5000, true);
        if (d) { bron.setAttribute('role', 'button'); bron.setAttribute('aria-label', 'Kaartgegevens'); } else { bron.removeAttribute('role'); bron.removeAttribute('aria-label'); }
      };
      bron.tabIndex = 0; bron.title = 'Kaartgegevens';
      bron.addEventListener('click', () => { if (bron.classList.contains('bron-dicht')) dicht(false); });
      bron.addEventListener('keydown', e => { if (e.target === bron && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); dicht(!bron.classList.contains('bron-dicht')); } });
      dicht(false);
      const thema = () => { const d = donker(); if (d === this._donker) return; this._donker = d; this._verf(); this.fire('thema'); };
      this._donker = donker();
      new MutationObserver(thema).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
      media('(prefers-color-scheme: dark)').addEventListener?.('change', thema);
      const weer = () => { if (this._opgegeven && !this.gl && !document.hidden) { this._opgegeven = false; this._opnieuw(4); } };
      addEventListener('online', weer); document.addEventListener('visibilitychange', weer);
    },

    // ---------- MapLibre ----------
    // Haalt MapLibre op, maakt de kaart onder de lichte kaart klaar en wisselt pas als er iets te zien is.
    async _omhoog() {
      if (new URLSearchParams(location.search).get('kaart') === 'simpel' || !window.PBStijl) throw new Error('zo gevraagd');
      const plaatjes = this._beeld ? null : this._plaatjes(); plaatjes?.catch(() => {});   // meteen ophalen, terwijl MapLibre nog laadt
      if (!window.maplibregl) {
        await new Promise(ok => requestAnimationFrame(() => setTimeout(ok, 0)));   // eerst het scherm tekenen
        const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'vendor/maplibre-gl.css'; document.head.prepend(css);
        await new Promise((ok, no) => { const x = document.createElement('script'); x.src = 'vendor/maplibre-gl-csp.js'; x.onload = ok; x.onerror = () => no(new Error('MapLibre laden lukt niet')); document.head.append(x); });
      }
      const gl = this._maakGL(this.lf.getCenter(), this.lf.getZoom()); if (!gl) throw new Error('geen WebGL');
      try {
        await new Promise((ok, no) => { if (gl.isStyleLoaded()) ok(); else gl.once('style.load', ok); setTimeout(() => no(new Error('stijl duurt te lang')), 15000); });
        await plaatjes;
        await new Promise(ok => { gl.once('idle', ok); setTimeout(ok, 1500); });   // kaartbeeld is er, of we wachten er niet langer op
        while (this._vinger || this.lf._animatingZoom || this.lf._panAnim?._inProgress) await new Promise(ok => setTimeout(ok, 80));   // niet wisselen terwijl je schuift
      } catch (e) { try { gl.remove(); } catch { /* al weg */ } gl._vak.remove(); throw e; }
      this._wissel(gl); return true;
    },
    _wissel(gl) {
      const lf = this.lf, c = lf.getCenter(), z = lf.getZoom(), lagen = [...this._top];
      for (const l of lagen) lf.removeLayer(l);
      this.lf = null; this.gl = gl; this.engine = 'maplibre'; this._klaar = true; this._tegel = null; this._gezet = false; this._verfd = ''; this._over = null; this._nummers = null;
      if (this._gewoon) { this._gewoon = false; this.attributionControl?.removeAttribution(OSM).addAttribution(BRON); }
      gl.jumpTo({ center: lnglat(c), zoom: z - 1 });
      for (const [n, p] of Object.entries(this._panes)) { const d = document.createElement('div'); d.style.zIndex = p.style.zIndex; this._panes[n] = d; }
      for (const l of lagen) this.addLayer(l);
      this._verf(); this._bewaak(gl); this.fire('engine'); this.fire('moveend');
      requestAnimationFrame(() => requestAnimationFrame(() => { const v = lf.getContainer(); lf.off(); lf.remove(); v.remove(); }));
    },
    _maakGL(c, z) {
      const o = this.o, box = this._vak(), b = L.latLngBounds(o.maxBounds).pad(.2);
      let gl;
      try {
        maplibregl.setWorkerUrl(new URL('vendor/maplibre-gl-csp-worker.js', document.baseURI).href);
        gl = new maplibregl.Map({
          container: box, style: this._stijl(), center: lnglat(c), zoom: z - 1, minZoom: o.minZoom - 1, maxZoom: o.maxZoom - 1,
          maxBounds: [[b.getWest(), b.getSouth()], [b.getEast(), b.getNorth()]], renderWorldCopies: false, attributionControl: false, fadeDuration: 180,
          dragRotate: false, pitchWithRotate: false, touchPitch: false, maxPitch: 0, maxTileCacheSize: 80, pixelRatio: Math.min(devicePixelRatio || 1, 2), clickTolerance: 6,
          canvasContextAttributes: { antialias: false, powerPreference: 'default' }, locale: { 'Map.Title': 'Kaart met toiletten. Gebruik Toiletten voor een lijst.' }
        });
      } catch (e) { console.warn('Kaart: geen WebGL', e?.message); box.remove(); return null; }
      gl._vak = box; gl.on('sourcedata', e => { if (e.sourceId === 'ofm' && e.tile?.state === 'loaded') gl._goed = true; });
      gl.on('error', e => { if (this.gl !== gl) console.warn('Kaart (laden):', e.error?.message); });   // zolang de lichte kaart er nog voor staat
      gl.touchZoomRotate.disableRotation(); gl.keyboard.disableRotation();
      gl.dragPan.disable(); gl.dragPan.enable({ linearity: .3, deceleration: 2100, maxSpeed: 1500, easing: t => 1 - (1 - t) ** 3 });
      for (const n of ['movestart', 'move', 'moveend', 'zoomstart', 'zoom', 'zoomend', 'dragstart', 'drag', 'dragend', 'resize', 'load'])
        gl.on(n, e => { if (this.gl === gl) this.fire(n, { originalEvent: e.originalEvent }); });
      const muis = (n, e) => this.gl === gl && this.fire(n, { latlng: L.latLng(e.lngLat.lat, e.lngLat.lng), containerPoint: L.point(e.point.x, e.point.y), originalEvent: e.originalEvent });
      gl.on('click', e => { if (this.gl === gl && !this._raak(e)) muis('click', e); });
      gl.on('contextmenu', e => muis('contextmenu', e));
      gl.on('dblclick', e => muis('dblclick', e));
      gl.on('mousemove', e => { if (this.gl === gl && !gl.isMoving()) gl.getCanvas().style.cursor = this._onder(e.point, 2).length ? 'pointer' : ''; });
      return gl;
    },
    _vak() { const d = document.createElement('div'); d.className = 'kaartvak leaflet-container'; this._container.prepend(d); return d; },
    // De gewone kaartbeelden: alleen als de mooie kaart niet kan.
    _tegels() {
      this._gewoon = true; if (!this.lf || this._tegel || !this.attributionControl) return; this._tegel = L.tileLayer('https://service.pdok.nl/brt/achtergrondkaart/wmts/v2_0/pastel/EPSG:3857/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(this.lf);
      this.attributionControl.removeAttribution(BRON).addAttribution(OSM);
    },
    _straks(f) { if (this._klaar) f(); else this._rij.push(f); },
    _stijl() {
      const lagen = PBStijl.maak(donker(), this.o.namen), leeg = { type: 'FeatureCollection', features: [] };
      return { version: 8, sources: { ofm: { type: 'vector', url: TEGELS }, [IDEE]: { type: 'geojson', data: leeg, cluster: this.o.groepjes !== 'uit', clusterRadius: 48, clusterMinPoints: 3, clusterMaxZoom: 16, maxzoom: 18, tolerance: 0 },
        [OVER]: { type: 'geojson', data: leeg, cluster: true, clusterRadius: 104, clusterMaxZoom: DICHT, maxzoom: DICHT + 1, clusterProperties: { n: ['+', ['get', 'n']] } } },
        transition: { duration: rustig() ? 0 : 250, delay: 0 },
        layers: [...lagen, ...this._baklagen()] };
    },
    _baklagen() {
      const veel = ['step', ['get', 'point_count'], 15, 10, 18, 50, 21, 200, 24];
      const n = ['get', 'n'], groot = ['interpolate', ['linear'], ['log10', n], 0, 13, 2, 16, 4, 21, 5, 25];
      return [
        { id: 'groep-schaduw', type: 'circle', source: IDEE, minzoom: DICHT, filter: ['has', 'point_count'], paint: { 'circle-radius': ['+', veel, 5], 'circle-color': '#06140e', 'circle-opacity': .3, 'circle-blur': .55, 'circle-translate': [0, 2] } },
        { id: 'groep', type: 'circle', source: IDEE, minzoom: DICHT, filter: ['has', 'point_count'], paint: { 'circle-radius': veel, 'circle-color': '#0a7a50', 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2.5 } },
        { id: 'groep-tekst', type: 'symbol', source: IDEE, minzoom: DICHT, filter: ['has', 'point_count'], layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-font': PBStijl.VET, 'text-size': 15, 'text-allow-overlap': true }, paint: { 'text-color': '#ffffff' } },
        { id: 'bak', type: 'symbol', source: IDEE, minzoom: DICHT, filter: ['!', ['has', 'point_count']], layout: { 'icon-image': ['get', 'beeld'], 'icon-anchor': ['case', ['==', ['slice', ['get', 'beeld'], 0, 4], 'plek'], 'center', 'bottom'], 'icon-offset': [0, 2], 'icon-allow-overlap': true, 'icon-size': ['interpolate', ['linear'], ['zoom'], 11, .6, 14, .72, 16, .84, 18, .95], 'symbol-z-order': 'viewport-y' } },
        { id: 'over-schaduw', type: 'circle', source: OVER, maxzoom: DICHT, paint: { 'circle-radius': ['+', groot, 4], 'circle-color': '#06140e', 'circle-opacity': .28, 'circle-blur': .55, 'circle-translate': [0, 2] } },
        { id: 'over', type: 'circle', source: OVER, maxzoom: DICHT, paint: { 'circle-radius': groot, 'circle-color': '#0a7a50', 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2.5 } },
        { id: 'over-tekst', type: 'symbol', source: OVER, maxzoom: DICHT, layout: { 'text-field': ['case', ['<', n, 1000], ['to-string', n], ['<', n, 9950], ['concat', ['number-format', ['/', n, 1000], { locale: 'nl', 'max-fraction-digits': 1 }], 'k'], ['concat', ['to-string', ['round', ['/', n, 1000]]], 'k']], 'text-font': PBStijl.VET, 'text-size': 13, 'text-allow-overlap': true }, paint: { 'text-color': '#ffffff' } }
      ];
    },
    // Bakken samenvoegen tot een rondje: 'aan' of 'uit'. Werkt meteen. Ver uitgezoomd blijven het altijd aantallen.
    groepjes(v) {
      if (this.o.groepjes === v) return; this.o.groepjes = v;
      this._straks(() => this.gl?.getSource(IDEE).setClusterOptions({ cluster: v !== 'uit' })); this.fire('groepjes');
    },
    namen(n) { this.o.namen = n; this._straks(() => { for (const l of PBStijl.maak(donker(), n)) if (/^(straat|weg)naam$/.test(l.id)) this.gl?.setLayoutProperty(l.id, 'text-size', l.layout['text-size']); }); },   // grootte van de straatnamen
    _verf() {   // ander thema: alleen kleuren wisselen, de kaart blijft staan
      const gl = this.gl; if (!gl) return;
      this._straks(() => { for (const l of PBStijl.maak(donker())) for (const [k, v] of Object.entries(l.paint)) if (/color/.test(k)) gl.setPaintProperty(l.id, k, v); for (const l of Object.values(this._lagen)) if (l.options?.className && l instanceof L.Path) l.redraw(); });
    },
    // De bakplaatjes een keer scherp tekenen; daarna plakt de videochip ze duizenden keren.
    async _plaatjes() {
      const S = 3, namen = this.o.icons, uit = {};
      await Promise.all(Object.entries(namen).map(async ([n, url]) => {
        const r = await fetch(url); if (!r.ok) throw new Error(url);
        const svg = (await r.text()).replace('<svg ', `<svg width="${48 * S}" height="${48 * S}" `), img = new Image();
        await new Promise((ok, no) => { img.onload = ok; img.onerror = () => no(new Error(n)); img.src = 'data:image/svg+xml,' + encodeURIComponent(svg); });
        uit[n] = img;
      }));
      this._beeld = uit; this._S = S;
    },
    _maakBeeld(types) {
      const id = types.join('+'), gl = this.gl, S = this._S; if (gl.hasImage(id)) return id;
      const c = document.createElement('canvas'); c.width = (38 * types.length + 10) * S; c.height = 48 * S;
      const x = c.getContext('2d', { willReadFrequently: true });
      types.forEach((t, i) => x.drawImage(this._beeld[t], 38 * i * S, 0, 48 * S, 48 * S));
      gl.addImage(id, x.getImageData(0, 0, c.width, c.height), { pixelRatio: S }); return id;
    },
    // Bakken of plekken op de kaart zetten. delen: lijsten [{lat, lon, id}] die hetzelfde blijven zolang er niets verandert.
    // De omzetting per lijst bewaren we, dus schuiven over de kaart kost bijna niets. kies(punt): bij een tik. weg: staat er al los op.
    toonPunten(delen, { kleur, inkt, kies, zacht, beeld, weg }) {
      this._kies = kies; const oud = this._delen || [], zelfde = oud.length === delen.length && delen.every((d, i) => d === oud[i]); this._delen = delen;
      this._straks(() => {
        const gl = this.gl; if (!gl || this._delen !== delen) return;
        if (!zelfde || !this._gezet) {
          this._gezet = true; const alles = []; this._nummers ||= new WeakMap(); this._lijsten ||= new Map(); this._lijsten.clear();
          for (const d of delen) {
            let x = this._nummers.get(d);
            if (!x) { const nr = this._nr = (this._nr || 0) + 1; x = { nr, f: d.map((b, i) => ({ type: 'Feature', properties: { d: nr, i, id: b.id, beeld: this._maakBeeld(beeld(b)) }, geometry: { type: 'Point', coordinates: [b.lon, b.lat] } })) }; this._nummers.set(d, x); }
            this._lijsten.set(x.nr, d); for (const f of x.f) alles.push(f);
          }
          gl.getSource(IDEE).setData({ type: 'FeatureCollection', features: alles });
        }
        const verf = [kleur, inkt, zacht ? .4 : 1, weg || ''].join(); if (verf === this._verfd) return; this._verfd = verf;
        gl.setPaintProperty('groep', 'circle-color', kleur); gl.setPaintProperty('groep-tekst', 'text-color', inkt);
        gl.setFilter('bak', weg ? ['all', ['!', ['has', 'point_count']], ['!=', ['get', 'id'], weg]] : ['!', ['has', 'point_count']]);
        const o = zacht ? .4 : 1; for (const [l, k, v] of [['groep', 'circle-opacity', o], ['groep', 'circle-stroke-opacity', o], ['groep-schaduw', 'circle-opacity', .3 * o], ['groep-tekst', 'text-opacity', o], ['bak', 'icon-opacity', o]]) gl.setPaintProperty(l, k, v);
      });
    },
    // De aantallen als je ver uitzoomt. lijst: [{lat, lon, n}]
    toonOverzicht(lijst, kleur, inkt) {
      if (this._over === lijst && this._overKleur === kleur) return; this._over = lijst; this._overKleur = kleur;
      this._straks(() => {
        const gl = this.gl; if (!gl || this._over !== lijst) return;
        gl.getSource(OVER).setData({ type: 'FeatureCollection', features: lijst.map(c => ({ type: 'Feature', properties: { n: c.n }, geometry: { type: 'Point', coordinates: [c.lon, c.lat] } })) });
        gl.setPaintProperty('over', 'circle-color', kleur); gl.setPaintProperty('over-tekst', 'text-color', inkt);
      });
    },
    bezig() { return !!this.gl?.isMoving(); },
    _onder(p, ruim) {
      const eigen = Object.values(this._gl).filter(x => x.klik).map(x => x.id).filter(id => this.gl.getLayer(id));
      return this.gl.queryRenderedFeatures([[p.x - ruim, p.y - ruim], [p.x + ruim, p.y + ruim]], { layers: ['groep', 'bak', 'over', ...eigen] });
    },
    _raak(e) {
      if (!this._klaar) return false;
      const gl = this.gl, ver = f => { const q = gl.project(f.geometry.coordinates); return Math.hypot(q.x - e.point.x, q.y - (f.layer.id === 'bak' && !/^plek/.test(f.properties.beeld) ? 20 : 0) - e.point.y); };
      const alles = this._onder(e.point, 12), punten = alles.filter(f => f.source === IDEE || f.source === OVER).sort((a, b) => ver(a) - ver(b)), f = punten[0];
      if (!f) { const l = alles[0] && this._lagen[alles[0].layer.id.slice(2)]; if (!l) return false; l.fire('click', { latlng: L.latLng(e.lngLat.lat, e.lngLat.lng), originalEvent: e.originalEvent }); return true; }
      if (f.source === OVER) gl.easeTo({ center: f.geometry.coordinates, zoom: Math.min(gl.getZoom() + 2, DICHT + .5), duration: duur(600) });
      else if (f.properties.cluster) gl.getSource(IDEE).getClusterExpansionZoom(f.properties.cluster_id).then(z => gl.easeTo({ center: f.geometry.coordinates, zoom: Math.min(Math.max(z + .3, gl.getZoom() + 1), gl.getMaxZoom()), duration: duur(550) }), () => {});
      else { const b = this._lijsten?.get(f.properties.d)?.[f.properties.i]; if (b) this._kies?.(b); }
      return true;
    },
    // Werkt de kaartdienst niet, dan schakelen we over op Leaflet. Zonder internet wachten we: dan helpt overschakelen niet.
    _bewaak(gl) {
      let goed = !!gl._goed, fout = 0, timer;
      const online = () => navigator.onLine !== false && !document.hidden, klok = () => { clearTimeout(timer); timer = setTimeout(() => { if (!goed && this.gl === gl) { if (online()) this._terug('kaartdienst reageert niet'); else klok(); } }, 12000); };
      if (!goed) klok();
      gl.on('sourcedata', e => { if (e.sourceId === 'ofm' && e.tile && e.tile.state === 'loaded') { goed = true; fout = 0; clearTimeout(timer); } });
      gl.on('error', e => {
        if (e.sourceId !== 'ofm') return console.warn('Kaart:', e.error?.message);
        if (navigator.onLine === false) return;
        if (!e.tile ? !goed : ++fout >= 8) this._terug(e.error?.message);
      });
      addEventListener('online', () => { if (this.gl === gl) { fout = 0; if (!goed) klok(); gl.getSource('ofm')?.setUrl(TEGELS); } });
      let kwijt, weg = false;
      gl.on('webglcontextlost', () => { const kijk = () => { if (this.gl !== gl) return; if (document.hidden) { weg = true; kwijt = setTimeout(kijk, 1500); } else if (weg) { weg = false; kwijt = setTimeout(kijk, 4000); } else this._terug('WebGL viel weg'); }; clearTimeout(kwijt); kwijt = setTimeout(kijk, 4000); });
      gl.on('webglcontextrestored', () => clearTimeout(kwijt));
    },
    _terug(reden) {
      const gl = this.gl; if (!gl) return;
      console.warn('Kaart: overgeschakeld op de gewone kaart.', reden);
      const d = gl.isMoving() && this._doel, c = d ? L.latLng(d.center[1], d.center[0]) : this.getCenter(), z = Math.round(d ? d.zoom + 1 : this.getZoom()), lagen = Object.values(this._lagen);
      for (const l of lagen) this._glWeg(l);
      this.gl = null; this._klaar = false; this._rij = []; this._lagen = {};
      try { gl.remove(); } catch { /* al weg */ }
      this._container.querySelector('.kaartvak')?.remove();
      this._tegel = null; this._startLeaflet(c, z);
      for (const [n, p] of Object.entries(this._panes)) this.createPane(n).style.zIndex = p.style.zIndex;
      for (const l of lagen) l._map = l._mapToAdd = null;
      for (const l of lagen) if (this._top.has(l)) this.lf.addLayer(l);
      this.fire('engine'); this.fire('moveend'); this._opnieuw();
    },
    // Na een storing: steeds iets later weer de mooie kaart proberen, alleen als de app in beeld is en er internet is.
    _opnieuw(keer = 0) {
      if (/[?&]kaart=simpel/.test(location.search)) return; if (keer > 5) { this._opgegeven = true; return; }   // straks weer, als er internet is of je terugkomt
      setTimeout(() => {
        if (this.gl) return; if (document.hidden || navigator.onLine === false) return this._opnieuw(keer);
        this._omhoog().catch(() => this._opnieuw(keer + 1));
      }, [3, 10, 30, 60, 120, 300][keer] * 1000);
    },

    // ---------- Leaflet (reserve) ----------
    _startLeaflet(c = this.o.center, z = this.o.zoom, leeg) {
      this.engine = 'leaflet';
      const lf = this.lf = L.map(this._vak(), { zoomControl: false, attributionControl: false, minZoom: this.o.minZoom, maxZoom: this.o.maxZoom, maxBounds: this.o.maxBounds }).setView(c, z);
      for (const n of ['layeradd', 'layerremove']) lf.on(n, e => this.fire(n, { layer: e.layer }));
      { const v = lf.getContainer(); v.addEventListener('touchstart', () => { this._vinger = true; }, { passive: true }); for (const n of ['touchend', 'touchcancel']) v.addEventListener(n, e => { if (!e.touches.length) this._vinger = false; }, { passive: true }); v.addEventListener('mousedown', () => { this._vinger = true; }); addEventListener('mouseup', () => { this._vinger = false; }); }
      if (!leeg) this._tegels();
      for (const n of ['movestart', 'move', 'moveend', 'zoomstart', 'zoom', 'zoomend', 'dragstart', 'drag', 'dragend', 'resize', 'click', 'contextmenu', 'dblclick'])
        lf.on(n, e => this.fire(n, { latlng: e.latlng, containerPoint: e.containerPoint, originalEvent: e.originalEvent }));
    },

    // ---------- lagen van Leaflet (L.marker, L.polyline, L.polygon, L.circle, L.layerGroup) ----------
    addLayer(l) {
      this._top.add(l); if (this.lf) { this.lf.addLayer(l); return this; }
      const id = L.stamp(l); if (this._lagen[id]) return this;
      this._lagen[id] = l;
      l._mapToAdd = this;
      if (l instanceof L.LayerGroup) { l._map = this; l.eachLayer(x => { const had = this._top.has(x); this.addLayer(x); if (!had) this._top.delete(x); }); } else this._glErbij(l, id);
      l.fire('add'); this.fire('layeradd', { layer: l }); return this;
    },
    removeLayer(l) {
      this._top.delete(l); if (this.lf) { this.lf.removeLayer(l); return this; }
      const id = L.stamp(l); if (!this._lagen[id]) return this;
      delete this._lagen[id];
      if (l instanceof L.LayerGroup) { l.eachLayer(x => this.removeLayer(x)); l._map = null; } else this._glWeg(l);
      l._mapToAdd = null; l.fire('remove'); this.fire('layerremove', { layer: l }); return this;
    },
    hasLayer(l) { return this.lf ? this.lf.hasLayer(l) : !!l && L.stamp(l) in this._lagen; },
    eachLayer(f, c) { if (this.lf) this.lf.eachLayer(f, c); else Object.values(this._lagen).forEach(l => f.call(c, l)); return this; },
    _glErbij(l, id) {
      const gl = this.gl, x = this._gl[id] = { id: 'x-' + id };
      if (l instanceof L.Marker) {
        const punt = document.createElement('div'), zet = () => { const v = +this._panes[l.options.pane]?.style.zIndex; punt.style.zIndex = (l.options.zIndexOffset || 0) + (v ? (v - 600) * 1000 : 0); };
        punt.className = 'kaartpunt'; if (!l.options.interactive) punt.classList.add('stil');
        const beeld = () => {
          const i = l.options.icon.createIcon(); i.title = l.options.title || '';
          if (l.options.interactive) { i.classList.add('leaflet-interactive'); i.setAttribute('role', 'button'); if (l.options.keyboard) i.tabIndex = 0; if (l.options.alt) i.setAttribute('aria-label', l.options.alt); }
          i.style.opacity = l.options.opacity; punt.replaceChildren(i);
        };
        beeld(); zet();
        const m = x.m = new maplibregl.Marker({ element: punt, anchor: 'top-left', draggable: !!l.options.draggable, subpixelPositioning: true }).setLngLat(lnglat(l.getLatLng())).addTo(gl);
        punt.removeAttribute('aria-label'); punt.removeAttribute('role'); punt.removeAttribute('tabindex');
        const tik = e => { e.stopPropagation(); l.fire('click', { latlng: l.getLatLng(), originalEvent: e }); };
        if (l.options.interactive) { punt.addEventListener('click', tik); punt.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tik(e); } }); }
        x.move = () => m.setLngLat(lnglat(l.getLatLng())); l.on('move', x.move);
        for (const n of ['dragstart', 'drag', 'dragend']) m.on(n, () => { const p = m.getLngLat(); l._latlng = L.latLng(p.lat, p.lng); l.fire(n, { latlng: l._latlng }); });
        x.eigen = { setIcon(i) { l.options.icon = i; beeld(); return l; }, setZIndexOffset(z) { l.options.zIndexOffset = z; zet(); return l; }, setOpacity(o) { l.options.opacity = o; beeld(); return l; }, getElement: () => punt.firstChild };
      } else if (l instanceof L.Path) {
        const rond = l instanceof L.CircleMarker, meters = l instanceof L.Circle;
        x.klik = !!l.options.interactive;
        const vorm = () => rond ? { type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: lnglat(l.getLatLng()) } } : l.toGeoJSON();
        const lagen = () => {
          const o = L.extend({}, l.options, this._klasse(l.options.className)), streep = o.dashArray && String(o.dashArray).split(/[ ,]+/).map(n => Math.max(0, +n / o.weight));
          if (rond) return [{ id: x.id, type: 'circle', paint: { 'circle-radius': meters ? PBStijl.straal(l.getRadius(), l.getLatLng().lat) : l.getRadius(), 'circle-pitch-alignment': 'map', 'circle-color': o.fillColor || o.color, 'circle-opacity': o.fill === false ? 0 : o.fillOpacity, 'circle-stroke-color': o.color, 'circle-stroke-width': o.stroke === false ? 0 : o.weight, 'circle-stroke-opacity': o.opacity } }];
          const r = [{ id: x.id, type: 'line', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': o.color, 'line-width': o.stroke === false ? 0 : o.weight, 'line-opacity': o.opacity, ...(streep && { 'line-dasharray': streep }) } }];
          if (l instanceof L.Polygon) r.unshift({ id: x.id + '-vlak', type: 'fill', paint: { 'fill-color': o.fillColor || o.color, 'fill-opacity': o.fillOpacity } });
          return r;
        };
        const bij = () => { const s = this.gl === gl && gl.style && this._gl[id] === x && gl.getSource(x.id); if (!s) return; s.setData(vorm()); for (const g of lagen()) for (const [k, v] of Object.entries(g.paint)) gl.setPaintProperty(g.id, k, v); };
        this._straks(() => { if (this._gl[id] !== x) return; gl.addSource(x.id, { type: 'geojson', data: vorm() }); for (const g of lagen()) gl.addLayer({ ...g, source: x.id }, PBStijl.VOOR); });
        x.eigen = { redraw() { bij(); return l; }, setStyle(o) { L.Util.setOptions(l, o); bij(); return l; } };
      } else { console.warn('Kaart: deze laag kan alleen op de gewone kaart'); return; }
      Object.assign(l, x.eigen);
    },
    // Een lijn mag zijn kleur ook uit css halen (className met stroke), net als bij Leaflet.
    _klasse(naam) {
      if (!naam) return {};
      const NS = 'http://www.w3.org/2000/svg', d = document.createElement('div'), s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
      d.className = 'leaflet-overlay-pane'; d.style.display = 'none'; p.setAttribute('class', naam); s.append(p); d.append(s); this._container.append(d);
      const c = getComputedStyle(p), uit = c.stroke && c.stroke !== 'none' ? { color: c.stroke, opacity: +c.strokeOpacity } : {}; d.remove(); return uit;
    },
    _glWeg(l) {
      const id = L.stamp(l), x = this._gl[id], gl = this.gl; if (!x) return; delete this._gl[id];
      for (const k in x.eigen) delete l[k];   // de gewone Leaflet-functies komen weer terug
      if (x.move) l.off('move', x.move);
      x.m?.remove();
      if (gl?.style && this._klaar) { for (const n of [x.id, x.id + '-vlak']) if (gl.getLayer(n)) gl.removeLayer(n); if (gl.getSource(x.id)) gl.removeSource(x.id); }
    },

    // ---------- bewegen ----------
    setView(c, z, o = {}) {
      if (this.lf) { this.lf.setView(c, z, stil(o)); return this; }
      const doel = { center: lnglat(c), zoom: (z ?? this.getZoom()) - 1 };
      if (o.animate === false || rustig()) this.gl.jumpTo(doel); else this._glij(doel); return this;
    },
    _glij(doel) {   // dichtbij: rustig schuiven, ver weg: met een boog erheen
      this._doel = doel; const gl = this.gl, a = gl.project(doel.center), m = gl.getContainer(), ver = Math.hypot(a.x - m.clientWidth / 2, a.y - m.clientHeight / 2) / Math.max(m.clientWidth, m.clientHeight, 1);
      // Van heel Nederland naar je straat: niet door tien zoomstappen heen bewegen (dat laadt en tekent alles ertussen), maar erheen springen en rustig landen.
      const z = doel.zoom - gl.getZoom();
      if (Math.abs(z) > 3 || ver > 8) { gl.jumpTo({ center: doel.center, zoom: doel.zoom - Math.sign(z || 1) * .8 }); gl.easeTo({ ...doel, duration: 420, easing: t => 1 - (1 - t) ** 3 }); return; }
      if (ver < 2.5) gl.easeTo({ ...doel, duration: 650, easing: t => 1 - (1 - t) ** 3 }); else gl.flyTo({ ...doel, maxDuration: 1800, curve: 1.3 });
    },
    flyTo(c, z, o) { if (rustig()) return this.setView(c, z); if (this.lf) { this.lf.flyTo(c, z, o); return this; } this._glij({ center: lnglat(c), zoom: (z ?? this.getZoom()) - 1 }); return this; },
    panTo(c, o) { return this.setView(c, this.getZoom(), o); },
    panBy(p, o) { if (this.lf) this.lf.panBy(p, stil(o)); else { p = L.point(p); this.gl.panBy([p.x, p.y], { duration: o?.animate === false ? 0 : duur(350) }); } return this; },
    setZoom(z, o) { return this.setView(this.getCenter(), z, o); },
    zoomIn(n = 1) { return this.setZoom(this.getZoom() + n); },
    zoomOut(n = 1) { return this.setZoom(this.getZoom() - n); },
    fitBounds(b, o = {}) {
      if (this.lf) { this.lf.fitBounds(b, stil(o)); return this; }
      b = L.latLngBounds(b);
      const c = this.gl.cameraForBounds([[b.getWest(), b.getSouth()], [b.getEast(), b.getNorth()]], { padding: rand(o), maxZoom: (o.maxZoom ?? this.o.maxZoom) - 1 });
      if (!c) return this;
      if (o.animate === false || rustig()) this.gl.jumpTo(c); else this._glij({ center: lnglat([c.center.lat, c.center.lng]), zoom: c.zoom }); return this;
    },
    flyToBounds(b, o) { return this.fitBounds(b, o); },
    panInside(p, o = {}) {   // schuift net genoeg om dit punt vrij in beeld te krijgen
      if (this.lf) { this.lf.panInside(p, stil(o)); return this; }
      const q = this.latLngToContainerPoint(p), s = this.getSize(), r = rand(o), dx = q.x < r.left ? q.x - r.left : Math.max(0, q.x - (s.x - r.right)), dy = q.y < r.top ? q.y - r.top : Math.max(0, q.y - (s.y - r.bottom));
      return dx || dy ? this.panBy([dx, dy]) : this;
    },
    stop() { (this.lf || this.gl).stop(); return this; },
    invalidateSize(o) { if (this.lf) this.lf.invalidateSize(o); else this.gl.resize(); return this; },

    // ---------- opvragen ----------
    getCenter() { if (this.lf) return this.lf.getCenter(); const c = this.gl.getCenter(); return L.latLng(c.lat, c.lng); },
    getZoom() { return this.lf ? this.lf.getZoom() : this.gl.getZoom() + 1; },
    getMinZoom() { return this.o.minZoom; }, getMaxZoom() { return this.o.maxZoom; },
    getBounds() { if (this.lf) return this.lf.getBounds(); const b = this.gl.getBounds(); return L.latLngBounds([b.getSouth(), b.getWest()], [b.getNorth(), b.getEast()]); },
    getSize() { if (this.lf) return this.lf.getSize(); const e = this._container; return L.point(e.clientWidth, e.clientHeight); },
    getContainer() { return this._container; },
    createPane(n) { const p = this.lf ? this.lf.createPane(n) : document.createElement('div'); return this._panes[n] = p; },
    getPane(n) { return this.lf ? this.lf.getPane(n) : this._panes[n] || this.gl.getCanvasContainer(); },
    project(p, z = this.getZoom()) { return L.CRS.EPSG3857.latLngToPoint(L.latLng(p), z); },
    unproject(p, z = this.getZoom()) { return L.CRS.EPSG3857.pointToLatLng(L.point(p), z); },
    latLngToContainerPoint(p) { if (this.lf) return this.lf.latLngToContainerPoint(p); const q = this.gl.project(lnglat(p)); return L.point(q.x, q.y); },
    containerPointToLatLng(p) { if (this.lf) return this.lf.containerPointToLatLng(p); p = L.point(p); const c = this.gl.unproject([p.x, p.y]); return L.latLng(c.lat, c.lng); },
    distance(a, b) { return L.CRS.EPSG3857.distance(L.latLng(a), L.latLng(b)); },
    whenReady(f, c) { f.call(c || this, { target: this }); return this; }
  });
  window.PBKaart = { maak: (id, o) => new Kaart(id, o), rustig, donker };
})();
