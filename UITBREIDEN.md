# Uitbreidingen
Elke uitbreiding is een eigen bestand `js/x-<naam>.js` (en eventueel `css/x-<naam>.css`), geladen na `js/app.js`. Gebruik `window.PBApp`; pas `app.js` niet aan.
- Bouwen: `el(tag, props, ...kinderen)`, `btn(tekst, icoon, klik, 'hoofd'?)`, `link`, `round`, `tile(soort)`, `ic(naam)`, `addIcon(naam, svgPad)` (24x24, lijnen).
- Volgorde in Meer: 10-49 iets om te doen (bovenaan), 80 en hoger komt vanzelf onder Instellingen (`openSettings()`).
- Plek: `addMore(volgorde, v => [nodes])` in Meer, `addCard(volgorde, bak => node|null)` onder in het bakkaartje (houd dat zeer laag), `openPage(titel, v => ...)`, `action(icoon, titel, uitleg, klik|url)` als regel in `ul.lijst`.
- Gegevens (alleen wat geladen is; eerst `await PBLijst.near(punt, soort, n)` of `PBLijst.need(PBLijst.within(punt, meters))`): `bins` ({lat, lon, types[], id, restricted, dog}), `me`, `from`, `chosen`, `filter`, `log`, `nearest(punt, soort, n)`, `ready` (belofte).
- Doen: `choose(bak)`, `show([punten], zoom)`, `find(soort)`, `go(tab)`, `toast(tekst)`, `send(tekst, url)`, `copy`.
- Gebeurtenissen: `on('place'|'choose'|'thrown'|'theme'|'guide', f)` (guide: bak bij start, null bij stop).
- Wijzer: `steer(f)` met `f(me, bak) => null | { to, left, say }` laat de pijl ergens anders heen wijzen.
- Opslag op het toestel: `const d = PBApp.data('naam', {standaard}); d.v.x = 1; d.save()`.
Regels: eenvoudig Nederlands, geen innerHTML met gegevens van buiten, CSP in index.html, knoppen minstens 44 px, licht en donker, 320 px breed, geen accounts, geen volgers.

## De kaart
`js/kaart.js` toont een vloeiende kaart (MapLibre met tegels van OpenFreeMap). Lukt dat niet, dan komt vanzelf de gewone Leaflet-kaart. Kijk nooit in de html van de kaart: gebruik dit, dat werkt op allebei.
- `const l = PBApp.mapLayer()`: eigen laag. `l.marker({lat, lon}, element, {size, anchor, title, onclick, top})`, `l.line([punten], {color, width, dash, edge})`, `l.clear()`, `l.remove()`. `size` is 44 of [breed, hoog], `dash` bijvoorbeeld '1 12', `edge` een kleur voor een rand.
- `PBApp.hideBins('naam', true | 'zacht' | false)`: bakken en gekozen bak weg, vager, of weer gewoon. Je eigen stip blijft. `PBApp.hideLine('naam', true | false)`: het stippellijntje naar de bak. Zet het altijd zelf weer uit, met dezelfde naam.
- `PBApp.map` werkt als een Leaflet-kaart: `setView`, `panTo`, `panInside`, `fitBounds`, `getCenter`, `getZoom`, `getBounds`, `getSize`, `getContainer`, `project`, `latLngToContainerPoint`, `on`, `off`, `createPane`, `addLayer`, `removeLayer`, `hasLayer`. `getZoom()` kan een kommagetal zijn (16,4): rond zelf af.
- Lagen: `L.marker` met `L.divIcon`, `L.layerGroup`, `L.polyline`, `L.polygon`, `L.circle`, `L.circleMarker`. Niet op de vloeiende kaart: popups, tooltips, `L.tileLayer` en css op `.leaflet-marker-pane` of `.leaflet-overlay-pane` (een kleur via `className` werkt wel).
- Gebeurtenissen: `map.on('thema')` (licht of donker), `map.on('engine')` (overgeschakeld op Leaflet). `map.engine` is 'maplibre' of 'leaflet', `map.gl` de echte MapLibre-kaart of null.
- Testen van de gewone kaart: zet `?kaart=simpel` achter het adres.
