// Uitlegpagina's voor mensen die op Google iets zoeken waar Pinloo bij helpt. Schrijven gebeurt in steden.mjs. Alles hier moet kloppen met wat de app echt doet.
export const GIDS = [
  { code: 'nl', pad: 'vrienden-terugvinden/', kort: 'Vrienden terugvinden op een festival', titel: 'Vrienden kwijt op een festival? Zo vind je elkaar terug | Pinloo', uitleg: 'Maak gratis een groep, stuur de link rond en zie op de kaart waar iedereen is. Zonder account en zonder app te downloaden.',
    kop: 'Vrienden kwijt op een festival? Zo vind je elkaar terug', knop: 'Maak een groep', van: 'gids', stuk: [
    ['', 'Eén keer naar de wc en je bent je groep kwijt. Bellen lukt niet door de muziek en “bij het podium” helpt ook niet. Met Pinloo zie je elkaar op de kaart.'],
    ['Zo werkt het', ['Open Pinloo en tik op Vrienden vinden.', 'Maak een groep en stuur de link of code naar je vrienden. Meedoen kan met hooguit 20 mensen.', 'Zie op de kaart waar iedereen is, en volg de pijl naar iemand toe.', 'Zet een afspreekpunt op de kaart, voor als jullie elkaar toch kwijtraken.']],
    ['Kost het iets?', 'Nee. Een groep tot 24 uur is gratis en niemand heeft een account nodig. Voor een heel festivalweekend is er Pinloo Plus, met groepen van 3 dagen. Dat kost eenmalig € 2,99 en alleen de maker van de groep heeft het nodig.'],
    ['Wie ziet waar ik ben?', 'Alleen de mensen in je groep. Je kunt altijd in één tik weg. De groep stopt vanzelf op de tijd die je kiest, en daarna worden alle plekken gewist.'],
    ['Goed om te weten', 'Je vrienden zien je alleen bewegen als Pinloo open op je scherm staat en je internet hebt. Op een vol festival is het netwerk soms traag. Spreek dus altijd ook een vaste plek af, en neem een powerbank mee.']] },
  { code: 'nl', pad: 'fiets-terugvinden/', kort: 'Je fiets terugvinden', titel: 'Waar staat mijn fiets? Onthoud de plek en loop terug | Pinloo', uitleg: 'Bewaar in één tik waar je fiets, auto of tent staat. Pinloo brengt je er met een pijl weer naartoe. Gratis en zonder account.',
    kop: 'Waar staat mijn fiets? Zo vind je hem altijd terug', knop: 'Onthoud mijn plek', van: 'gids', stuk: [
    ['', 'Na een avond uit staan er opeens honderden fietsen bij het station, en de jouwe is er één van. Bewaar daarom de plek als je hem neerzet.'],
    ['Zo werkt het', ['Zet je fiets neer en open Pinloo.', 'Tik op Plek onthouden en kies fiets, auto, tent of iets anders.', 'Zet er een notitie bij, zoals “rij 4, onderste rek”.', 'Later tik je op Naar mijn fiets en loop je achter de pijl aan.']],
    ['Kost het iets?', 'Eén plek onthouden is gratis, zonder account. Met Pinloo Plus (eenmalig € 2,99) bewaar je 10 plekken en een foto erbij.'],
    ['Tips voor een drukke stalling', ['Wacht even tot je locatie precies is voordat je wegloopt.', 'In een kelder of parkeergarage is je locatie minder precies. Schrijf dan het vak of de verdieping op.', 'Zoek een herkenningspunt dat er vannacht nog staat.']],
    ['Is mijn plek veilig?', 'De plek staat alleen op je eigen telefoon. Wij kunnen hem niet zien.']] },
  { code: 'nl', pad: 'toilet-in-de-stad/', kort: 'Een toilet vinden als je uit bent', titel: 'Toilet nodig in de stad? Vind snel een openbare wc | Pinloo', uitleg: 'Zie meteen welk toilet dichtbij is, of het open is en of het geld kost. Ook ’s avonds. Gratis en zonder account.',
    kop: 'Toilet nodig in de stad? Zo vind je er snel een', knop: 'Zoek een toilet', van: 'gids', stuk: [
    ['', 'Je bent uit, je moet, en overal staat een rij of een bordje “alleen voor klanten”. Pinloo laat zien welk toilet dichtbij is en brengt je erheen.'],
    ['Zo werkt het', ['Open Pinloo en tik op Toilet zoeken.', 'Je ziet het dichtstbijzijnde toilet, met de afstand.', 'Volg de pijl of de route op de kaart.']],
    ['Alleen wat je nodig hebt', 'Filter op nu open, gratis, schoon, rolstoel, verschoontafel, dames of heren. Openingstijden en prijzen staan erbij als ze bekend zijn.'],
    ['’s Avonds en ’s nachts', 'Veel openbare toiletten gaan ’s avonds dicht. Zet daarom het filter Nu open aan. Ga niet wildplassen: dat is verboden en kan je een boete kosten.'],
    ['Hoe weet Pinloo dit?', 'Uit OpenStreetMap, lijsten van gemeenten en aanvullingen van bezoekers. Er staan alleen toiletten op waarvan een bron zegt dat ze er zijn. Klopt er iets niet, dan kun je dat in de app melden.']] },
  { code: 'nl', pad: 'toilet-met-kinderen/', kort: 'Onderweg met kinderen: snel een wc', titel: 'Kind moet plassen onderweg? Vind snel een toilet | Pinloo', uitleg: '“Mama, ik moet plassen.” Zie meteen welk toilet dichtbij is, of het open is en of er een verschoontafel is. Gratis, zonder account.',
    kop: 'Je kind moet nú plassen? Zo vind je snel een toilet', knop: 'Zoek een toilet', van: 'gids', stuk: [
    ['', 'Een half uur geleden hoefde er niemand. Nu moet het meteen. Pinloo laat zien welk toilet dichtbij is en brengt je erheen.'],
    ['Zo werkt het', ['Open Pinloo en tik op Toilet zoeken.', 'Tik op Filter en zet aan wat je nodig hebt, zoals Nu open, Gratis of Met verschoontafel.', 'Volg de pijl of de route op de kaart.']],
    ['Met een baby', 'Zet het filter Met verschoontafel aan. Je ziet dan alleen toiletten waarvan bekend is dat er een verschoontafel is. Niet elke plek is al aangevuld. Zie je niets, zet het filter dan uit en kijk bij Meer info.'],
    ['In de auto', 'Laat iemand anders zoeken, of stop eerst op een veilige plek. Kijk nooit op je telefoon terwijl je rijdt.'],
    ['Tips voor een dagje weg', ['Kijk voor je vertrekt al waar de toiletten zijn.', 'Ga met zijn allen als er een toilet is, ook als niemand hoeft.', 'Neem kleingeld mee: sommige toiletten kosten geld.']]] },
  { code: 'nl', pad: 'rolstoeltoilet/', kort: 'Een rolstoeltoilet vinden', titel: 'Rolstoeltoilet in de buurt vinden | Pinloo', uitleg: 'Zie openbare toiletten waarvan bekend is dat ze geschikt zijn voor een rolstoel. Met tijden en prijs als die bekend zijn. Gratis, zonder account.',
    kop: 'Een rolstoeltoilet in de buurt vinden', knop: 'Zoek een toilet', van: 'gids', stuk: [
    ['', 'Een toilet dichtbij is niet genoeg als je er niet in kunt. In Pinloo zie je alleen de toiletten waarvan bekend is dat ze geschikt zijn voor een rolstoel.'],
    ['Zo werkt het', ['Open Pinloo en tik op Filter.', 'Zet Geschikt voor een rolstoel aan.', 'Tik op Laat zien en kies een toilet.', 'Volg de pijl of de route op de kaart.']],
    ['Hoe weet Pinloo dit?', 'Uit OpenStreetMap, lijsten van gemeenten en aanvullingen van bezoekers. Staat er niets over een rolstoel bij, dan laten we dat toilet niet zien met dit filter. Zo gokken we niet.'],
    ['Goed om te weten', 'Pinloo weet niet hoe breed een deur is of hoeveel draairuimte er is. Een lift of deur kan ook kapot zijn. Heb je een plek echt nodig, bel dan liever even van tevoren.'],
    ['Help anderen', 'Weet jij of een toilet geschikt is? Als je er staat, kun je dat in de app aanvullen. Dat kost een paar tikken en je hebt geen account nodig.']] },
  { code: 'nl', pad: 'waterfles-vullen/', kort: 'Gratis je waterfles vullen', titel: 'Gratis je waterfles vullen: watertappunt in de buurt | Pinloo', uitleg: 'Zie waar je gratis drinkwater kunt tappen in de buurt. Handig in de zomer, op de fiets en tijdens een dag in de stad.',
    kop: 'Gratis je waterfles vullen in de buurt', knop: 'Zoek drinkwater', van: 'gids', stuk: [
    ['', 'Een flesje water kopen hoeft niet. In veel steden staan tappunten waar je gratis je eigen fles vult.'],
    ['Zo werkt het', ['Open Pinloo en tik op Filter.', 'Kies Drinkwater.', 'Kies een tappunt en volg de pijl of de route op de kaart.']],
    ['Kost het iets?', 'Nee. Pinloo laat openbare waterpunten zien en zoeken is gratis, zonder account.'],
    ['Goed om te weten', ['In de winter gaan veel tappunten dicht tegen de vorst.', 'Laat het water even lopen voordat je je fles vult.', 'Is een tappunt weg of kapot? Meld het in de app, dan loopt niemand voor niets.']]] },
  { code: 'en', pad: 'en/find-friends-festival/', kort: 'Find your friends at a festival', titel: 'Lost your friends at a festival? Find each other | Pinloo', uitleg: 'Start a free group, share the link and see everyone on the map. No account and no app store download needed.',
    kop: 'Lost your friends at a festival? Find each other again', knop: 'Start a group', van: 'gids', stuk: [
    ['', 'One trip to the toilet and your group is gone. Calling is hopeless next to the speakers. With Pinloo you see each other on the map.'],
    ['How it works', ['Open Pinloo and tap Find friends.', 'Start a group and send the link or code to your friends. Up to 20 people can join.', 'See where everyone is and follow the arrow to a friend.', 'Set a meeting point on the map in case you lose each other anyway.']],
    ['Is it free?', 'Yes. A group for up to 24 hours is free and nobody needs an account. For a whole festival weekend, Pinloo Plus has groups that last 3 days. It is a one-time € 2.99, and only the person who starts the group needs it.'],
    ['Who can see me?', 'Only the people in your group. You can leave with one tap. The group ends by itself at the time you choose, and all locations are then deleted.'],
    ['Good to know', 'Friends only see you move while Pinloo is open on your screen and you have a connection. Networks get slow at busy festivals, so always agree on a fixed meeting spot too, and bring a power bank.']] },
  { code: 'en', pad: 'en/find-my-bike/', kort: 'Find your parked bike', titel: 'Where did I park my bike? Save the spot and walk back | Pinloo', uitleg: 'Save where you left your bike, car or tent with one tap. Pinloo points you back to it. Free, no account.',
    kop: 'Where did I park my bike? Never lose it again', knop: 'Remember my place', van: 'gids', stuk: [
    ['', 'You come out of the station and there are hundreds of bikes, one of which is yours. Save the spot when you park it.'],
    ['How it works', ['Park your bike and open Pinloo.', 'Tap Remember a place and choose bike, car, tent or something else.', 'Add a note, such as “row 4, bottom rack”.', 'Later, open Pinloo and follow the arrow back.']],
    ['Is it free?', 'Remembering one place is free, with no account. Pinloo Plus (a one-time € 2.99) saves 10 places, each with a photo.'],
    ['Is my place private?', 'The place is only stored on your own phone. We cannot see it.']] }
];
