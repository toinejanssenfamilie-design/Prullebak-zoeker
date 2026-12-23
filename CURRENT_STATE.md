# Stand van zaken (23 december 2026)
Versie 3. Live: https://toinejanssenfamilie-design.github.io/Prullebak-zoeker/
- Kern: `js/app.js`. Kaart: `js/kaart.js` (MapLibre met OpenFreeMap; Leaflet met OpenStreetMap als reserve). Uitbreidingen: `js/x-*.js`, afspraken in `UITBREIDEN.md`.
- Onderdelen: rondje, route via straten, andere plekken, melden, badges, stem en letters, Engels, welkom, vegen, bronnen, snelknop en offline.
- Bouwen: `node scripts/bouw.mjs _site` controleert en maakt de site, ook de lijst voor `sw.js`. Noodrem en updates: `OFFLINE.md`.
- Data, elke maandag: `scripts/haal-bakken.mjs` (OSM, Heemstede, BGT) en `scripts/haal-plekken.mjs`. Lukt het niet, dan blijft de oude lijst.
- Testen: `python3 tests/run.py`. Engels nalopen: `node scripts/taal-lijst.mjs`.
- Route via straten: FOSSGIS staat klein, niet-commercieel gebruik toe, hooguit 1 aanvraag per seconde. Bij veel bezoekers of verdienen aan de app: andere dienst zoeken.
- Open: alles op een echte iPhone testen (kaart, kompas, vegen, stem). Zelf bakken toevoegen heeft een database nodig.
- 23 dec 2026: twee knoppen op de kaart: `#plek-knop` (Toilet, water en meer, `x-plekken.js`) en `#bak-erbij` (Bak toevoegen, `x-toevoegen.js`: kopieert een tekst en opent een OpenStreetMap-notitie, verstuurt zelf niets). Soorten zonder plekken, zoals Statiegeld, worden weggelaten.
- 23 dec 2026: naam is nu **Bakbij** (adres en repo ongewijzigd). Kaart opgeruimd: één knop voor de soort bak (`#chips`, pagina `pickPage`), `#plek-knop` ernaast, `#bak-erbij` rechts. Zoomknoppen alleen zonder touchscreen, het aantal bakken alleen voor de schermlezer.
- 23 dec 2026: snelheid: bakken worden eerder opgehaald (`js/vroeg.js`), dichtstbijzijnde bak en iconen sneller, minder werk bij kompas en route. Volgende grote winst: MapLibre pas na de knoppen laden.
