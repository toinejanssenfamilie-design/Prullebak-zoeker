// Waar hoort het? [naam, soort bak (PB.TYPES) of doel (AFVALDOEL), uitleg, zoekwoorden]
// Regels nagekeken op 23 december 2026. Populaire en gevaarlijke dingen staan bovenaan.
globalThis.AFVAL = [
  // Statiegeld
  ['Blikje', 'statiegeld', 'Op bijna elk drankblikje zit 15 cent statiegeld. Lever het in bij een supermarkt of inleverpunt. Geen statiegeldlogo? Dan bij plastic en blik.', 'blikjes blikie blikkie blik drankblikje bierblikje colablikje cola bier frisdrank energy redbull red bull monster statiegeld stasiegeld statigeld'],
  ['Plastic flesje', 'statiegeld', 'Op flesjes water en frisdrank zit 15 of 25 cent statiegeld. Lever ze in bij een supermarkt of inleverpunt. Geen statiegeldlogo? Dan bij plastic.', 'plastic flesjes fles flessen petfles petflesje pet waterfles waterflesje colafles cola frisdrank water statiegeld stasiegeld statigeld'],
  ['Bierflesje van glas', 'statiegeld', 'Zit er statiegeld op? Lever het in bij de supermarkt. Anders mag het in de glasbak.', 'bierflesjes bierfles bierflessen bier krat bierkrat statiegeld stasiegeld'],

  // Gevaarlijk: nooit zomaar in een bak
  ['Batterij', 'batterij', 'Nooit in een prullenbak: kans op brand. Lever hem in bij een supermarkt, bouwmarkt of de milieustraat.', 'batterijen baterij baterijen batterei batery knoopcel knoopcellen penlite oplaadbaar lithium'],
  ['Vape', 'batterij', 'Nooit in een prullenbak: er zit een batterij in. Lever hem in bij een supermarkt, bouwmarkt, vapewinkel of de milieustraat.', 'vapes veep veeps weep e-sigaret e-sigaretten esigaret elektrische sigaret wegwerpvape puff pod elfbar'],
  ['Powerbank of losse accu', 'batterij', 'Nooit in een prullenbak: kans op brand. Breng hem naar de milieustraat of een inleverbak voor batterijen.', 'powerbanks power bank powerbenk accu accus accu\'s acu lithium telefoonaccu gereedschapsaccu accu’s'],
  ['Fietsaccu', 'milieustraat', 'Nooit bij het restafval: kans op brand. Breng hem naar de milieustraat.', 'fietsaccus fietsaccu\'s e-bike ebike elektrische fiets stepaccu scooter fatbike accu batterij fietsaccu’s'],
  ['Autoaccu', 'milieustraat', 'Dit is klein chemisch afval. Breng hem naar de milieustraat.', 'autoaccus autoaccu\'s auto accu startaccu motoraccu accubak batterij autoaccu’s'],
  ['Medicijnen', 'apotheek', 'Breng ze naar de apotheek. De meeste apotheken nemen ze aan. Spoel ze nooit door de wc of gootsteen.', 'medicijn medicijen medicatie pillen pil tabletten drankje hoestdrank zalf antibiotica paracetamol medisijnen'],
  ['Naald of spuit', 'apotheek', 'Nooit los in een bak of zak: iemand kan zich prikken. Doe hem in een naaldcontainer en vraag de apotheek waar je die inlevert.', 'naalden spuiten injectienaald injectienaalden injectiespuit naaldcontainer insuline insulinepen prikpen lancet diabetes'],
  ['As van openhaard of barbecue', 'container', 'Laat de as eerst helemaal koud worden. Hete as kan brand geven. Koude as hoort bij het restafval, niet bij het gft.', 'hete as hete kolen kooltjes houtskool briketten bbq barbecue barbeque haard kachel vuurkorf vuur'],
  ['Spuitbus (leeg)', 'plastic', 'Alleen als hij helemaal leeg is. Twijfel je? Dan bij het restafval.', 'spuitbussen spuitbusje spuit bus deo deodorant haarlak slagroom aerosol verf graffiti'],
  ['Spuitbus (niet leeg)', 'milieustraat', 'Zit er verf of een ander chemisch middel in? Breng hem naar de milieustraat. Andere spuitbussen met een restje: bij het restafval.', 'spuitbussen volle spuitbus deo deodorant haarlak verf graffiti aerosol insectenspray'],
  ['Aansteker', 'container', 'Alleen als hij leeg is. Zit er nog gas in? Breng hem naar de milieustraat.', 'aanstekers aansteeker ansteker vuurtje gas'],
  ['Gasfles of gaspatroon', 'milieustraat', 'Nooit in een prullenbak of bij plastic en blik. Vraag de milieustraat waar je hem kunt inleveren.', 'gasflessen gaspatronen gasblik gasblikje campinggas butaan propaan gastank kookgas'],
  ['Lachgasfles', 'milieustraat', 'Nooit in een prullenbak: er kan nog druk op staan. Vraag de milieustraat waar je hem kunt inleveren.', 'lachgas lachgasflessen lachgascilinder cilinder cylinder tank ballon'],
  ['Vuurwerk (niet afgestoken)', 'verkoper', 'Nooit in een bak. Breng het terug naar de verkoper.', 'vuurwerk vuurwek rotje rotjes vuurpijl vuurpijlen knaller siervuurwerk oud en nieuw'],
  ['Vuurwerk (afgestoken)', 'container', 'Resten van afgestoken vuurwerk horen bij het restafval.', 'vuurwerkresten vuurwerkafval vuurwek rotjes vuurpijl knaller oud en nieuw'],
  ['Verf of chemisch afval', 'milieustraat', 'Dit is klein chemisch afval. Breng het naar de milieustraat.', 'verfresten vervresten lak beits kca chemicalien chemisch gif'],
  ['Terpentine of verdunner', 'milieustraat', 'Dit is klein chemisch afval. Breng het naar de milieustraat.', 'terpetine wasbenzine thinner white spirit afbijtmiddel kwastreiniger oplosmiddel'],
  ['Benzine, lampenolie of motorolie', 'milieustraat', 'Dit is klein chemisch afval. Breng het naar de milieustraat.', 'diesel brandstof petroleum afgewerkte olie remolie oliefilter'],
  ['Gootsteenontstopper', 'milieustraat', 'Zit er nog iets in? Dat is klein chemisch afval. Breng het naar de milieustraat.', 'ontstopper afvoerontstopper kca chemisch'],
  ['Bestrijdingsmiddel', 'milieustraat', 'Dit is klein chemisch afval. Breng het naar de milieustraat.', 'gif insectengif mierengif onkruidverdelger rattengif pesticide spray'],
  ['Asbest', 'bel', 'Breek of zaag het niet. Bel eerst je gemeente: voor asbest gelden strenge regels.', 'asbestplaat asbestplaten golfplaat golfplaten asbes'],

  // Lampen en apparaten
  ['Ledlamp, spaarlamp of tl-buis', 'winkel', 'Lever hem in bij een winkel met een inleverbak of bij de milieustraat.', 'lamp lampen lampje ledlampen led spaarlampen tl buis tl-buizen tlbuis'],
  ['Gloeilamp of halogeenlamp', 'container', 'Hoort bij het restafval, niet in de glasbak.', 'lamp lampen peertje gloeilampen halogeen halogeenlampen gloeilampje'],
  ['Telefoon of klein apparaat', 'winkel', 'Lever het in bij een elektronicawinkel, bouwmarkt of de milieustraat.', 'telefoons telefoon mobiel gsm smartphone iphone samsung tablet ipad apparaten elektrisch elektronica electronica rekenmachine afstandsbediening'],
  ['Oplader, kabel of oortjes', 'winkel', 'Hoort bij kapotte apparaten. Lever het in bij een elektronicawinkel of de milieustraat.', 'opladers kabels kabeltje snoer stekker usb oordopjes airpods koptelefoon headset lader'],
  ['Laptop, computer of tv', 'milieustraat', 'Breng hem naar de milieustraat. Koop je een nieuwe? Dan mag je de oude gratis inleveren.', 'laptops pc computers televisie televisies tv\'s beeldscherm monitor printer playstation xbox console tv’s'],
  ['Wasmachine of koelkast', 'milieustraat', 'Breng hem naar de milieustraat. Koop je een nieuwe? Dan mag je de oude gratis inleveren.', 'koelkasten vriezer diepvries droger vaatwasser oven magnetron fornuis witgoed wasmachines'],
  ['Elektrische tandenborstel of scheerapparaat', 'winkel', 'Hier zit een batterij in. Lever het in bij een elektronicawinkel of de milieustraat.', 'elektrisch oral-b tandenborstels tondeuse trimmer'],
  ['Kerstverlichting', 'winkel', 'Hoort bij kapotte apparaten. Lever het in bij een elektronicawinkel of de milieustraat.', 'kerstlampjes kerstlichtjes lichtsnoer kerst lampjes feestverlichting'],
  ['Speelgoed met batterij of stekker', 'winkel', 'Haal de batterij eruit als dat kan. Lever beide in bij een winkel met inleverbakken of de milieustraat.', 'elektrisch speelgoed robot batterijen speelgoedauto drone'],

  // Glas
  ['Wijnfles', 'glas', 'Er mag een dop of deksel op blijven.', 'wijnflessen fles flessen drank sterke drank likeur whisky wodka prosecco champagne glas'],
  ['Glazen pot', 'glas', 'Maak de pot leeg. Omspoelen hoeft niet. Het deksel mag erop blijven.', 'glazen potten potje potjes jampot jam saus pindakaas augurk appelmoes babyvoeding glas'],
  ['Parfumflesje', 'glas', 'Een leeg glazen flesje mag in de glasbak.', 'parfum parfumflesjes parfumfles geurtje luchtje aftershave cosmetica'],
  ['Nagellak', 'glas', 'Het flesje mag in de glasbak.', 'nagellakje nagellakjes nagelak nagellakflesje nagels lak'],
  ['Drinkglas', 'container', 'Hoort niet in de glasbak. Pak het goed in, ook als het kapot is.', 'drinkglazen glas glazen wijnglas wijnglazen bierglas kapot glas scherven kristal'],
  ['Servies of porselein', 'container', 'Hoort niet in de glasbak. Kapot? Pak het goed in. Nog heel? Breng het naar de kringloopwinkel.', 'bord borden kop kopje mok mokken schaal aardewerk keramiek stenen scherven'],
  ['Spiegel of ruit', 'milieustraat', 'Hoort niet in de glasbak. Vraag de milieustraat waar het heen moet.', 'spiegels ruiten raam ramen vensterglas glasplaat vlakglas'],

  // Plastic, blik en pakken
  ['Chipszak', 'plastic', 'Mag bij plastic, ook met een zilverkleurige binnenkant. Maak hem leeg.', 'chipszakken chips zak zakje chipzak chipszakje sjips'],
  ['Plastic zak of verpakking', 'plastic', 'Maak de verpakking leeg.', 'plastic zakken zakje zakjes tas tasje folie verpakkingen plestic plasic plastiek'],
  ['Plastic bakje', 'plastic', 'Zoals een bakje van salade, groente of fruit. Maak het leeg.', 'bakjes saladebakje fruitbakje groentebakje bak kipbakje sushi vleesbakje maaltijdbakje'],
  ['Drinkpak', 'plastic', 'Zoals een melkpak of sappakje. Hoort niet bij papier. Maak het leeg.', 'drinkpakken drinkpakje drinkpakjes drankkarton melk melkpak melkpakken sap sappak sappakje sappakjes pakje karton vla yoghurt wijn soep'],
  ['Melkfles of sapfles van plastic', 'plastic', 'Zit er statiegeld op? Lever de fles dan in. Anders: leegmaken en bij plastic.', 'melkflessen sapflessen zuivel yoghurtdrank smoothie karnemelk fles flessen'],
  ['Conservenblik', 'plastic', 'Maak het blik leeg.', 'conservenblikken conserveblik blikken soepblik soep bonen blik groenteblik tonijn kattenvoer hondenvoer'],
  ['Aluminiumfolie', 'plastic', 'Mag bij plastic en blik. Haal etensresten eraf.', 'zilverpapier aluminium folie alufolie aluminiumfoelie aluminimumfolie zilverfolie'],
  ['Aluminium bakje', 'plastic', 'Maak het leeg.', 'aluminium bakjes schaaltje schaaltjes aluminiumbakje ovenbakje afhaalbakje'],
  ['Koffiecup', 'plastic', 'Mag bij plastic en blik. Sommige merken nemen cups ook terug.', 'koffiecups koffiecupje koffiecupjes koffie cup capsule capsules nespresso dolce gusto'],
  ['Deksel of dop van metaal', 'plastic', 'Los deksel? Bij plastic en blik. Zit hij op een glazen pot of fles? Dan mag hij mee in de glasbak.', 'deksels doppen dopje dopjes bierdop bierdopje bierdopjes kroonkurk kroonkurken schroefdeksel'],
  ['Cupje van een waxinelichtje', 'plastic', 'Het lege metalen cupje mag bij plastic en blik.', 'waxinelichtje waxinelichtjes theelichtje theelichtjes waxine kaars kaarsje'],
  ['Yoghurtbeker of vlabeker', 'plastic', 'Maak hem leeg.', 'yoghurtbekers yoghurtbekertje yoghurt joghurt vla bekertje ijsbeker plastic beker bekers'],
  ['Boterkuipje', 'plastic', 'Maak het leeg.', 'boterkuipjes kuipje kuipjes margarine smeerkaas sausbakje boter'],
  ['Shampoofles of zeepfles', 'plastic', 'Maak de fles leeg.', 'shampooflessen shampoo sjampo douchegel flacon flacons zeep zeepflessen conditioner'],
  ['Wasmiddelfles', 'plastic', 'Maak de fles leeg.', 'wasmiddel wasmiddelflessen wasverzachter afwasmiddel flacon'],
  ['Fles van bleek of schoonmaakmiddel', 'plastic', 'Alleen als de fles helemaal leeg is.', 'bleek bleekmiddel chloor schoonmaakmiddel allesreiniger flessen'],
  ['Knijpfles van saus', 'plastic', 'Maak de fles leeg.', 'knijpflessen ketchup mayo mayonaise saus curry mosterd sausfles'],
  ['Azijnfles van plastic', 'plastic', 'Maak de fles leeg.', 'azijn azijnflessen schoonmaakazijn'],
  ['Siroopfles van metaal', 'plastic', 'Maak de fles leeg. Hij mag bij plastic en blik.', 'siroop siroopflessen siroopblik limonade ranja karvan cevitam'],
  ['Verpakking van kaas, vlees of vis', 'plastic', 'Maak hem leeg. Een schaaltje van piepschuim hoort bij het restafval.', 'vleesverpakking kaasverpakking vleeswaren kip vis verpakkingen vacuum'],
  ['Broodzak of pastazak van plastic', 'plastic', 'Maak de zak leeg.', 'broodzakken brood zak pasta rijst rijstzak pastazakken'],
  ['Boterhamzakje', 'plastic', 'Maak het zakje leeg.', 'boterhamzakjes boterham zakje lunchzakje broodzakje'],
  ['Snoepzak', 'plastic', 'Een lege plastic snoepzak mag bij plastic.', 'snoepzakken snoep zak drop dropzak snoepgoed'],
  ['Soepzak of stazak', 'plastic', 'Maak de zak leeg.', 'soepzakken stazakken sauszak soep navulzak'],
  ['Plastic plantenpotje', 'plastic', 'Haal de aarde eruit.', 'plantenpotjes plantenpot plantenpotten bloempot plantpot kweekpot'],
  ['Pillenpotje', 'plastic', 'Alleen als het leeg is. Medicijnen breng je naar de apotheek.', 'pillenpotjes pillenpot vitaminepotje vitamine vitaminepot'],
  ['Pillenstrip', 'plastic', 'Alleen als de strip leeg is. Zitten er nog pillen in? Breng hem naar de apotheek.', 'pillenstrips doordrukstrip doordrukstrips medicijnstrip blister strip kauwgomstrip paracetamol'],
  ['Deodorantroller', 'plastic', 'Een lege plastic roller mag bij plastic.', 'deoroller deodorant deo roller rollers'],
  ['Leeg verfblik', 'plastic', 'Alleen als het blik helemaal leeg is. Met verf erin: naar de milieustraat.', 'verfblikken verf blik verfemmer verfpot lak'],
  ['Wijnpak met tap', 'papier', 'De doos hoort bij papier. De lege zak hoort bij plastic.', 'wijnpakken bag in box wijndoos wijn kartonnen wijn tapje'],

  // Papier
  ['Krant of tijdschrift', 'papier', 'Droog en schoon. Haal plastic eromheen weg.', 'kranten tijdschriften folder folders reclame reclamefolder blad magazine'],
  ['Papier', 'papier', 'Droog en schoon. Snippers mogen ook.', 'schrijfpapier printpapier tekenpapier schrift schriften snippers papiersnippers brief brieven papiertje pampier'],
  ['Boek', 'papier', 'Mag bij papier, ook met kaft. Nog goed? Breng het naar de kringloopwinkel.', 'boeken schoolboek schoolboeken stripboek brochure'],
  ['Karton of doos', 'papier', 'Maak de doos plat. Scheur een grote doos in stukken.', 'kartonnen dozen doosje pakket verzenddoos bezorgdoos schoenendoos bol amazon carton'],
  ['Pizzadoos', 'papier', 'Een beetje vet mag. Zit er eten of veel vet aan? Dan bij het restafval.', 'pizzadozen pizza doos pitsadoos taartdoos taartdozen vet'],
  ['Kassabon', 'papier', 'Mag bij het papier.', 'kassabonnen kassabonnetje bon bonnen bonnetje bonnetjes kasabon'],
  ['Eierdoos', 'papier', 'Een doos van karton mag bij papier.', 'eierdozen eierdoosje eieren doos eierkarton'],
  ['Envelop', 'papier', 'Mag ook met een venster. Zit er bubbeltjesplastic in? Dan bij het restafval.', 'enveloppen enveloppe envelopje brief post bubbelenvelop bubbeltjes vensterenvelop'],
  ['Cadeaupapier', 'papier', 'Inpakpapier mag bij papier. Zit er een laagje plastic op? Dan bij het restafval.', 'kadopapier inpakpapier cadeau kado sinterklaas kerst pakpapier'],
  ['Wc-rolletje', 'papier', 'Het lege kartonnen rolletje mag bij papier.', 'wc-rolletjes wc rol wcrol wc-rollen closetrol toiletrol keukenrol'],
  ['Papieren zak', 'papier', 'Alleen als hij schoon en droog is.', 'papieren zakken papieren tas tassen broodzak bakkerszak meelzak'],

  // Onderweg
  ['Koffiebeker', 'straat', 'Een kartonnen beker hoort niet bij papier en niet bij plastic.', 'koffiebekers koffiebekertje beker bekers to go thee karton kartonnen beker starbucks'],
  ['Zakdoekje of servet', 'straat', 'Gebruikt? Dan hoort het niet bij papier.', 'zakdoekjes zakdoek servetten servetje tissue tissues papier snotlap'],
  ['Snoeppapiertje', 'straat', 'Onderweg kan het in een prullenbak.', 'snoeppapiertjes snoep snoepje wikkel wikkels reep repen papiertje mars snickers'],
  ['Frietbakje van karton', 'straat', 'Karton met etensresten hoort niet bij papier.', 'frietbakjes friet patat patatbak frietbak snackbar snack mcdonalds hamburger zakje'],
  ['Kauwgom', 'straat', 'Gooi kauwgom nooit op straat.', 'kauwgum kouwgom kougom kauwgommetje'],
  ['Sigaret of peuk', 'straat', 'Maak de peuk eerst helemaal uit.', 'sigaretten peuken peukje peukjes sigaar shag tabak joint roken filter asbak'],
  ['IJsstokje of prikker', 'straat', 'Onderweg kan het in een prullenbak. Thuis hoort het bij het restafval.', 'ijsstokjes ijstokje ijsje stokje sateprikker prikkers tandenstoker tandenstokers'],
  ['Hondenpoepzakje', 'straat', 'Knoop het zakje dicht. Er staan ook aparte hondenpoepbakken op de kaart bij Alle bakken.', 'hondenpoepzakjes hondenpoep honden poep hond poepzakje poepzakjes drol uitwerpselen'],
  ['Etensresten', 'straat', 'Onderweg kan het in een prullenbak. Thuis hoort het bij het gft.', 'eten restje restjes fruit schil schillen klokhuis klokhuizen banaan bananenschil appel gft groente'],

  // Gft thuis
  ['Brood', 'gft', 'Oud brood hoort thuis in de gft-bak.', 'boterham boterhammen broodje broodjes oud brood gft korst'],
  ['Koffiedik, koffiefilter of koffiepad', 'gft', 'Hoort thuis in de gft-bak. Koffiecups niet: die mogen bij plastic en blik.', 'koffie koffieprut koffiedrab filters koffiefilters koffiepads pads senseo gft'],
  ['Theezakje', 'gft', 'Hoort thuis in de gft-bak.', 'theezakjes thee zakje teezakje gft'],
  ['Eierschaal', 'gft', 'Hoort thuis in de gft-bak.', 'eierschalen eierschil ei eieren gft'],
  ['Vlees, vis of botjes', 'gft', 'Resten van je maaltijd horen thuis in de gft-bak.', 'vleesresten bot botten kip kippenbotjes graat graten visresten gft'],
  ['Jus of gestold bakvet', 'gft', 'Een restje hard geworden vet mag thuis in de gft-bak. Frituurvet niet.', 'bakvet jus vet braadvet gft'],
  ['Bloemen en planten', 'gft', 'Horen thuis in de gft-bak. Haal plastic en touwtjes eraf.', 'bloem bos bloemen boeket plant kamerplant plantje gft'],
  ['Blad en gras', 'gft', 'Hoort thuis in de gft-bak.', 'bladeren blaadjes gras grasmaaisel tuinafval gft tuin'],
  ['Potgrond', 'gft', 'Een beetje potgrond mag thuis in de gft-bak.', 'aarde tuinaarde grond potaarde gft'],
  ['Takken en snoeiafval', 'gft', 'Klein snoeiafval mag thuis in de gft-bak. Veel of dikke takken: naar de milieustraat.', 'tak takjes snoeien heg tuinafval boomstam hout gft'],

  // Restafval
  ['Luier', 'container', 'Hoort bij het restafval.', 'luiers luiertje luijer pamper pampers baby incontinentie'],
  ['Maandverband of tampon', 'container', 'Hoort bij het restafval.', 'tampons maandverbanden inlegkruisje inlegkruisjes ongesteld menstruatie'],
  ['Condoom', 'container', 'Hoort bij het restafval.', 'condooms kondoom'],
  ['Vochtig doekje', 'container', 'Hoort bij het restafval.', 'vochtige doekjes schoonmaakdoekje schoonmaakdoekjes billendoekjes babydoekjes vochtig toiletpapier'],
  ['Gebruikt keukenpapier', 'container', 'Hoort niet bij papier.', 'keukenrol keukenpapier papieren doekje vies papier'],
  ['Mondkapje', 'container', 'Hoort bij het restafval.', 'mondkapjes mondmasker mondkap masker corona'],
  ['Wegwerphandschoen', 'container', 'Hoort bij het restafval.', 'wegwerphandschoenen latex handschoen handschoenen rubber'],
  ['Pleister of verband', 'container', 'Hoort bij het restafval.', 'pleisters verbandje gaasje ehbo zwachtel'],
  ['Wattenstaafje of watje', 'container', 'Hoort bij het restafval.', 'wattenstaafjes watten watjes wattenschijfje oorstokje'],
  ['Tandenborstel', 'container', 'Een gewone tandenborstel hoort bij het restafval. Een elektrische lever je in.', 'tandenborstels tandeborstel flosdraad floss'],
  ['Scheermesje', 'container', 'Pak het goed in, zodat niemand zich snijdt.', 'scheermesjes scheermes krabber gillette mesje mes'],
  ['Kattenbakkorrels', 'container', 'Horen bij het restafval.', 'kattenbak kattebak kattebakkorrels kattengrit katten poep kat'],
  ['Stofzuigerzak', 'container', 'De zak en het stof horen bij het restafval, niet bij het gft.', 'stofzuigerzakken stofzuiger stof veegsel'],
  ['Haar', 'container', 'Hoort bij het restafval.', 'haren hondenhaar kattenhaar kapper'],
  ['Kaars of kaarsvet', 'container', 'Hoort bij het restafval. Laat de kaars eerst afkoelen.', 'kaarsen kaarsresten kaarsje was stompje'],
  ['Kurk', 'container', 'Een kurk van een fles hoort bij het restafval.', 'kurken wijnkurk wijnkurken'],
  ['Piepschuim', 'container', 'Hoort niet bij plastic. Kleine stukken bij het restafval. Grote stukken naar de milieustraat.', 'piepschuin piepschium tempex styropor foam schuim eps vleesschaaltje vulmateriaal'],
  ['Netje van fruit of uien', 'container', 'Hoort niet bij plastic.', 'netjes sinaasappelnetje uiennetje fruitnetje mandarijn sinaasappels net'],
  ['Composteerbaar plastic', 'container', 'Hoort niet bij plastic en niet bij gft. Alleen speciale gft-zakken met het kiemplantlogo mogen bij gft.', 'bioplastic biologisch afbreekbaar afbreekbaar compost gft-zak composteerbare zak'],
  ['Stevige boodschappentas', 'container', 'Kapot? Een dikke plastic tas hoort niet bij de plastic verpakkingen.', 'boodschappentassen shopper shoppers bigshopper big shopper tas tassen'],
  ['Bakpapier', 'container', 'Hoort niet bij papier.', 'bak papier vetvrij papier ovenpapier'],
  ['Foto', 'container', 'Een afgedrukte foto hoort niet bij papier.', 'foto\'s fotos fotopapier polaroid foto’s'],
  ['Behang', 'container', 'Hoort niet bij papier.', 'behangpapier vliesbehang behangresten'],
  ['Sticker of stickervel', 'container', 'Hoort niet bij papier.', 'stickers stickervellen etiket etiketten'],
  ['Plakband', 'container', 'Hoort bij het restafval.', 'tape ducttape schilderstape plakbant verpakkingstape'],
  ['Ordner of ringband', 'container', 'Hoort niet bij papier. Het papier erin wel.', 'ordners ringbanden multomap map klapper'],
  ['Pen of stift', 'container', 'Hoort bij het restafval.', 'pennen stiften viltstift balpen markeerstift potlood potloden'],
  ['Cd, dvd of videoband', 'container', 'Hoort niet bij plastic.', 'cd\'s cds dvd\'s dvds cassette cassettebandje vhs diskette lp cd’s dvd’s'],
  ['Pasje', 'container', 'Knip een bankpas eerst door.', 'pas pasjes bankpas bankpasje creditcard klantenkaart cadeaukaart'],
  ['Kwast of verfroller', 'container', 'Laat de verf drogen. Spoel hem niet uit onder de kraan.', 'kwasten verfkwast verfrollers roller verfbakje penseel gedroogde verf'],
  ['Kitkoker of lijm', 'container', 'Hoort niet bij plastic.', 'kitkokers kit kitspuit kittube siliconenkit lijmtube lijmen'],
  ['Schuurspons', 'container', 'Hoort bij het restafval.', 'schuursponsjes spons sponsje sponzen'],
  ['Koekenpan', 'container', 'Hoort niet bij plastic en blik. Nog goed? Breng hem naar de kringloopwinkel.', 'koekenpannen pan pannen kookpan koekepan tefal'],
  ['Tuinslang of touw', 'container', 'Hoort niet bij plastic.', 'tuinslangen slang touwen touwtje koord'],

  // Kleding en grote spullen
  ['Kleding en schoenen', 'textiel', 'Doe ze schoon en droog in een dichte zak in de textielbak. Kapot mag ook. Nog goed? Kringloopwinkel.', 'kleren kleding textiel shirt broek jas jassen trui sok sokken schoen sneakers textielbak'],
  ['Handdoek, laken of gordijn', 'textiel', 'Mag schoon en droog in de textielbak, ook als het versleten is.', 'handdoeken lakens gordijnen theedoek theedoeken dekbedovertrek washandje beddengoed textiel'],
  ['Vieze of natte kleding', 'container', 'Vies of nat textiel hoort niet in de textielbak.', 'vieze kleren natte kleren textiel schimmel verfkleding poetsdoek poetslap'],
  ['Tas of riem', 'textiel', 'Mag schoon en droog in de textielbak.', 'tassen rugzak rugtas handtas schooltas riemen textiel'],
  ['Speelgoed van plastic', 'milieustraat', 'Hoort niet bij plastic verpakkingen. Nog goed? Kringloopwinkel. Kapot? Milieustraat.', 'speelgoed speelgoet lego auto pop zwembadje opblaasbaar'],
  ['Tuinstoel of ander hard plastic', 'milieustraat', 'Hoort niet bij plastic verpakkingen. Breng het naar de milieustraat.', 'tuinstoelen snijplank emmer wasmand krat plastic stoel hardplastic'],
  ['Meubels', 'milieustraat', 'Breng ze naar de milieustraat of maak een afspraak voor grofvuil. Nog goed? Kringloopwinkel.', 'meubel bank bankstel stoel stoelen tafel kast kasten bed grofvuil grof vuil grof afval'],
  ['Matras', 'milieustraat', 'Breng hem droog naar de milieustraat of maak een afspraak voor grofvuil.', 'matrassen matrasje matrace grofvuil grof vuil bed'],
  ['Vloerbedekking', 'milieustraat', 'Hoort niet in de textielbak. Breng het naar de milieustraat.', 'tapijt tapijten kleed vloerkleed mat karpet grofvuil'],
  ['Puin of stenen', 'milieustraat', 'Breng het naar de milieustraat.', 'steen baksteen bakstenen tegel tegels beton zand grind bouwafval'],
  ['Hout', 'milieustraat', 'Grote stukken en behandeld hout breng je naar de milieustraat. Klein los hout kan bij het restafval.', 'planken plank houten balk schutting pallet geimpregneerd'],
  ['Frituurvet', 'milieustraat', 'Breng het naar een inleverpunt voor vet of de milieustraat. Het mag niet bij het gft.', 'frituurolie frituur olie olijfolie zonnebloemolie bakolie vet frituurpan frietvet']
];
// Alles wat niet in een gewone bak hoort: [korte uitleg, tekst op de knop, soort in PBPlekken].
globalThis.AFVALDOEL = {
  statiegeld: ['Statiegeld terug', 'Zoek statiegeldpunt', 'statiegeld'],
  batterij: ['Batterijbak', 'Zoek inleverpunt', 'batterij'],
  textiel: ['Textielbak', 'Zoek textielbak', 'textiel'],
  milieustraat: ['Milieustraat', 'Zoek milieustraat', 'milieustraat'],
  winkel: ['Winkel of milieustraat', 'Zoek milieustraat', 'milieustraat'],
  apotheek: ['Apotheek'],
  gft: ['Gft-bak thuis'],
  verkoper: ['Terug naar de verkoper'],
  bel: ['Bel eerst je gemeente']
};
globalThis.AFVALVAAK = ['Blikje', 'Plastic flesje', 'Batterij', 'Pizzadoos', 'Koffiebeker', 'Glazen pot', 'Drinkpak', 'Kleding en schoenen', 'Vape', 'Telefoon of klein apparaat'];

// Zoeken: het beste antwoord bovenaan. Kleine woorden tellen niet mee en een typfout mag.
globalThis.AFVALZOEK = (() => {
  const SKIP = /^(de|het|een|van|met|in|lege?|oude?|kapotte?|gebruikte?|the|an?|of|empty|old|broken|used)$/, bekend = new Map();
  const woorden = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’]/g, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  function kaart(a) {   // de woorden van elk ding een keer uitrekenen; de Engelse woorden komen er soms later bij
    let k = bekend.get(a); if (k?.bron === a[3]) return k;
    k = { bron: a[3], naam: woorden(a[0]), meer: woorden(a[3]), doel: woorden(AFVALDOEL[a[1]]?.[0] || globalThis.PB?.TYPES[a[1]]?.name || '') }; bekend.set(a, k); return k;
  }
  function punten(k, w) {   // laag is goed, null is niet gevonden
    if (k.naam[0] === w) return 0; if (k.naam[0].startsWith(w)) return .5;
    if (k.naam.includes(w) || k.meer.includes(w)) return .8; if (k.naam.some(x => x.startsWith(w))) return 1; if (k.meer.some(x => x.startsWith(w))) return 2;
    if (k.doel.some(x => x.startsWith(w))) return 4;
    return w.length > 2 && [...k.naam, ...k.meer].some(x => x.includes(w)) ? 3 : null;
  }
  // Hoeveel letters schelen twee woorden? Omgedraaide letters tellen als een fout.
  function scheelt(a, b) {
    const r = [[...Array(b.length + 1).keys()]];
    for (let i = 1; i <= a.length; i++) { r[i] = [i]; for (let j = 1; j <= b.length; j++) { r[i][j] = Math.min(r[i - 1][j] + 1, r[i][j - 1] + 1, r[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) r[i][j] = Math.min(r[i][j], r[i - 2][j - 2] + 1); } }
    return r[a.length][b.length];
  }
  const fout = (k, w) => { const mag = w.length > 7 ? 2 : 1; if (w.length < 4) return null; const n = Math.min(...[...k.naam, ...k.meer].map(x => Math.abs(x.length - w.length) > mag ? 9 : scheelt(x, w))); return n <= mag ? n : null; };
  const rij = (q, meet, alles) => AFVAL.map(a => { const k = kaart(a), p = q.map(w => meet(k, w)), raak = p.filter(x => x != null); return { a, mis: q.length - raak.length, som: raak.reduce((x, y) => x + y, 0) }; })
    .filter(x => alles ? !x.mis : x.mis < q.length).sort((x, y) => x.mis - y.mis || x.som - y.som).map(x => x.a);
  return tekst => {
    const alle = woorden(tekst), kort = alle.filter(w => !SKIP.test(w)), q = kort.length ? kort : alle; if (!q.length) return [];
    for (const [meet, alles] of [[punten, true], [punten, false], [fout, false]]) { const l = rij(q, meet, alles); if (l.length) return l; }
    return [];
  };
})();
