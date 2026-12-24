# Binloo op je eigen iPhone zetten (gratis)

Je hebt nodig: je MacBook, je iPhone, een kabel en je Apple-account. Het kost niks.

1. **Xcode installeren.** Open de App Store op je Mac, zoek `Xcode` en installeer hem. Dat is een grote download. Open Xcode één keer en kies iOS als hij daarom vraagt.
2. **De app openen.** Pak de zip uit in je map Documenten. Open `Binloo-iPhone`, dan `ios`, dan `App` en dubbelklik op `App.xcodeproj`. Kies `Trust & Open` als hij dat vraagt. Wacht tot rechtsboven niks meer laadt.
3. **Inloggen.** Kies boven in het menu `Xcode`, `Settings`, `Accounts` (of `Apple Accounts`), tik op de plus en log in met je eigen Apple-account.
4. **Je naam kiezen.** Klik links bovenaan op het blauwe `App`, dan op het tabblad `Signing & Capabilities`. Kies bij `Team` je eigen naam met `(Personal Team)`. Zie je een rode fout over `Bundle Identifier`? Zet er dan iets achter, zoals `nl.binloo.proef.toine`.
5. **Je iPhone aansluiten.** Gebruik de kabel en tik op je iPhone op `Vertrouw`. Kies je iPhone boven in het midden van Xcode.
6. **Ontwikkelaarsmodus aanzetten.** Op je iPhone: `Instellingen`, `Privacy en beveiliging`, helemaal onderaan `Ontwikkelaarsmodus`. Zet hem aan. Je iPhone start opnieuw op.
7. **Starten.** Klik in Xcode linksboven op de driehoek (▶).
8. **Jezelf vertrouwen.** Zegt je iPhone dat de ontwikkelaar niet vertrouwd is? Ga naar `Instellingen`, `Algemeen`, `VPN en apparaatbeheer`, tik op je Apple-account en kies `Vertrouw`. Klik daarna nog eens op ▶.

Na 7 dagen doet de gratis app het niet meer. Doe dan alleen stap 5 en 7 opnieuw. Je gegevens blijven staan als je de app niet verwijdert.

## Voor wie eraan bouwt
- `npm ci` en `npm run klaar` (Node 24 of nieuwer) zetten de website in de app: `maak.mjs` maakt `www/`, Capacitor kopieert die naar `ios/`.
- `laag.js` laadt als eerste en geeft locatie, trillen, delen en 'scherm blijft aan' door aan de iPhone. Bakken en toiletten komen van de live website.
- `nl.binloo.proef` is bewust een proefnaam. Kies de echte naam pas met een betaald Apple-account.
- Icoon en startscherm: `python3 iphone/beeld.py`. Proef: `python3 tests/run.py iphone_laag`.
