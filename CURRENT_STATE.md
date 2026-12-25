# Pinloo: hoe het er nu voor staat (25 december 2026)

Pinloo = de vroegere Binloo. Prullenbakken, afvalhulp, spel, rondje en badges zijn eruit. Alles van vroeger staat in de tak `binloo-oud` en in `GESCHIEDENIS_BINLOO.md` (ook besluiten over accounts, Google, Creem en de iPhone-app; die gelden nog).

## Wat de app doet
- **Kaart**: drie grote knoppen. Paars = Toilet zoeken (slaat over wat nu dicht is, `nuDicht` in `js/app.js`), oranje = Plek onthouden / Naar mijn fiets, roze = Vrienden vinden.
- **Toiletten**: lijst, filters (nu open, gratis, schoon, rolstoel, verschoontafel, heren/dames, klanten), drinkwater, sterren 1-5, zelf aanvullen (voor wie, prijs, tijden), toevoegen, "Is het er nog?", kapot melden.
- **Mijn plek**: 1 plek gratis. Plus: 10 plekken, foto, delen.
- **Doelgroep (keuze van Toine, 25 dec)**: jongeren die uitgaan in de stad en naar festivals. Teksten, knoppen en keuzes daarop maken, zonder cringe.
- **Vrienden**: groep via link of code, stopt vanzelf. Maken tot 24 uur en meedoen: gratis, zonder account (het toestel is de baas, `groepen.baas`). 3 dagen = Plus. Alleen de laatste plek wordt bewaard.
- **Pinloo Plus**: € 2,99 eenmalig via Creem. Nog in testmodus.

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
- **Lijsten uitgebreid (25 dec)**: Den Haag binnen (93, met tijden en prijs) en RIVM-waterkranen (3.319) staan in `scripts/gemeenten.mjs`. Stand na het weghalen van alle gokplekken: 7.605 toiletten, 3.811 waterkranen. Niet gebruikt: Zwolle (HogeNood) en Sittard-Geleen, want zonder open licentie. Zoekwerk staat op tak `pinloo-data`, niet naar main. Proeven: 70, 0 fout.
- **Database live (25 dec)**: `pinloo_toiletten` en `pinloo_vrienden` staan aan, met opruimtaak `groepen-opruimen`. Sterren, aanvullen en groepen werken nu. Nog niet met twee echte telefoons getest.
- **Bediening (25 dec)**: vier knoppen onderin (Kaart, Mijn plek, Vrienden, Meer). De lijst met toiletten opent met de knop Lijst op de kaart (`go('toiletten')`). Het kaartje is kort; alles staat bij Meer info (`info(b)`, `A.addInfo`). Sterren op het kaartje alleen als je er staat.
- **In een tik (25 dec)**: Weghalen (Mijn plek) en Ga uit de groep vragen niets meer, gaan naar de kaart en hebben "Zet terug" in de melding (`A.toast(tekst, knop, doe)`). Alleen de groep voor iedereen stoppen vraagt nog om een ja.
- **Filmpje (25 dec)**: `img/uitleg.mp4` (35 s, echte app-opnames en 3 echte beelden van Pexels: 40319809 straat, 18509499 fiets, 41492495 concert; geen AI-beeld). Opent op het eerste scherm en bij Meer (`film()` in `js/x-welkom.js`). Maken: tak `film` (`opname.py` filmt via GitHub Actions, `montage.py` en `muziek.py` monteren). Niet naar main.
- **Pijl of kaart (25 dec)**: op het kaartje staan `Volg de pijl` en `Volg de kaart`. De kaart is dezelfde wijzer met klasse `kaart` (`zetVorm`, `volgMij` in `js/app.js`); de route komt uit `js/x-route.js` (haak `gidskaart`).
- **Opgeruimd (25 dec)**: ongebruikte stijlen, vertalingen en oude uitleg eruit. Het oude spel is ook uit de database (migratie `oude_spel_weg`); code staat nog in tak `binloo-oud`. Oude proeftakken op GitHub kan alleen Toine weghalen.
- **Nooit gokken (wens van Toine, 25 dec)**: alleen toiletten waarvan een bron zegt dat ze er zijn. Rijen met k (gok), g (plek geschat) of o (verouderd) vallen weg in `merge` en in `PB.clean` (`PB.zeker`). Cafés zonder toiletgegevens staan er niet in.
- **Adressen**: `scripts/straten.mjs` zoekt per plek het dichtstbijzijnde adres (PDOK), bewaard in `werk/straten.json`. Rijen hebben extra p q e b t d r m, zie `js/basis.js`.
- **pinloo.nl (gekocht 25 dec, OVHcloud)**: DNS wijst naar GitHub Pages (4x A, 4x AAAA, www CNAME). Functies `betaal` en `account` en de Supabase redirect-URLs kennen pinloo.nl al. App getest in de hoofdmap: 74 proeven, 0 fout. Nog, in deze volgorde: wachten tot DNS werkt, Toine zet pinloo.nl bij GitHub Settings > Pages, daarna canonical, og en manifest-id, Supabase Site URL, Google (Search Console, domein, branding) en `iphone/laag.js`.
- Creem: winkel en product heten sinds 25 dec Pinloo (Plus), nog testmodus. Nog: account laten controleren, echte sleutel en webhook, iDEAL nakijken. KvK bellen na kerst.
- Google-inlogscherm: naam staat sinds 25 dec op Pinloo, maar Google toont hem pas na "Verify branding". Doen na pinloo.nl.
- Meer open lijsten met toiletten zoeken.
- iPhone-app (`iphone/`) is nog de oude Binloo.
