# Pinloo: hoe het er nu voor staat (25 december 2026)

Pinloo = de vroegere Binloo. Prullenbakken, afvalhulp, spel, rondje en badges zijn eruit. Alles van vroeger staat in de tak `binloo-oud` en in `GESCHIEDENIS_BINLOO.md` (ook besluiten over accounts, Google, Creem en de iPhone-app; die gelden nog).

## Wat de app doet
- **Kaart**: drie grote knoppen. Paars = Toilet zoeken (slaat over wat nu dicht is, `nuDicht` in `js/app.js`), oranje = Plek onthouden / Naar mijn fiets, roze = Vrienden vinden.
- **Toiletten**: lijst, filters (nu open, gratis, schoon, rolstoel, verschoontafel, heren/dames, klanten), drinkwater, sterren 1-5, zelf aanvullen (voor wie, prijs, tijden), toevoegen, "Is het er nog?", kapot melden.
- **Mijn plek**: 1 plek gratis. Plus: 10 plekken, foto, delen.
- **Doelgroep (keuze van Toine, 25 dec)**: jongeren die uitgaan in de stad en naar festivals. Teksten, knoppen en keuzes daarop maken, zonder cringe.
- **Vrienden**: groep via link of code, stopt vanzelf. Maken tot 24 uur en meedoen: gratis, zonder account (het toestel is de baas, `groepen.baas`). 3 dagen = Plus. Alleen de laatste plek wordt bewaard.
- **Pinloo Plus**: € 2,99 eenmalig via Creem. Te koop sinds 30 dec 2026.

## Hoe het in elkaar zit
- `js/basis.js` (PB), `js/gegevens.js` (PBLijst), `js/mens.js` (PBMens), `js/app.js` (PBApp, hart van de app). Uitbreidingen `js/x-*.js`: toilet (sterren, aanvullen), terug (Mijn plek), vrienden, plus, account, gegevens (kopie en wissen), check, toevoegen, route, stem, welkom, snel, gebaren, bronnen.
- Nieuwe functie? `A.addTab` (tabblad), `A.addStart` (grote knop op de kaart), `A.addCard` (kaartje), `A.addMore` (Meer). Zie UITBREIDEN.md.
- Eigen adres: pinloo.nl (OVHcloud, DNS naar GitHub Pages). Het oude adres stuurt door.
- Kleuren: `tokens.css`. Plaatjes: `python3 scripts/beeld.py`.
- Gegevens: `scripts/osm.sh` + `scripts/haal.mjs` maken `data/`. Weetjes per rij staan uitgelegd in `js/basis.js`.
- Database: `database/schema.sql` (mag vaker worden uitgevoerd). Namen beginnen nog met `binloo_`.

## Testen
`python3 tests/run.py`, `node database/test.mjs`, `node scripts/test-data.mjs`, `node scripts/taal-lijst.mjs`, `node scripts/bouw.mjs /tmp/_site`. Pushen naar `main` zet online.

## Nog open
- **Bekend maken (31 dec)**: `js/x-tel.js` telt bezoek per dag en per bron (`?van=tiktok|instagram|whatsapp|poster|festival`), zonder iets over de persoon; tabel `private.bezoek`, functie `binloo_tel`, te zien in het CEO-paneel. Migratie `bezoek_tellen`. Uitlegpagina's: `scripts/gidsen.mjs` (3 Nederlands, 2 Engels), in de sitemap en gelinkt vanaf elke plaatspagina. Reclamefilmpjes (19 s, zelfde beelden als `img/uitleg.mp4`) en A4-poster met QR zijn als bestand aan Toine gegeven, niet in deze map. Plaatsen en mailen doet Toine zelf.
- **Locatievraag (31 dec)**: de app vraagt bij het openen nooit meer zelf om je locatie, alleen na een tik of als het al vast mag. Uitleg voor iPhone bij Instellingen. Een website kan de vraag van iOS niet zelf uitzetten.
- **Google en meer landen (30 dec)**: Search Console staat aan voor https://pinloo.nl/ (bestand `google3161c93407589d41.html`, nooit weghalen), sitemap ingestuurd. `scripts/steden.mjs` maakt nu ook `en/public-toilets/` (VK), `en/madeira/`, `de/toiletten/` en `be/toiletten/`: per stad of stadje, 8 of meer openbare toiletten vlakbij waarvan 4 met iets bekend. Meten in Search Console na 4 tot 6 weken.
- **Looproute via Geoapify (30 dec)**: FOSSGIS is eruit (mocht niet commercieel). App vraagt `supabase/functions/route` (geheim `GEOAPIFY_KEY`, EU-adres), grens in `dienst_route_mag`: 40 per uur per toestel, 1400 per dag samen. Toestemming wordt opnieuw gevraagd (`geo`). Proef: `node --experimental-strip-types supabase/functions/route/test.mjs`. Echt getest in Haarlem, Londen en Madeira. De oude iPhone-proef gebruikt nog FOSSGIS.
- **Creem live (30 dec)**: gegevens en ID ingestuurd, Creem controleert en mailt. Winkel heet nu Pinloo (stores/pinloo). Echt product Pinloo Plus, € 2,99 eenmalig incl. btw, mail bij verlaten kassa uit: `prod_6Wt5jFXaJioAbbVbmRmrRH` (voor CREEM_PRODUCT). Goedgekeurd op 30 dec. In Supabase staan de echte CREEM_KEY (door Toine) en CREEM_PRODUCT. Webhook 'Pinloo' staat in Creem (checkout.completed, refund.created, dispute.created). CREEM_WEBHOOK staat erin en VERKOOP=aan sinds 30 dec 23:08 UTC: Plus is te koop. Nog: een echte testaankoop met een account zonder Plus (dat van Toine heeft gratis Plus, daar staat geen koopknop), webhook en iDEAL nakijken.
- **Plaatspagina's (30 dec)**: `scripts/steden.mjs` maakt na de bouw `toiletten/<plaats>/`, `sitemap.xml` en `robots.txt` (alleen NL, 3 of meer toiletten met plaats in het adres). Proef: `node tests/steden.mjs`. Online sinds 30 dec: 291 plaatsen (Haarlem 22 toiletten). Daarna: sitemap aanmelden in Search Console en na 4 tot 6 weken klikken meten.
- **Kijkrichting (27 dec)**: de blauwe bundel ging alleen aan bij de pijl; anders was het je looprichting van de gps. Nu gaat het kompas aan bij de plek-knop (iPhone vraagt toestemming), daarna bij je eerste tik, op Android vanzelf. iPhone: snelle draaisensor + rustig bijgesteld kompas (`onCompass`, `kijkrichting` in `js/app.js`), ook goed als je je telefoon rechtop houdt. Nog niet op een echte iPhone nagekeken.
- **Sneller en regels (27 dec)**: sterren, aanvullen en de meeste baas-acties zie je meteen (`direct` in `js/mens.js`); opslaan gaat op de achtergrond, met één nieuwe poging en terugdraaien bij een fout. Regels voor iedereen staan in `private.instel` (toevoegen, keuren, sterren, groepen, plus_gratis, bericht), te lezen met `binloo_instel()`, te wijzigen met `binloo_account_baas_zet`; de server handhaaft ze. De baas vult aan van overal en zijn antwoord gaat voor (`aanvul.baas`), en zet toiletten neer in het midden van de kaart. Migratie `baas_regels`.
- **CEO-paneel (27 dec)**: `js/x-baas.js`, alleen voor accounts in `private.beheer` (nu het Google-account van Toine; toevoegen kan alleen met SQL). Verbergen, goedkeuren, sterren/meldingen/aanvullingen wissen, cijfers. De server controleert elke actie (`private.eis_baas`). Geeft nooit namen, e-mail of plekken van mensen terug. Migratie `baas_paneel`.
- Links `#plek=` en `#samen=` werkten niet met een min in de lengtegraad (Engeland, Madeira); opgelost 27 dec.
- **Vier landen (25 dec)**: Nederland, België, Duitsland en het VK, samen 102.756 toiletten (de 65.953, gb 25.193, nl 7.639, be 3.971) en 18.388 waterpunten. Rij heeft `z` (be/de/gb; niets = Nederland).
  - **Madeira (27 dec)**: `z` = pt, met Porto Santo. Komt uit het Portugal-bestand; de rest van Portugal valt weg door het vak in `PB.LANDEN`. Migratie `madeira`.
  - Bouw: `scripts/osm.sh` haalt per land Geofabrik (reserve: OpenStreetMap Frankrijk), bewaard per land in `werk/osm-<land>.json`, één keer per week. Ontbreekt een land helemaal, dan stopt de bouw en blijft de live site staan.
  - Lijsten erbij (`scripts/gemeenten.mjs`): Toilet Map (CC BY 4.0, alleen nagekeken of veranderd sinds 2021; de oudere helft is te onzeker), Berlijn, München, Dortmund, Gelsenkirchen, Brussel, Gent.
  - Snel houden: `data/gebied.json` (overzicht per hok van 5x5 vakjes met bits, 17 kB ingepakt), `data/t/` (aantallen, alleen vanaf zoom 9), `data/v/` (plekken per vakje). Gemeten op 4x vertraagde processor: even snel als met alleen Nederland. `data/index.json` is alleen nog voor telefoons met de vorige versie en de iPhone-proef.
  - Zoeken: `js/zoek.js`. PDOK voor Nederland, eigen plaatsnamen in `data/p/` voor de rest, en Nominatim voor straten (alleen na een tik, dat eist hun beleid).
  - Grenzen: `PB.LANDEN`, `PB.inGebied`, `PB.inNL` in `js/basis.js` en dezelfde vakken in `private.check_gps` (migratie `vier_landen`). Land erbij = die twee, een regel in `osm.sh`, `LANDEN` in `haal.mjs` en `FEEST` in `js/open.js`.
  - Zonder WebGL toont de reservekaart (PDOK) alleen Nederland als ondergrond. De app zelf is er in het Nederlands en Engels, niet in het Duits of Frans.
- **Lijsten uitgebreid (25 dec)**: Den Haag binnen (93, met tijden en prijs) en RIVM-waterkranen (3.319) staan in `scripts/gemeenten.mjs`. Niet gebruikt: Zwolle, want die lijst komt van het bedrijf HogeNood. Sittard-Geleen, Capelle en Groningen (samen ongeveer 45) wel: openbare kaartdiensten van de gemeente zelf, zonder voorbehoud. Zoekwerk staat op tak `pinloo-data`, niet naar main. Proeven: 70, 0 fout.
- **Database live (25 dec)**: `pinloo_toiletten` en `pinloo_vrienden` staan aan, met opruimtaak `groepen-opruimen`. Sterren, aanvullen en groepen werken nu. Nog niet met twee echte telefoons getest.
- **Bediening (25 dec)**: vier knoppen onderin (Kaart, Mijn plek, Vrienden, Meer). De lijst met toiletten staat bij Meer (`go('toiletten')`); de knop Lijst is op verzoek van Toine van de kaart gehaald. Het kaartje is kort; alles staat bij Meer info (`info(b)`, `A.addInfo`). Sterren staan altijd op het kaartje en kunnen van overal (27 dec, keuze van Toine); aanvullen alleen als je er staat.
- **In een tik (25 dec)**: Weghalen (Mijn plek) en Ga uit de groep vragen niets meer, gaan naar de kaart en hebben "Zet terug" in de melding (`A.toast(tekst, knop, doe)`). Alleen de groep voor iedereen stoppen vraagt nog om een ja.
- **Filmpje (25 dec)**: `img/uitleg.mp4` (35 s, echte app-opnames en 3 echte beelden van Pexels: 40319809 straat, 18509499 fiets, 41492495 concert; geen AI-beeld). Opent op het eerste scherm en bij Meer (`film()` in `js/x-welkom.js`). Maken: tak `film` (`opname.py` filmt via GitHub Actions, `montage.py` en `muziek.py` monteren). Niet naar main.
- **Pijl of kaart (25 dec)**: op het kaartje staan `Volg de pijl` en `Volg de kaart`. De kaart is dezelfde wijzer met klasse `kaart` (`zetVorm`, `volgMij` in `js/app.js`); de route komt uit `js/x-route.js` (haak `gidskaart`).
- **Opgeruimd (25 dec)**: ongebruikte stijlen, vertalingen en oude uitleg eruit. Het oude spel is ook uit de database (migratie `oude_spel_weg`); code staat nog in tak `binloo-oud`. Oude proeftakken op GitHub kan alleen Toine weghalen.
- **Nooit gokken (wens van Toine, 25 dec)**: alleen toiletten waarvan een bron zegt dat ze er zijn. Rijen met k (gok), g (plek geschat) of o (verouderd) vallen weg in `merge` en in `PB.clean` (`PB.zeker`). Cafés zonder toiletgegevens staan er niet in.
- **Adressen**: `scripts/straten.mjs` zoekt per plek het dichtstbijzijnde adres (PDOK), bewaard in `werk/straten.json`. Rijen hebben extra p q e b t d r m, zie `js/basis.js`.
- **pinloo.nl is live (25 dec)**, met https, www en doorsturen van het oude adres. Supabase Site URL en functies zijn om. Wie de oude app al had (github.io, beginscherm) houdt daar de bewaarde versie: opnieuw openen via pinloo.nl. Nog: Google (Search Console met TXT bij OVHcloud, startpagina en domein, dan branding controleren) en `iphone/laag.js`.
- Creem: winkel en product heten sinds 25 dec Pinloo (Plus), nog testmodus. Nog: account laten controleren, echte sleutel en webhook, iDEAL nakijken. KvK bellen na kerst.
- Google-inlogscherm: naam staat sinds 25 dec op Pinloo, maar Google toont hem pas na "Verify branding". Doen na pinloo.nl.
- Meer open lijsten met toiletten zoeken.
- iPhone-app (`iphone/`) is nog de oude Binloo.
