/**
 * Words and sentences for what world 2 teaches in Czech: capital letters, nouns, verbs and sentences.
 * `build-post.mjs` turns them into content/post-words.json, and `check.py` looks up every form in a dictionary.
 *
 * Brackets hold what is asked for: a first letter (`[P]raha`), a word (`k [lesu]`), or a comma that is needed (`[,]`)
 * or not (`[]`). What stands behind the line is the answer.
 */

// ---------------------------------------------------------------------------------------------
// Capital letters
// ---------------------------------------------------------------------------------------------

/**
 * Words that are asked alone, by tier and by what they are. Whatever other letter is put into the gap, the answer stays the
 * same: "_rno" could be Brno or zrno, so Brno is asked only in sentences.
 */
export const NAMES = {
  1: {
    person: 'Tomáš Jakub Klára Lucie Tereza Barbora Gabriela Anežka Kristýna Ondřej Martin Štěpán David Josef Adam Dominik Richard Alžběta Karolína Markéta Matylda Dorotka Kryštof Zdeněk Vladimír Agáta Bohouš',
    animal: 'Žeryk Baryk',
    town: 'Olomouc Liberec Jihlava Opava Kolín Znojmo Třebíč Beroun Litomyšl Kroměříž',
    plain: 'maminka tatínek babička bratr kamarád učitel soused lékař dopis známka obálka adresa pohled telegram razítko autobus tramvaj letadlo batoh sešit polštář snídaně zmrzlina princezna vodník pohádka vnučka tetička',
  },
  2: {
    river: 'Vltava Odra Sázava Berounka Dunaj Lužnice',
    hills: 'Krkonoše Šumava Jeseníky',
    land: 'Slovensko Polsko Rakousko Německo Francie Itálie Anglie Japonsko Norsko Švédsko Skotsko Turecko Mexiko Morava Slezsko',
    part: 'Evropa Afrika Austrálie Asie',
    town: 'Londýn Paříž Vídeň Varšava Moskva',
    common: 'náměstí vodopád nížina pobřeží jeskyně přehrada letiště nábřeží sídliště přístav stát nádraží vesnička stezka zátoka ostrůvek pahorek vrchol ledovec oceán světadíl pastvina tržiště rozcestí',
  },
  3: {
    owner: 'Karlův Petrův Tomášův Jakubův Davidův Martinův Adamův Lukášův Klářin Anežčin Markétin',
    people: 'Pražan Brňan Moravan Evropan Francouz Slovenka Němka Italka Japonec Afričan Rakušan Američan',
    feast: 'Vánoce',
    kin: 'babiččin tatínkův bratrův sestřin maminčin strýcův kamarádův',
    adj: 'pražský brněnský plzeňský moravský slovenský německý evropský japonský africký švédský čínský vánoční',
    day: 'pondělí neděle',
    month: 'prosinec květen říjen srpen červenec',
    speech: 'polština italština',
  },
};

/** Two gaps in one sentence, never at its beginning, and what the two words are. */
export const PAIRS = {
  1: `
    Naše [k]očka se jmenuje [M]icka. | plain animal
    Můj [b]ratr se jmenuje [O]ndřej. | plain person
    Náš [p]es slyší na jméno [Ž]eryk. | plain animal
    V neděli přijede [s]trýc z [L]iberce. | plain town
    Moje [k]amarádka [L]ucie umí bruslit. | plain person
    Dnes jede [v]lak jen do [P]lzně. | plain town
    Balík nese [l]istonoška do [T]řebíče. | plain town
    Na známce je [z]ámek z [K]roměříže. | plain town
    Vlak z [B]rna veze plno [d]opisů. | town plain
    Moje sestra [K]lára sbírá [z]námky. | person plain
    Kráva [S]tračena chodí na [l]ouku. | animal plain
    Pan [R]ůžička pěstuje jen [r]ůže. | person plain
    Paní [K]ovářová má doma [k]anárka. | person plain
    Kocour [P]epík honí [m]yš. | animal plain
    Jezevčík [B]uřt běhá po [n]ádraží. | animal plain
    Strýc [M]artin opravuje [k]ola. | person plain
    Teta [J]ana bydlí v [O]stravě. | person town
    Dopis je pro pana [N]ováka z [O]lomouce. | person town
    Do [Z]nojma jede vlak, do [K]olína autobus. | town town
    Kapitán [K]aňka píše babičce [E]cho. | name animal
    Sova [H]ůkalka poslala pohled z [P]aříže. | animal town
    Dědeček [J]osef jezdí na ryby s [T]omášem. | person person
    Z [P]rahy do [B]rna vede dálnice. | town town
    Na návštěvu přijdou [E]va a [F]ilip. | person person
    Ke mlýnu běží [k]ůň a za ním [o]vce. | plain plain
    Nad lesem letí [č]áp a nad ním [b]alon. | plain plain
    V košíku spí [k]otě a vedle [š]těně. | plain plain
    Na poště pracuje [j]ezevec a [s]ojka. | plain plain
    V naší zahradě bydlí dvě [m]yšky a starý [j]ežek. | plain plain
    Za řekou stojí [m]lýn a u něj [v]rba. | plain plain
    Na stole leží [t]užka a [s]ešit. | plain plain
    U kamen sedí [b]abička a čte [n]oviny. | plain plain`,
  2: `
    Balík míří na adresu [D]louhá [u]lice 12. | street common
    Na obálce je napsáno: [Z]ahradní [u]lice 7. | street common
    Pekárna má adresu [Š]kolní [u]lice 3. | street common
    Hodiny na [K]arlově [n]áměstí jdou pozdě. | square common
    Kašna stojí na [M]asarykově [n]áměstí. | square common
    V [K]rušných [h]orách už leží sníh. | hills common
    V [O]rlických [h]orách fouká vítr. | hills common
    Nejvyšší vrchol Beskyd je [L]ysá [h]ora. | hills common
    Po [M]áchově [j]ezeře plují loďky. | water common
    Bulharsko leží u [Č]erného [m]oře. | water common
    Racek letí nad [B]altským [m]ořem. | water common
    Náš stát se jmenuje [Č]eská [r]epublika. | land common
    Kominice čistí komín v [u]lici [P]olní. | common street
    Sejdeme se na [n]áměstí [M]íru. | common square
    Trhy jsou na [n]áměstí [S]vobody. | common square
    Praha leží na [ř]ece [V]ltavě. | common river
    Vydra loví v [ř]ece [S]ázavě. | common river
    Do [m]oře teče i řeka [L]abe. | common river
    Čáp letí přes [h]ory až do [A]friky. | common part
    Na známce je [h]ora [Ř]íp. | common hills
    Vlak přejel [h]ranice a je v [P]olsku. | common land
    Vlak jede do [K]arlových [V]arů. | words words
    Teta poslala pohled z [M]ladé [B]oleslavi. | words words
    Strýc pracuje v [H]radci [K]rálové. | words words
    Výlet končí v [Č]eských [B]udějovicích. | words words
    Ježíškova pošta je ve městě [B]oží [D]ar. | words words
    Babička žije v [K]utné [H]oře. | words words
    Dopis letěl z [A]ustrálie až do [E]vropy. | part part
    Nejvyšší hora [K]rkonoš je [S]něžka. | hills hills
    Za naším [m]ěstem teče malá [ř]eka. | common common
    Naše [u]lice je opravdu [d]louhá. | common adj
    Na kraji [l]esa je malé [j]ezero. | common common
    Z [k]opce vidíme celé [ú]dolí. | common common
    Přes [h]ranice jede rychlý [v]lak. | common plain
    Na [č]erném kameni sedí [r]acek. | adj plain
    Kolem [n]áměstí vede nová [s]ilnice. | common common`,
  3: `
    Stojíme na [K]arlově [m]ostě a krmíme labutě. | bridge common
    V [P]raze jsme jedli [p]ražskou šunku. | town adj
    Náš soused je [P]ražan a má rád [p]ražské tramvaje. | people adj
    Kamarád je [S]lovák a mluví [s]lovensky. | people speech
    Na [V]ánoce zdobíme [v]ánoční stromeček. | feast adj
    Na [V]elikonoce malujeme [v]elikonoční vajíčka. | feast adj
    Na [Š]tědrý [d]en hrají v rádiu koledy. | feast common
    Děti napsaly [J]ežíškovi dlouhý [d]opis. | name plain
    Tohle je [T]omášův kufr a [t]atínkův batoh. | owner kin
    Půjč si [K]lářinu tužku a [b]ratrův sešit. | owner kin
    Lovec [P]ytlík nese ořechy v [p]ytlíku. | person thing
    Poštmistr [R]azítko otiskl na obálku modré [r]azítko. | animal thing
    Kapitán [K]aňka udělal na papír [k]aňku. | name thing
    Bobr [H]ráz staví na potoce [h]ráz. | animal thing
    Šnek [E]xpres jede na výlet [e]xpresem. | animal thing
    Město [P]ísek má u řeky jemný [p]ísek. | town thing
    Cesta na [M]ěsíc trvala tři dny, ne celý [m]ěsíc. | space time
    Na [b]rněnském nádraží čeká [H]onza. | adj person
    O [v]ánočních prázdninách přijede [J]akub. | adj person
    V [p]rosinci chodí po domech [M]ikuláš. | month name
    V [p]ondělí jedeme do [P]rahy. | day town
    V [k]větnu pojedeme na [M]oravu. | month land
    Na skříni leží [b]abiččin šátek a [A]nežčin klobouk. | kin owner
    Vezmi si [d]ědečkův kompas a [P]etrovu mapu. | kin owner
    K večeři byl [b]uřt a snědl ho pes [B]uřt. | thing animal
    Na letní [t]ábor jedeme do [T]ábora. | thing town
    Přes řeku vede [m]ost a za ním leží město [M]ost. | thing town
    Jablko padá na [z]em, protože ho přitahuje planeta [Z]emě. | ground space
    Za [m]ěsíc oslavíme [V]elikonoce. | time feast
    Třetí planeta od [S]lunce je [Z]emě. | space space
    Raketa letěla ze [Z]emě na [M]ěsíc. | space space
    Můj děda je [M]oravan a babička [S]lovenka. | people people
    Na výlet jeli [B]rňan a dvě [P]ražanky. | people people
    Na louce stojí [P]etrův stan a vedle něj [J]anin. | owner owner
    Závod vyhrál [Č]ech a druhá byla [N]ěmka. | people people
    Rádi jíme [č]eské buchty a [s]lovenské halušky. | adj adj
    Angličan mluví [a]nglicky a Čech [č]esky. | speech speech
    Ve škole se učíme [č]eštinu a [a]ngličtinu. | speech speech
    Krtek hrabe v [z]emi skoro celý [m]ěsíc. | ground time
    Po [l]ednu přichází [ú]nor. | month month
    Na stole je [m]aminčin čaj a [t]atínkovy noviny. | kin kin
    Autobus jezdí v [s]obotu i v [n]eděli. | day day`,
};

/** Other words for the gap that no child would think of, looked at by hand. */
export const RARE_NAMES = 'žihlava earlův jarlův setrův pražan vánoce Dražský';

// ---------------------------------------------------------------------------------------------
// Nouns
// ---------------------------------------------------------------------------------------------

/** Nouns by their gender: also those whose ending misleads. */
export const GENDERS = {
  m: 'den strýc hrdina předseda kolega táta děda kůň nůž hřeben komín klobouk kohout telefon ocas žebřík zvonek sníh kámen talíř pátek prst drak hrnek soudce zajíc oheň',
  f: 'noc myš kost píseň tramvaj postel řeč krev loď síť růže židle zeď radost sůl čepice obálka cesta zima mrkev bota broskev skříň lampa odvaha slepice nit',
  n: 'štěně hříbě tele jehně ptáče děvče zvíře srdce slunce vejce pole nebe náměstí nádraží razítko údolí jaro léto světlo křídlo kolo jablko dítě sluníčko nářadí ohniště',
};

/** One of each gender, from the same place. */
export const TRIOS = `
  kohout slepice kuřátko
  kůň kobyla hříbě
  býk kráva tele
  pes fena štěně
  kocour kočka koťátko
  beran ovce jehně
  kačer kachna káčátko
  otec matka dítě
  strýc teta děvče
  hrdina pohádka zvíře
  hrnek lžíce máslo
  mráz zima jaro
  soudce růže srdce
  oheň lampa světlo
`;

/**
 * Forms of nouns from the 1st to the 7th case, singular and plural. Then: who or what one asks, and "se" or "ke" where the noun
 * wants the longer preposition.
 */
export const FORMS = `
  bobr ma | bobr bobra bobrovi bobra bobře bobrovi bobrem | bobři bobrů bobrům bobry bobři bobrech bobry | kdo
  ježek ma | ježek ježka ježkovi ježka ježku ježkovi ježkem | ježci ježků ježkům ježky ježci ježcích ježky | kdo
  kocour ma | kocour kocoura kocourovi kocoura kocoure kocourovi kocourem | kocouři kocourů kocourům kocoury kocouři kocourech kocoury | kdo ke
  pes ma | pes psa psovi psa pse psovi psem | psi psů psům psy psi psech psy | kdo se ke
  soused ma | soused souseda sousedovi souseda sousede sousedovi sousedem | sousedé sousedů sousedům sousedy sousedé sousedech sousedy | kdo se
  čáp ma | čáp čápa čápovi čápa čápe čápovi čápem | čápi čápů čápům čápy čápi čápech čápy | kdo
  dopis mi | dopis dopisu dopisu dopis dopise dopise dopisem | dopisy dopisů dopisům dopisy dopisy dopisech dopisy | co
  balík mi | balík balíku balíku balík balíku balíku balíkem | balíky balíků balíkům balíky balíky balících balíky | co
  vlak mi | vlak vlaku vlaku vlak vlaku vlaku vlakem | vlaky vlaků vlakům vlaky vlaky vlacích vlaky | co
  strom mi | strom stromu stromu strom strome stromu stromem | stromy stromů stromům stromy stromy stromech stromy | co se ke
  les mi | les lesa lesu les lese lese lesem | lesy lesů lesům lesy lesy lesích lesy | co
  most mi | most mostu mostu most moste mostě mostem | mosty mostů mostům mosty mosty mostech mosty | co
  veverka f | veverka veverky veverce veverku veverko veverce veverkou | veverky veverek veverkám veverky veverky veverkách veverkami | kdo
  sova f | sova sovy sově sovu sovo sově sovou | sovy sov sovám sovy sovy sovách sovami | kdo se
  sojka f | sojka sojky sojce sojku sojko sojce sojkou | sojky sojek sojkám sojky sojky sojkách sojkami | kdo se
  vydra f | vydra vydry vydře vydru vydro vydře vydrou | vydry vyder vydrám vydry vydry vydrách vydrami | kdo
  pošta f | pošta pošty poště poštu pošto poště poštou | pošty pošt poštám pošty pošty poštách poštami | co
  známka f | známka známky známce známku známko známce známkou | známky známek známkám známky známky známkách známkami | co se ke
  ulice f | ulice ulice ulici ulici ulice ulici ulicí | ulice ulic ulicím ulice ulice ulicích ulicemi | co
  věž f | věž věže věži věž věži věži věží | věže věží věžím věže věže věžích věžemi | co
  okno n | okno okna oknu okno okno okně oknem | okna oken oknům okna okna oknech okny | co
  město n | město města městu město město městě městem | města měst městům města města městech městy | co
  pero n | pero pera peru pero pero peru perem | pera per perům pera pera perech pery | co
  kuře n | kuře kuřete kuřeti kuře kuře kuřeti kuřetem | kuřata kuřat kuřatům kuřata kuřata kuřatech kuřaty | kdo ke
  kotě n | kotě kotěte kotěti kotě kotě kotěti kotětem | koťata koťat koťatům koťata koťata koťatech koťaty | kdo ke
  moře n | moře moře moři moře moře moři mořem | moře moří mořím moře moře mořích moři | co
`;

/** Cases in which some of these forms are right as well: "v lesu" beside "v lese", and "bobře" can be a very young beaver. */
export const ALSO = {
  1: 'bobře vydře',
  2: 'pes ulicí',
  3: 'ježku kuře kotě moře',
  4: 'bobře vydře',
  5: 'vydře',
  6: 'ježku dopisu lesu mostu oknu městu kuře kotě moře',
};

/** One marked noun in each sentence: its case, number (j, m), gender (m, f, n), and who or what one asks. */
export const NOUNS_IN_SENTENCES = `
  Z větve na větev skáče [kuna]. | 1 j f kdo
  Do okna ťuká [déšť]. | 1 j m co
  Na střeše hnízdí [holubi]. | 1 m m kdo
  V hnízdě pípají [mláďata]. | 1 m n kdo
  Ke schránce vede úzká [pěšina]. | 1 j f co
  U studny stojí [vědro]. | 1 j n co
  Nad loukou létají [včely]. | 1 m f kdo
  Poštmistr pije čaj bez [medu]. | 2 j m co
  Kolem [rybníka] rostou vrby. | 2 j m co
  Dopis spadl vedle [schránky]. | 2 j f co
  Ježek vylezl z [listí]. | 2 j n co
  Seno dáme do [krabice]. | 2 j f co
  Vlak vyjel z [tunelu]. | 2 j m co
  Bez [křídel] pták neletí. | 2 m n co
  Od [kamarádů] přišel pohled. | 2 m m kdo
  Myška utekla do [díry]. | 2 j f co
  Listonoška nese dopis [zajícovi]. | 3 j m kdo
  Bernardýn pomohl [lyžařům]. | 3 m m kdo
  Cesta vede k [jezeru]. | 3 j n co
  Píšu dopis [babičce]. | 3 j f kdo
  Poštmistr vrátil známky [myškám]. | 3 m f kdo
  Proti [větru] se letí špatně. | 3 j m co
  Dáme seno [kravám]. | 3 m f kdo
  Květinářka přivoněla k [růži]. | 3 j f co
  Poštmistr hledá svou [lupu]. | 4 j f co
  Rybář chytil [rybu]. | 4 j f kdo
  Přes [řeku] vede lávka. | 4 j f co
  Pekařka peče [rohlíky]. | 4 m m co
  Myšky čtou [pohádky]. | 4 m f co
  Listonoška skočila na [větev]. | 4 j f co
  Kapelník hledá [orchestr]. | 4 j m co
  Sněhulák se bojí o [nos]. | 4 j m co
  Děti mávají na [letadlo]. | 4 j n co
  Čáp staví [hnízdo]. | 4 j n co
  [Babičko], máš tu dopis! | 5 j f kdo
  Dobrý den, pane [doktore]! | 5 j m kdo
  Ahoj, [kamaráde], jaká je voda? | 5 j m kdo
  Milá [teto], píšu ti z hor. | 5 j f kdo
  Vstávej, [medvěde]! | 5 j m kdo
  Poslyš, [strýčku], kdo to zvoní? | 5 j m kdo
  Děkuji, [myšky]! | 5 m f kdo
  Balík leží na [stole]. | 6 j m co
  Rak žije v [potoce]. | 6 j m co
  Rosnička mluví o [počasí]. | 6 j n co
  Na [střechách] leží sníh. | 6 m f co
  Po [obědě] pojedeme domů. | 6 j m co
  Sýkora sedí na [větvi]. | 6 j f co
  Dopisy byly v [krabicích]. | 6 m f co
  V [hnízdech] spí ptáčata. | 6 m n co
  Čteme si o [tygrech]. | 6 m m kdo
  Dopis přišel spolu s [dárkem]. | 7 j m co
  Nad [údolím] letí balon. | 7 j n co
  Listonoška běží s [taškou]. | 7 j f co
  Před [obchodem] stojí fronta. | 7 j m co
  Mezi [keři] visí síť. | 7 m m co
  Obr jí polévku [lopatou]. | 7 j f co
  Děda krmí ovce [senem]. | 7 j n co
  Pod [botami] křupe sníh. | 7 m f co
  Kotě si hraje s [klubkem]. | 7 j n co
`;

// ---------------------------------------------------------------------------------------------
// Verbs
// ---------------------------------------------------------------------------------------------

/** The same thing in the past, now, and later. */
export const TIMES = `
  letěl letí poletí
  běžel běží poběží
  jel jede pojede
  šel jde půjde
  nesl nese ponese
  vezl veze poveze
  rostl roste poroste
  psal píše napíše
  četl čte přečte
  kreslil kreslí nakreslí
  volal volá zavolá
  zpíval zpívá zazpívá
  vařil vaří uvaří
  pekl peče upeče
  čekal čeká počká
  lepil lepí nalepí
  balil balí zabalí
  otvíral otvírá otevře
  posílal posílá pošle
  svítil svítí rozsvítí
  houkal houká zahouká
  klepal klepe zaklepe
  mával mává zamává
  počítal počítá spočítá
`;

/** From "já" to "oni". */
export const PERSONS = `
  nést | nesu neseš nese neseme nesete nesou
  vézt | vezu vezeš veze vezeme vezete vezou
  jít | jdu jdeš jde jdeme jdete jdou
  jet | jedu jedeš jede jedeme jedete jedou
  číst | čtu čteš čte čteme čtete čtou
  psát | píšu píšeš píše píšeme píšete píšou
  volat | volám voláš volá voláme voláte volají
  čekat | čekám čekáš čeká čekáme čekáte čekají
  hledat | hledám hledáš hledá hledáme hledáte hledají
  zpívat | zpívám zpíváš zpívá zpíváme zpíváte zpívají
  létat | létám létáš létá létáme létáte létají
  chytat | chytám chytáš chytá chytáme chytáte chytají
  plavat | plavu plaveš plave plaveme plavete plavou
  skákat | skáču skáčeš skáče skáčeme skáčete skáčou
  lézt | lezu lezeš leze lezeme lezete lezou
  sbírat | sbírám sbíráš sbírá sbíráme sbíráte sbírají
  posílat | posílám posíláš posílá posíláme posíláte posílají
  letět | letím letíš letí letíme letíte letí
  běžet | běžím běžíš běží běžíme běžíte běží
  kreslit | kreslím kreslíš kreslí kreslíme kreslíte kreslí
  mluvit | mluvím mluvíš mluví mluvíme mluvíte mluví
  vidět | vidím vidíš vidí vidíme vidíte vidí
`;

/** One marked verb in each sentence and its tense. */
export const TENSES = `
  Vítr [odnesl] všechny dopisy. | past
  V noci hustě [pršelo]. | past
  Vlak [přijel] po půlnoci. | past
  Bobr [postavil] novou hráz. | past
  Babička [upekla] koláč. | past
  Kocour celý den [spal]. | past
  V lese [rostly] houby. | past
  Kuna [zmizela] ve tmě. | past
  Zvonek [zazvonil] dvakrát. | past
  Myšky celou noc [tančily]. | past
  Rybník v noci [zamrzl]. | past
  Děti [našly] ztracený klobouk. | past
  Na stole [leží] pohled. | now
  Veverka [louská] oříšek. | now
  Z komína [stoupá] kouř. | now
  Poštmistr [třídí] známky. | now
  Kapela [hraje] na náměstí. | now
  Sněhulák pomalu [taje]. | now
  Venku [sněží]. | now
  Hvězdář [pozoruje] oblohu. | now
  Potok [šumí] pod ledem. | now
  Jezevec [chrápe] v křesle. | now
  Na okně [kvetou] fialky. | now
  Pes [štěká] na sněhuláka. | now
  Zítra [přijede] strýc. | later
  Čáp [přiletí] až na jaře. | later
  Večer [zavoláme] dědovi. | later
  Za chvíli [začne] koncert. | later
  Zítra [napeču] perníčky. | later
  Na jaře [rozkvetou] sněženky. | later
  Příští týden [napadne] sníh. | later
  Brzy ti [pošlu] fotku. | later
  Svišť [vyleze] z nory až v dubnu. | later
  Až zítra [otevřou] poštu. | later
  Večer [bude] mlha. | later
  V sobotu [pojedeme] do hor. | later
`;

/**
 * Person, number (j, m) and tense of a marked verb, or `inf` for the infinitive. It may have two words. There is no
 * "psal jsi": it would tell the child whether she is a girl or a boy.
 */
export const VERBS_IN_SENTENCES = `
  Včera [jsem psal] dopis dědovi. | 1 j past
  [Našla jsem] klíč pod květináčem. | 1 j past
  Ráno [jsme nosili] balíky. | 1 m past
  S bratrem [jsme hledali] lupu. | 1 m past
  [Viděli jste] tu polární záři? | 2 m past
  Kde [jste byli] celé dopoledne? | 2 m past
  Sojka [varovala] celý les. | 3 j past
  Ve stodole [chrupal] kůň. | 3 j past
  Bobři [opravili] hráz. | 3 m past
  Koledníci [stáli] u vrat. | 3 m past
  [Posílám] ti pohled od moře. | 1 j now
  Už [slyším] kroky na schodech. | 1 j now
  Kam [utíkáš], zajíci? | 2 j now
  [Držíš] to vzhůru nohama. | 2 j now
  Proč [nosíš] v létě čepici? | 2 j now
  Poštmistr [hledá] brýle. | 3 j now
  Pod sněhem [spí] svišť. | 3 j now
  [Čekáme] na první sníh. | 1 m now
  S vydrou často [bruslíme]. | 1 m now
  [Bydlíte] v tomhle dubu? | 2 m now
  Proč tak [spěcháte]? | 2 m now
  Kapky [bubnují] do okna. | 3 m now
  Myšky [nacvičují] divadlo. | 3 m now
  Zítra [budu balit] dárky. | 1 j later
  Večer ti [přečtu] pohádku. | 1 j later
  Zítra mi [ukážeš] své známky. | 2 j later
  Brzy [uvidíš] moře. | 2 j later
  Odpoledne [budeš stavět] iglú. | 2 j later
  Kapela [bude cvičit] až večer. | 3 j later
  Lanovka [vyjede] za hodinu. | 3 j later
  V neděli [budeme sáňkovat]. | 1 m later
  Nočním vlakem [dojedeme] až k moři. | 1 m later
  Kdy [budete zdobit] stromeček? | 2 m later
  V sobotu [přijdete] na oslavu. | 2 m later
  Děti [budou zpívat] koledy. | 3 m later
  Zajíci [přiběhnou] jako první. | 3 m later
  Poletuška umí [plachtit] vzduchem. | inf
  Musíme [doručit] všechny dopisy. | inf
  Bobr chce [opravit] hráz. | inf
  Smím [otevřít] ten balík? | inf
  Ježek nechce [vstávat]. | inf
  Už je čas [jít] domů. | inf
  Zkus [napsat] adresu čitelně. | inf
  Pomoz mi [sbalit] kufr. | inf
`;

/** For swarms: short verbs of two words. */
export const TWO_WORDS = {
  past: 'psal jsem, četl jsem, jela jsem, šla jsem, nesl jsem, hrál jsem, spal jsem, vezl jsem, jeli jsme, šli jste, byli jste',
  later: 'budu psát, budu číst, budu nést, budu péct, bude lézt, bude růst, budu spát, budou jet, budeš jet, bude hrát, budu jíst',
};
/** For swarms: infinitives, and other words that only end like them. */
export const INFINITIVES = 'nést vézt číst psát letět běžet kreslit volat zpívat plavat péct lézt jíst mýt vařit lepit hledat čekat skákat vrátit najít pomáhat';
export const LIKE_INFINITIVES = 'radost bolest kabát salát robot pohyb pomoc list koncert odpověď';

// ---------------------------------------------------------------------------------------------
// Sentences
// ---------------------------------------------------------------------------------------------

/** By what the speaker wants. Nothing that could be meant in two ways, such as "Můžeš mi podat sůl?". At most 40 characters. */
export const KINDS = {
  tell: `
    Dopis leží pod dubem.
    Vlak má zpoždění.
    Sojka dnes nekřičí.
    V horách napadl sníh.
    Poštmistr sbírá známky.
    Ten balík váží dvě kila.
    Na střeše hnízdí čáp.
    Zítra bude pršet.
    Kočka spí na kamnech.
    Pošta otvírá v osm hodin.
    Nikdo nebyl doma.
    Šnek cestuje pomalu.
    Dnes nepřišel žádný dopis.
    Pod sněhem spí ježek.
    Na náměstí hraje kapela.
    Vydra má mokrý kožich.`,
  ask: `
    Kdo čeká na dopis?
    Máš dost známek?
    Kam letí ta sojka?
    Prší ještě?
    Kolik váží ten balík?
    Kde bydlí pan Výr?
    Přijede vlak včas?
    Proč je na dveřích zámek?
    Čí je tahle taška?
    Umí šnek plavat?
    Jak dlouho spí svišť?
    Kdy napadne sníh?
    Není ti zima?
    Komu patří ten klobouk?
    Jaké známky sbíráš?
    Dostala myška dopis?`,
  order: `
    Zavři okno.
    Podej mi tu lupu.
    Nalep na dopis známku.
    Počkej na mě!
    Nechoď na tenký led!
    Napiš babičce.
    Pojďme domů!
    Nekřič na celý les!
    Přines mi ten balík.
    Buďte potichu!
    Drž se pevně větve!
    Neotvírej cizí dopisy.
    Vezmi si teplou šálu.
    Zazvoň dvakrát.
    Pospěšte si!
    Napište adresu čitelně.`,
  wish: `
    Kéž už napadne sníh!
    Ať se ti cesta vydaří!
    Kéž by přišel dopis!
    Ať se brzy uzdravíš!
    Kéž by bylo zítra hezky!
    Ať máš krásné narozeniny!
    Kéž by vlak přijel včas!
    Ať se vám koláč povede!
    Kéž bych uměla létat!
    Kéž by už bylo jaro!
    Ať vám nový domek dlouho slouží!
    Kéž se babička brzy ozve!
    Ať nám zima rychle uteče!
    Kéž bych měl křídla!
    Ať se ti u nás líbí!
    Kéž by ten déšť přestal!`,
};

/** Verbs that say what somebody does are marked: there are as many clauses as marks. */
export const CLAUSES = `
  Sojka a veverka [sedí] na větvi.
  Poletuška [umí] dobře plachtit.
  Zítra [budeme zdobit] stromeček.
  Na stole [leží] dopis, balík a pohled.
  Bobr [chce] opravit starou hráz.
  Ráno [bylo] ticho a tma.
  Listonoška [musí] doručit všechny dopisy.
  Pod starým dubem v lese [bydlí] jezevec.
  Na trhu [prodávají] mrkev i jablka.
  Kuna, sova a netopýr [loví] v noci.
  Poštmistr [pije] čaj bez mléka i bez cukru.
  Vlak z Brna [bude mít] zpoždění.
  V noci [začalo] hustě sněžit.
  Kde [visí] ten velký žlutý deštník?
  Venku [prší] a vítr [fouká].
  Sojka [křičí], protože [vidí] lovce.
  Když [napadne] sníh, [postavíme] iglú.
  [Vím], že [přijde] dopis.
  Slunce [svítí], ale [mrzne].
  Vlak [stojí], protože [napadl] sníh.
  Sova [spí] a myšky [tančí].
  [Počkej] tady, [přinesu] ti šálu.
  Zima [skončila] a svišť se [probudil].
  [Nevím], kdo [poslal] ten balík.
  Až se [setmí], [vyletí] sova.
  Děda [čte] noviny a babička [plete].
  Dopis, který [přišel], [je] celý mokrý.
  Pekařka [zpívá], když [peče] rohlíky.
  Venku [sněží], vlak [stojí] a my [čekáme].
  [Vím], že vlak [stojí], protože [napadl] sníh.
  Když [prší], [sedím] doma a bratr [čte].
  Sojka [křičí], kuna [utíká] a les [ztichl].
  Pes [štěká], kočka [prská] a myš se [směje].
  Zvonek [zazvonil], pes [zaštěkal] a dveře se [otevřely].
  Děda [vaří] čaj, myšky [zpívají] a venku [padá] sníh.
  Babička [píše], že [peče] koláče a děda [zdobí] stromeček.
  [Myslím], že [zazvonil] zvonek a někdo [stojí] za dveřmi.
  Až [přijde] jaro, sníh [roztaje] a čápi se [vrátí].
`;

/** `_` is the conjunction. It is followed by two that do not fit, not even in a strange meaning. */
export const JOINS = `
  Vím, _ zítra přijede vlak. | že > aby nebo
  Řekni sově, _ má dopis. | že > aby nebo
  Zdá se mi, _ někdo klepe. | že > aby nebo
  Myška slyší, _ přichází kocour. | že > aby nebo
  Sojka slíbila, _ nebude křičet. | že > aby nebo
  Vlak stojí, _ na kolejích leží strom. | protože > aby že
  Myšky jásají, _ mají dopis. | protože > aby nebo
  Ježek nejde ven, _ venku mrzne. | protože > aby že
  Nechoď na led, _ je tenký. | protože > aby nebo
  Zrzka nosí deštník, _ nerada mokne. | protože > aby že
  Vezmi si šálu, _ ti nebyla zima. | aby > že nebo
  Poštmistr rozsvítil, _ lépe viděl na známky. | aby > že nebo
  Zhasni, _ se děda nevzbudil. | aby > že nebo
  Napiš adresu čitelně, _ dopis nezabloudil. | aby > že nebo
  Bobr staví hráz, _ měl vchod pod vodou. | aby > že nebo
  Šnek je pomalý, _ nikdy nezabloudí. | ale > aby že
  Slunce svítí, _ hřeje jen málo. | ale > aby že
  Klobouk je starý, _ pořád drží tvar. | ale > aby že
  Kuna je rychlá, _ do malé díry se nevejde. | ale > aby že
  Chtěli jsme sáňkovat, _ sníh roztál. | ale > že nebo
  Zvonek zazvoní, _ někdo otevře dveře. | když > aby že
  Ježek se stočí do klubíčka, _ se lekne. | když > aby že
  Děda si nasadí brýle, _ čte dopisy. | když > aby že
  Žába skáče radostí, _ prší. | když > aby nebo
  Sova spí _ myšky tančí. | a > že aby
  Venku sněží _ v kamnech praská oheň. | a > že aby
  Děda vaří čaj _ babička čte noviny. | a > že aby
  Vítr utichá _ vycházejí hvězdy. | a > že aby
  Na stole leží jablka _ hrušky. | a > ale že
  Buď přijede teta, _ přijde dopis. | nebo > že aby
  Buď bude pršet, _ napadne sníh. | nebo > že protože
`;

/** `[,]` a comma is needed, `[]` none is. */
export const COMMAS = `
  Vím[,] že přijde zima.
  Vlak stojí[,] protože napadl sníh.
  Slunce svítí[,] ale mrzne.
  Vezmi si šálu[,] aby ti nebyla zima.
  Zvonek zvoní[,] když někdo přijde.
  Když prší[,] žáby zpívají.
  Řekni mu[,] že má dopis.
  Poštmistr nespí[,] ale čte.
  Počkám[,] až se vrátíš.
  Listonoška spěchá[,] aby přišla včas.
  Kuna je rychlá[,] ale veverka je rychlejší.
  Pohled zmokl[,] protože pršelo.
  Jezevec píše[] a myšky zpívají.
  Na stole leží dopis[] a balík.
  Koupím mrkev[] i jablka.
  Potok šumí[] a ptáci zpívají.
  Veverka sbírá oříšky[] i žaludy.
  Kočka přede[] a hodiny tikají.
  Zima je krásná[] a tichá.
  Nemám tužku[] ani papír.
  Slunce zapadá[] a měsíc vychází.
  Ježek[] i svišť v zimě spí.
  Hvězdář sedí u okna[] a počítá hvězdy.
  Pekařka zpívá[] a peče rohlíky.
  Vím[,] že přijede teta[] a strýc.
  Když napadne sníh[,] postavíme sněhuláka[] a iglú.
  Vlak stojí[,] protože padá sníh[] a fouká vítr.
  Nevíme[,] kde hnízdí sova[] a výr.
  Počkáme[,] až přijde listonoška[] a přinese dopis.
  Sojka[] a veverka čekají[,] až přestane pršet.
  Kup chléb[] i mléko[,] ale na med zapomeň.
  Dopis[] a balík zmokly[,] protože pršelo.
  Myšky zpívají[] a hrají[,] protože je Štědrý den.
  Čaj[] i koláče byly dobré[,] ale rychle zmizely.
  Myslím[,] že zítra napadne sníh[,] ale nevím to jistě.
  Řekni sově[,] že má dopis[,] ale nekřič.
  Zhasni[,] až půjdeš spát[,] protože světlo ruší sovu.
  Napiš mi[,] kdy přijedeš[,] abych upekla koláč.
  Když prší[,] čtu si[,] protože venku je mokro.
  Fouká vítr[] a na náměstí[] i v ulicích leží sníh.
  Myš[] i veverka sbírají zrní[] a nosí ho domů.
  Kos zpívá[] a v trávě[] i na cestě je rosa.
  Veverka[] i poletuška šplhají[] a skáčou.
  Jablka[] i hrušky leží na stole[] a krásně voní.
`;
