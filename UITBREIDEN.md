# Uitbreidingen
Elke uitbreiding is een eigen bestand `js/x-<naam>.js` (en eventueel `css/x-<naam>.css`), geladen na `js/app.js`. Gebruik `window.PBApp`; pas `app.js` niet aan.
- Bouwen: `el(tag, props, ...kinderen)`, `btn(tekst, icoon, klik, 'hoofd'?)`, `link`, `round`, `tile(soort)`, `ic(naam)`, `addIcon(naam, svgPad)` (24x24, lijnen).
- Volgorde in Meer: 10-49 iets om te doen (bovenaan), 80 en hoger komt vanzelf onder Instellingen (`openSettings()`).
- Plek: `addMore(volgorde, v => [nodes])` in Meer, `addCard(volgorde, bak => node|null)` onder in het bakkaartje (houd dat zeer laag), `openPage(titel, v => ...)`, `action(icoon, titel, uitleg, klik|url)` als regel in `ul.lijst`.
- Gegevens: `bins` ({lat, lon, types[], id, restricted, dog}), `me`, `from`, `chosen`, `filter`, `log`, `nearest(punt, soort, n)`, `ready` (belofte).
- Doen: `choose(bak)`, `show([punten], zoom)`, `find(soort)`, `go(tab)`, `toast(tekst)`, `send(tekst, url)`, `copy`.
- Gebeurtenissen: `on('place'|'choose'|'thrown'|'theme', f)`.
- Opslag op het toestel: `const d = PBApp.data('naam', {standaard}); d.v.x = 1; d.save()`.
Regels: eenvoudig Nederlands, geen innerHTML met gegevens van buiten, CSP in index.html, knoppen minstens 44 px, licht en donker, 320 px breed, geen accounts, geen volgers.
