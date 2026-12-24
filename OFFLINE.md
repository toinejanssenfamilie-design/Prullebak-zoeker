# Snel, zonder internet en nieuwe versies
- `node scripts/bouw.mjs` maakt `_site`, controleert alle verwijzingen en schrijffouten, en vult `LIJST` en `VERSIE` in `sw.js`. Ontbreekt er iets, dan stopt de bouw en blijft de oude website staan. **Nieuwe bestanden hoef je dus nergens meer in te vullen**: zet ze in `js/`, `css/`, `icons/`, `img/`, `fonts/` of `vendor/` en laad ze in `index.html`.
- Zelf testen? Bouw eerst en open `_site`. De losse `sw.js` in de repository doet expres niets.
- Starten gaat altijd vanaf het toestel. Een nieuwe versie wordt op de achtergrond opgehaald en per bestand gecontroleerd (SHA-256). Eén kapot of half bestand: de oude versie blijft.
- De nieuwe versie start na een tik op "Nieuwe versie klaar", of vanzelf de volgende keer dat je de app opent. Nooit midden in gebruik.
- `data/*.json` gaat los daarvan: eerst de bewaarde lijst, daarna stil verversen. Is de lijst ouder dan 8 dagen, dan wacht de app maximaal 4 seconden op een nieuwe.
- Is er een bak gekozen, dan wacht de knop "Nieuwe versie klaar" tot je het kaartje sluit.
- De vloeiende kaart (OpenFreeMap) bewaart stukken die je al zag, hooguit 500 (`prullenbak-kaart`). Zo zie je de kaart ook zonder internet.
- Gewone kaartbeelden bewaren we niet zelf. Dat mag niet van OpenStreetMap: https://operations.osmfoundation.org/policies/tiles/ De browser onthoudt ze gewoon zoals bij elke website.

## Noodrem
Is een versie stuk en helpt een gewone nieuwe versie niet?
1. GitHub > Actions > Website > Run workflow > vink **NOODREM** aan > Run workflow.
2. Elk toestel met internet wist bij het openen de bewaarde app en laadt alles weer van internet. Bewaarde bakken en instellingen blijven staan.
3. Los de fout op. Draai de workflow daarna gewoon, zonder vinkje. Elke push of de maandagse ronde zet de noodrem ook weer uit.
Haal `sw.js` nooit weg en geef het nooit een andere naam: dan kunnen toestellen op een oude versie blijven hangen.
Eén gebruiker met problemen: Meer > App herstellen.

## Links met een actie
`?doe=zoek` (prullenbak), `?doe=glas`, `?doe=papier`, `?doe=plastic`, `?doe=container`, `?doe=afval` (afvalhulp), `?doe=dichtbij`.
De iPhone kent geen snelkeuzes in het manifest en opent een webapp altijd op de `start_url`. Daarom heeft `snelknop.html` een eigen manifest.
