> Bijgewerkt voor Pinloo: `hideBins`, `only`, `instead`, `log` en de gebeurtenis `thrown` bestaan niet meer. Nieuw: `A.addTab(plaats, id, naam, icoon, maak)`, `A.addStart(volgorde, maak)`, `A.freshStart()`, `A.own`, `A.zetSoort('wc'|'water')`.

# Uitbreidingen
Elke uitbreiding is een eigen bestand `js/x-<naam>.js` (en eventueel `css/x-<naam>.css`), geladen na `js/app.js`. Gebruik `window.PBApp`; pas `app.js` niet aan.
- Bouwen: `el(tag, props, ...kinderen)`, `btn(tekst, icoon, klik, 'hoofd'?)`, `link`, `round`, `tile(soort)`, `ic(naam)`, `addIcon(naam, svgPad)` (24x24, lijnen).
- Rijen bij Instellingen: `keuzerij(naam, waarde, [[waarde, tekst]], kies(waarde), uitleg?)` en `schakelrij(naam, uitleg, aan, zet(aan))`. `zet` mag `false` teruggeven (blijft staan) of een belofte. Volgorde: 80-81 en 83-86 Onderweg, 82 Zoeken, 87-94 Weergave, 95 en hoger regels in `ul.lijst` bij Gegevens en app. Doe bij `on('reset')` je eigen instellingen terug.
- `openPage` op een open pagina legt hem erop; Terug gaat een stap terug.
- Volgorde in Meer: 1-2 account (ook bovenaan Instellingen), 3 andere plekken, 10-49 iets om te doen (bovenaan), 80 en hoger komt vanzelf onder Instellingen (`openSettings()`).
- Plek: `addMore(volgorde, v => [nodes])` in Meer, `addCard(volgorde, bak => node|null)` onder in het kaartje (houd dat zeer laag), `addInfo(volgorde, bak => node|null)` boven in Meer info, `openPage(titel, v => ...)`, `action(icoon, titel, uitleg, klik|url)` als regel in `ul.lijst`.
- Gegevens (alleen wat geladen is; eerst `await PBLijst.near(punt, soort, n)` of `PBLijst.need(PBLijst.within(punt, meters))`): `bins` ({lat, lon, types[], id, restricted, dog}), `me`, `from`, `chosen`, `filter`, `log`, `nearest(punt, soort, n)`, `ready` (belofte).
- `target`: waar de wijzer nu naartoe loopt (een bak, toilet of andere plek), of null. Gebruik dit in de wijzer, en niet `chosen`: die is leeg als je naar een toilet loopt. `target.id === chosen?.id` betekent: het is een bak.
- Doen: `choose(bak)`, `show([punten], zoom)`, `find(soort)`, `go(tab)`, `toast(tekst)`, `send(tekst, url)`, `copy`.
- Gebeurtenissen: `on('place'|'choose'|'thrown'|'theme'|'guide', f)` (guide: bak bij start, null bij stop).
- Wijzer starten: `startGuide(plek, { naam, host, nog })`. `host` is het element met je kaartje, `nog()` zegt of de plek nog open staat. Bij een bak laat je het tweede deel weg.
- Wijzer: `steer(f)` met `f(me, bak) => null | { to, left, say }` laat de pijl ergens anders heen wijzen.
- Laden: `skelet(aantal)` geeft grijze regels voor een lijst die nog komt (standaard 5). Zo verspringt er niets. Gebruik geen eigen tekst als 'Laden…'.
- Zelfde kaartje als bij een bak, met `kaartdelen`:
  - `gaan(plek, start)`: de knop 'Loop hierheen' met de kaarten-app ernaast.
  - `rij(nummer, aantal, stap, delen, melden)`: Vorige, Volgende, Delen en Melden. `stap` krijgt -1 of 1.
  - `tel(nummer, aantal)`: '2 van 12'. Het nummer begint bij 0.
  - `keuzes(...keuze(icoon, titel, uitleg, klik|url))`: de regels op een scherm als 'Wat is er mis?'.
  - `naBlader(host, stap)`: zet de focus goed na Vorige of Volgende.
- Route via straten, `window.PBRoute`: `vak(plek)` geeft het vakje voor in je kaartje, `ververs()` werkt afstand en tijd bij, `aan` is true zolang de route op de kaart staat (teken dan zelf geen lijn). Kan ontbreken: schrijf `PBRoute?.`.
- Opslag op het toestel: `const d = PBApp.data('naam', {standaard}); d.v.x = 1; d.save()`.
Regels: eenvoudig Nederlands, geen innerHTML met gegevens van buiten, CSP in index.html, knoppen minstens 44 px, licht en donker, 320 px breed, geen accounts, geen volgers.

## Stijl
Volgorde van laden: `tokens.css`, `style.css`, daarna `css/x-*.css` zoals in `index.html`. Wat later komt, wint.
- `tokens.css`: alle kleuren (licht en donker), maten en letters (`--t1` tot `--t7`, in rem). Gebruik deze namen, geen losse kleuren of px voor letters.
- `style.css`: basis en indeling. `css/x-stijl.css`: het uiterlijk van knoppen, chips, lijsten, kaartje, wijzer en Meer.
- Per deel: `x-kaartje` (kaartje, Melden, wijzer, begint met `kk-`), `x-lijst` (Dichtbij, Afvalhulp, laden, `xl-`), `x-instel` (Instellingen, `in-`), `x-account` (`xa-`), `x-badges` (`xb-`), `x-welkom`, `x-plekken` (toiletten, schakelaar, keuzetegels), `x-gebaren` (vegen en indrukken).
- Klein: `x-route`, `x-rondje`, `x-toevoegen`, `x-check`, `x-melden`, `x-snel`, `x-bronnen`.
- `css/x-stem.css` komt als laatste: grotere letters (`data-tekst`) en meer contrast (`data-contrast`). `x-stem.js` rekent vanaf de lettergrootte van de telefoon.
- Afspraken: ruimte 4, 8, 16 of 24. Hoeken `--r-knop`, `--r` en `--r-blad`. Dikte 400, 600 of 700. Geel alleen voor toevoegen en beloning. Nieuwe klassen krijgen een eigen begin.

## De kaart
`js/kaart.js` toont een vloeiende kaart (MapLibre met tegels van OpenFreeMap). Lukt dat niet, dan komt vanzelf de gewone Leaflet-kaart. Kijk nooit in de html van de kaart: gebruik dit, dat werkt op allebei.
- `const l = PBApp.mapLayer()`: eigen laag. `l.marker({lat, lon}, element, {size, anchor, title, onclick, top})`, `l.line([punten], {color, width, dash, edge})`, `l.clear()`, `l.remove()`. `size` is 44 of [breed, hoog], `dash` bijvoorbeeld '1 12', `edge` een kleur voor een rand.
- `PBApp.hideBins('naam', true | 'zacht' | false)`: bakken en gekozen bak weg, vager, of weer gewoon. Je eigen stip blijft. `PBApp.hideLine('naam', true | false)`: het stippellijntje naar de bak. Zet het altijd zelf weer uit, met dezelfde naam.
- `PBApp.map` werkt als een Leaflet-kaart: `setView`, `panTo`, `panInside`, `fitBounds`, `getCenter`, `getZoom`, `getBounds`, `getSize`, `getContainer`, `project`, `latLngToContainerPoint`, `on`, `off`, `createPane`, `addLayer`, `removeLayer`, `hasLayer`. `getZoom()` kan een kommagetal zijn (16,4): rond zelf af.
- Lagen: `L.marker` met `L.divIcon`, `L.layerGroup`, `L.polyline`, `L.polygon`, `L.circle`, `L.circleMarker`. Niet op de vloeiende kaart: popups, tooltips, `L.tileLayer` en css op `.leaflet-marker-pane` of `.leaflet-overlay-pane` (een kleur via `className` werkt wel).
- Gebeurtenissen: `map.on('thema')` (licht of donker), `map.on('engine')` (overgeschakeld op Leaflet). `map.engine` is 'maplibre' of 'leaflet', `map.gl` de echte MapLibre-kaart of null.
- `map.groepjes('aan' | 'uit')`: bakken samenvoegen tot rondjes, werkt meteen. `PBKaart.rustig()`: true als iemand minder beweging wil (telefoon of `data-rustig` op html).
- `on('naast')`: er is naast alles op de kaart getikt (na een kwart tel, dus niet bij dubbel tikken).
- Testen van de gewone kaart: zet `?kaart=simpel` achter het adres.
