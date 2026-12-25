# Stand van zaken (24 december 2026)
Versie 4 (Binloo, heel Nederland). Live: https://toinejanssenfamilie-design.github.io/Prullebak-zoeker/
- Kern: `js/app.js`. Kaart: `js/kaart.js` (MapLibre met OpenFreeMap; Leaflet met OpenStreetMap als reserve). Uitbreidingen: `js/x-*.js`, afspraken in `UITBREIDEN.md`.
- Onderdelen: rondje, route via straten, andere plekken, melden, badges, stem en letters, Engels, welkom, vegen, bronnen, snelknop en offline.
- Bouwen: `node scripts/bouw.mjs _site` controleert en maakt de site, ook de lijst voor `sw.js`. Noodrem en updates: `OFFLINE.md`.
- Data, elke maandag: `scripts/osm.sh` (Nederland van Geofabrik, gefilterd met osmium) en `scripts/haal.mjs` (OSM, Heemstede, BGT-bakken, BGT-toiletten, en ruim 30 lijsten van gemeenten uit `scripts/gemeenten.mjs`). Uitvoer: `data/index.json` met tellingen en `data/v/<vakje>.json` per vakje van 0,05 bij 0,08 graad. Laatste goede lijst per bron staat in de GitHub-cache (`werk/`), 6 dagen vers. Zonder OSM stopt de bouw en blijft de live site.
- In de app: `js/gegevens.js` (`PBLijst.near/need/within/counts/add`). Onder zoom 13 tonen we tellingen per gebied (`PBApp.overview`).
- Testen: `python3 tests/run.py`. Engels nalopen: `node scripts/taal-lijst.mjs`.
- Route via straten: FOSSGIS staat klein, niet-commercieel gebruik toe, hooguit 1 aanvraag per seconde. Bij veel bezoekers of verdienen aan de app: andere dienst zoeken.
- Open: alles op een echte iPhone testen (kaart, kompas, vegen, stem). Zelf bakken toevoegen heeft een database nodig.
- 23 dec 2026: twee knoppen op de kaart: `#plek-knop` (Toilet, water en meer, `x-plekken.js`) en `#bak-erbij` (Bak toevoegen, `x-toevoegen.js`: kopieert een tekst en opent een OpenStreetMap-notitie, verstuurt zelf niets). Soorten zonder plekken, zoals Statiegeld, worden weggelaten.
- 23 dec 2026: naam is nu **Binloo** (adres en repo ongewijzigd). Kaart opgeruimd: één knop voor de soort bak (`#chips`, pagina `pickPage`), `#plek-knop` ernaast, `#bak-erbij` rechts. Zoomknoppen alleen zonder touchscreen, het aantal bakken alleen voor de schermlezer.
- 23 dec 2026: snelheid: bakken worden eerder opgehaald (`js/vroeg.js`), dichtstbijzijnde bak en iconen sneller, minder werk bij kompas en route. Volgende grote winst: MapLibre pas na de knoppen laden.
- 23 dec 2026: naam **Binloo**. Schakelaar Bakken/Toiletten op de kaart en bij Dichtbij (`schakel()` in `x-plekken.js`); toiletten alleen voor klanten zijn nooit 'de dichtstbijzijnde'. Zelf toegevoegd staat alleen op het eigen toestel (`pb_x_eigen`) plus een OpenStreetMap-notitie. Links hebben nu de plek erbij: `#bak=node/1@52.38,4.63`.
- 23 dec 2026: soepeler: op de vloeiende kaart tekent MapLibre alles zelf (`toonPunten`, `toonOverzicht` in `kaart.js`), ook toiletten en aantallen. Per vakje en soort een vaste lijst (`PBLijst.parts`), dus schuiven kost bijna niets. Ver springen gaat zonder lange vlucht, beeldscherpte hooguit 2x.
- 23 dec 2026: nieuw icoon (bak met wc). Opstarten: eerst een lichte kaart met bakken (Leaflet zonder kaartbeeld), MapLibre laadt erachter en neemt het over (`_omhoog`, `_wissel` in `kaart.js`, belofte `map.mooi`).

## Meer en Instellingen (23 december 2026)
- Meer: resultaten bovenaan, dan andere plekken, instellingen, Doe mee en Over Binloo. Rijen van uitbreidingen met volgorde 5, 65 en 70 komen in die groepen.
- Instellingen in `store` (app.js): `begin`, `opent`, `namen`, `oud`, `wakker`. Volgorde 80-86 = Onderweg, 87-94 = Uiterlijk, 95+ = los onderaan.

## Kaartstijl (23 december 2026)
- `js/kaartstijl.js`: rustig, zonder huisnummers. Winkelstraten (path + pedestrian) tellen als straat. Grotere groepen, kleinere cirkels.
- Reservekaart (zonder WebGL) komt van PDOK (BRT pastel), niet meer van OpenStreetMap: die stond vol huisnummers.
- Stijl bekijken met echte kaartgegevens kan niet vanuit de werkomgeving; via een tijdelijke GitHub Action op een losse tak lukt het wel.

## Database (23 december 2026)
- Supabase-project `binloo` (`ppvwlsxonuybcopdvubd`, Frankfurt, gratis). Regels: `database/schema.sql`, proef: `node database/test.mjs`.
- `js/mens.js` praat met de database (alleen de publieke sleutel). `js/x-toevoegen.js` voegt toe, `js/x-check.js` vraagt "Staat hij er nog?".
- Geen foto's: iemand zou elke foto moeten nakijken op gezichten en kentekens. Bevestigen door een ander doet de controle.
- Accounts: `js/sessie.js` (Google via Supabase Auth, PKCE) en `js/x-account.js` (pagina en samenvoegen). De knop verschijnt vanzelf zodra Google aan staat in Supabase.
- Accountdeel van `database/schema.sql` is op 23 december 2026 toegepast (migratie `binloo_accounts`).
- Terugkeeradres voor Google in Google Cloud: `https://ppvwlsxonuybcopdvubd.supabase.co/auth/v1/callback`. In Supabase bij URL Configuration: de live link van de app.
- Een gratis project kan pauzeren als bijna niemand het gebruikt; de rest van de app werkt dan gewoon door.

## Meer bakken en toiletten, vol of kapot (24 december 2026)
- `scripts/gemeenten.mjs`: per gemeente een openbare lijst (Haarlem, Amsterdam, Rotterdam, Utrecht, Den Haag, Eindhoven en meer). Nieuwe gemeente? Eén regel toevoegen. Mislukt een lijst, dan blijft de vorige staan en gaat de bouw door. Bron in de app: `gemeente` (letter g), nummers `gemeente/<cijfers>` hangen af van plek en soort.
- Uit OpenStreetMap ook: `bin=yes` (bankje of bushalte met bak), `building=toilets` en plekken met `toilets:wheelchair` (toilet in een gebouw). Bewaarde lijst heet nu `osm2`.
- Bewust niet gebruikt: lijsten van HogeNood (niet open), schoolprojecten en werkkaarten met oude BGT-gegevens.
- Vol of kapot: tabel `private.reports`, functie `binloo_report` (vol, kapot, goed). Vol telt 1 dag, kapot 30 dagen, `goed` wist alle meldingen van die plek. Knoppen in `js/x-check.js`, alleen binnen 50 meter.

## Nachtronde (24 december 2026)
- Kaart opent op je eigen plek als je je locatie al eens gebruikte (`store.gps`), en nooit verder uitgezoomd dan 15 als je in de buurt keek. 'Laatste plek' blijft precies.
- `PBApp.liever(lijst)`: is de dichtste gemeld als vol of kapot en staat er binnen 300 meter extra een goede, dan gaat die voor. Ook bij toiletten.
- `js/open.js` (`PBOpen(tijden, nu)` → true, false of null) leest openingstijden. Toiletfilter 'Nu open', en 'Nu open/dicht' in het kaartje en bij Dichtbij.
- `sw.js`: stukken van de OpenFreeMap-kaart die je al zag blijven bewaard (`prullenbak-kaart`, ongeveer 500). Acht seconden na je locatie zet de app ook de bakken binnen 3 km klaar.
- Deel Binloo met `icons/qr.svg`. Verandert het adres, dan moet die code opnieuw gemaakt worden (python `qrcode`).
- Vier badges voor toevoegen, nakijken en melden (`binloo-mee`, geteld in `pb_x_badges.mee`, alleen op het toestel, niet in de kopie of het account).
- Bronnen: ArcGIS Online met alle 342 gemeentenamen en het Nationaal Georegister doorzocht. Geen openbare lijst gevonden voor onder andere Nijmegen, Groningen, Maastricht, Enschede en Apeldoorn.
- Snelheid gemeten met echte gegevens van Amsterdam en Rotterdam (ruim 7.500 bakken): lezen 6 ms, dichtstbijzijnde onder 1 ms.
- Toiletten: standaard alleen 'Voor iedereen'. 'Ook voor klanten' is een eigen keuze, met een lichter rondje (`plek-wc-klant.svg`). Winkels met alleen `toilets:wheelchair` tellen niet als toilet: daar kun je meestal niet naar de wc. Bewaarde lijst heet nu `osm3`.

## Grote opknapbeurt (24 december 2026, middag)
- Uiterlijk: `tokens.css` (kleuren, letters in rem, hoeken) is de basis; per onderdeel een `css/x-*.css`. Toiletten en bakken delen hetzelfde kaartje (`PBApp.kaartdelen`), ook 'Loop hierheen' werkt voor toiletten.
- Instellingen in groepen (Kaart, Zoeken, Onderweg, Weergave, Gegevens en app), met o.a. loopsnelheid, eerste soort bak, soort toilet, volle overslaan, minder beweging en terugzetten.
- Accounts met naam en wachtwoord, zonder e-mail: `js/x-account.js`, `js/sessie.js`, Edge Function `supabase/functions/account` (verify_jwt uit, controleert zelf) en migratie `binloo_accounts_met_naam`. Beide staan sinds 24 december 2026 live. Functies die alleen de server mag gebruiken heten `dienst_account_*`, nooit `binloo_*`. Wachtwoord kwijt: alleen met de herstelcode.
- Google-login: zie onderaan, staat aan.
- Kaart: valt hij terug op de reservekaart, dan probeert hij later weer de vloeiende (`_opnieuw` in `kaart.js`). Scripts laden met `defer`.
- Proeven: `python3 tests/run.py` (69), `node database/test.mjs` (63), `node scripts/test-bakken.mjs`. Accounts zijn daar getest met een nagemaakte server.
- Open: testen op een echte iPhone. Tijdelijke takken `kaart-proef`, `kaart-fotos` en `bronnen-proef` op GitHub mogen weg.

## iPhone-app (24 december 2026)
- Map `iphone/`: Capacitor 9 met de website ingebouwd. `laag.js` geeft locatie, trillen, delen en 'scherm blijft aan' door aan de iPhone; `maak.mjs` maakt `www/`. Uitleg voor Toine: `iphone/LEESMIJ.md`.
- Bakken en toiletten komen van de live website, dus nieuwe gegevens hebben geen nieuwe app nodig. Nieuwe knoppen of schermen wel.
- De accountserver laat naast de website ook `capacitor://localhost` toe. Naam van de app nu bewust `nl.binloo.proef` (gratis Apple-account, 7 dagen geldig).
- De tijdelijke tak `iphone-proef` bouwt de app op een Mac van GitHub en klikt erdoorheen.
- 24 december 2026, 18:30: gebouwd met Xcode (iOS 27.3) en op de echte iPhone van Toine gezet met een gratis Apple-account. Volgens Toine werkt alles.

## Spel "Verover je stad" (25 december 2026)
- `js/x-spel.js`, `css/x-spel.css`, database: deel "spel" in `database/schema.sql` (migratie `binloo_spel`, staat live). Tabellen `private.spelers` en `private.veroverd`, functies `binloo_spel_*`.
- Gratis, alleen met account. Bak pakken: binnen 50 meter, hooguit 40 per uur, niet sneller dan een trein, vervalt na 60 dagen. Ranglijst: binnen 5 km of heel Nederland. Tijden gaan nooit naar buiten.
- Vlaggen alleen voor wie meedoet, vanaf zoom 15, hooguit 90 in beeld, uit te zetten op de spelpagina.
- `binloo-account` is de gebeurtenis bij in- en uitloggen; `PBApp.openAccount()` opent de accountpagina.
- Google-login staat aan sinds 25 december 2026 (Google Cloud-project `bin-loo`, In production) en is door Toine getest op de live site. Geen logo uploaden bij Branding: dan moet Google de app eerst goedkeuren. De iPhone-app heeft het spel en Google-login nog niet.

## Binloo Plus (25 december 2026)
- `js/x-plus.js`: `PBPlus.heeft()`, `open()`, `erbij({icoon,titel,uitleg,open})`, gebeurtenis `binloo-plus`. Wie Plus heeft staat in `private.plus` (migratie `binloo_plus_en_teams`, live). Alleen de server zet daar iets in; er is met opzet geen app-functie die Plus geeft. Toine heeft Plus gratis via zijn Google-account.
- Verkopen kan nog niet: `TE_KOOP = false`, knop zegt 'Binnenkort te koop', prijs 2,99 euro eenmalig. Nodig: betaaldienst (Mollie of Stripe, misschien KvK), een Edge Function die na betaling `private.plus` vult met bron 'gekocht', voorwaarden, en een routedienst die commercieel gebruik toestaat (FOSSGIS niet).
- `js/x-terug.js`, Breng me terug (alleen Plus): plek onthouden met foto en notitie, hooguit 10, alleen op het toestel (`pb_x_terug`), speld en knop `#terug-pil` op de kaart, preciezer zetten met een kruis, delen via `#samen=lat,lon,soort` (ontvangen kan zonder Plus). De controle zit in de app zelf, dus handige mensen kunnen hem omzeilen.
  - 25 december 2026: onthouden gaat meteen (was tot 7 seconden wachten of langer). De plek wordt daarna op de achtergrond preciezer (7 s, bij een grove plek hooguit 20 s). Proef: `terug_snel`.
- In het spel: eigen vlag (`teken` 0-8, `stijl` 0-4, Plus) en teams (maken met Plus, meedoen met een code voor iedereen, hooguit 10). De server controleert Plus.
- Idee dat Toine niet koos: de Gouden Bak.

## Betalen (25 december 2026): via Creem, knop nog uit
- Keuze van Toine: Creem (geen KvK nodig om aan te melden, iDEAL kan bij eenmalig), prijs 2,99 euro. Mollie eist KvK.
- Edge Function `betaal` (`supabase/functions/betaal`, verify_jwt uit) en migratie `binloo_betalen` staan live, maar doen niets zonder geheimen. Proef: `node --experimental-strip-types supabase/functions/betaal/test.mjs`.
- Geheimen, door Toine zelf in Supabase bij Edge Functions, Secrets: CREEM_KEY, CREEM_PRODUCT, CREEM_WEBHOOK en als laatste VERKOOP=aan. De koopknop gaat dan vanzelf aan. Webhook-adres: `https://ppvwlsxonuybcopdvubd.supabase.co/functions/v1/betaal`, berichten: checkout.completed, refund.created, dispute.created.
- Met een test-sleutel (creem_test_) ziet alleen Toine (gratis Plus) de knop 'Doe een testbetaling'. Die geeft nooit Plus.
- Product in Creem: Binloo Plus, 2,99 EUR, eenmalig, btw in de prijs.
- 25 december 2026: testbetaling door Toine GELUKT (hele weg: knop, Creem, terug in Binloo; database: test, betaald; geen Plus gegeven). CREEM_KEY (test) en CREEM_PRODUCT (test: prod_4vYMAycPTZN5J4uqgyj5jU) staan in Supabase. Webhook en terugbetalen nog NIET echt getest.
- iDEAL stond niet op de testkassa (wel kaart, Google Pay, Alipay). Creem noemt iDEAL wel voor Nederland, eenmalig. Navragen bij Creem voor de echte verkoop, anders de tekst in Binloo aanpassen.
- Nog voor echt verkopen: eigen domein, KvK bellen, Creem "Get verified", echte sleutel + product + webhook, naam en contact in voorwaarden.html, andere routedienst dan FOSSGIS, dan VERKOOP=aan.
- Voor VERKOOP=aan nog nodig: andere routedienst dan FOSSGIS (niet-commercieel), KvK-vraag door Toine, en naam en contactgegevens in `voorwaarden.html` nakijken.
- Slot op Plus: de server beslist. Bij elke start en bij Breng me terug kijkt de app opnieuw.
