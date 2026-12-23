# Stand van zaken (23 december 2026)
Versie 2, live op https://toinejanssenfamilie-design.github.io/Prullebak-zoeker/
- Tabs: Kaart, Dichtbij, Afvalhulp, Meer. Zoeken op straat (PDOK), wijzer met kompas, bewaren, delen, teller, licht/donker, werkt deels zonder internet (`sw.js`).
- Woorden: altijd prullenbak, restafvalbak, hondenbak, glasbak, papierbak, plasticbak. Niet meer straatbak of container.
- Alles staat op het toestel zelf (localStorage `pb_v2`). Geen database of accounts.
- Bakken: `scripts/haal-bakken.mjs` maakt `data/bakken.json` tijdens de workflow, elke maandag.
- Nieuwe bestanden toevoegen? Zet ze ook in `FILES` in `sw.js` en in de kopieerregel van `.github/workflows/website.yml`.
- Later: zelf bakken toevoegen met controle en foto (heeft een database nodig).
- Open: kompas en locatie op een echte iPhone; privacypagina heeft geen contactadres.
- Kaart: `js/kaart.js` + `js/kaartstijl.js` op MapLibre GL JS 5.24.2 (eigen kopie in `vendor`) met OpenFreeMap-tegels, zonder sleutel (openfreemap.org/tos). Valt vanzelf terug op Leaflet. Open: echte tegels en een echte iPhone nog bekijken.
