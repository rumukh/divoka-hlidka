import type { Text } from '../learn/types';
import { ROUND_IDS, type RoundId } from './types';

/**
 * The 36 rare stamps, three in every round: animals and seasons, places and customs of the country, and the history of the post. Every
 * story is true; docs/stamps.md says where each of them comes from. `picture` tells the artist what is on the stamp.
 */

export type StampKind = 'nature' | 'land' | 'post';
export type StampId = `${RoundId}-${1 | 2 | 3}`;

export interface Stamp {
  id: StampId;
  round: RoundId;
  kind: StampKind;
  name: Text;
  fact: Text;
  picture: string;
}

const t = (cs: string, en: string): Text => ({ cs, en });
type Drawn = readonly [kind: StampKind, name: Text, fact: Text, picture: string];

const SHEETS: Record<RoundId, readonly [Drawn, Drawn, Drawn]> = {
  // ---------------------------------------------------------------------------------- the forest
  oak: [
    ['nature', t('Sojka a duby', 'The jay and the oaks'),
      t('Na podzim schová sojka do země tisíce žaludů na zimu. Spoustu z nich zase najde, ale všechny ne. Ze zapomenutých žaludů vyrostou nové duby.',
        'In autumn a jay hides thousands of acorns in the ground for the winter. She finds many of them again, but not all. New oaks grow from the acorns she forgets.'),
      'A Eurasian jay (pinkish-brown body, blue-and-black barred wing patch, black moustache stripe) pushes an acorn into the mossy ground with her beak; beside her a tiny oak seedling with two leaves grows out of another acorn. Behind her a big old oak in golden light, falling leaves.'],
    ['nature', t('Muchomůrka červená', 'Fly agaric'),
      t('Jmenuje se podle much: lidé ji kdysi namáčeli do mléka a hubili jím mouchy. Je krásná, ale jedovatá. V lese ji jen obdivuj.',
        'In Czech it is named after flies: people used to soak it in milk and got rid of flies with it. It is beautiful but poisonous. In the forest, just admire it.'),
      'Three fly agarics of different size, bright red caps with white spots, seen from a mouse’s height so that they look like towers; two small flies circle above, moss, a fallen birch leaf, a slanting ray of sun.'],
    ['post', t('Penny Black', 'Penny Black'),
      t('První poštovní známka na světě, z roku 1840. Je na ní britská královna Viktorie. Do té doby platil za dopis většinou ten, kdo ho dostal!',
        'The first postage stamp in the world, from 1840. It shows the British Queen Victoria. Until then a letter was usually paid for by the one who got it!'),
      'A folded old letter with a red wax seal, and on it one small black Victorian stamp with the white engraved profile of a young queen with a diadem, seen through a round brass magnifying glass. The letter lies on moss among oak leaves. The stamp carries no readable writing.'],
  ],
  brook: [
    ['nature', t('Bobři z Brd', 'The beavers of Brdy'),
      t('V Brdech plánovali lidé sedm let hráze, které měly vrátit do krajiny mokřad. Pak přišli bobři a postavili si je sami. Zadarmo!',
        'In the Brdy hills people spent seven years planning dams that were to bring back a wetland. Then beavers came and built them themselves. For free!'),
      'Two European beavers at work on a dam of sticks and mud in a forest stream: one drags a branch through the water, the other pats mud with its paws. A still pond with reflections and a dragonfly, morning mist, spruces. In the background a rolled-up building plan leans forgotten against a stump.'],
    ['land', t('Voraři', 'The raftsmen'),
      t('Kdysi dřevo z hor neputovalo po silnici, ale po řece. Voraři svázali kmeny do voru dlouhého i přes sto metrů a dopluli s ním po Vltavě až do Prahy.',
        'Timber from the mountains once travelled not by road but by river. Raftsmen tied the trunks into a raft that could be more than a hundred metres long, and floated it down the Vltava to Prague.'),
      'A very long raft of tied tree trunks bends around a curve of a green river between wooded rocks; three raftsmen in hats, white shirts and high boots steer it with long oars, a little fire smokes on a bed of stones on the raft. Early 20th century, dramatic diagonal.'],
    ['post', t('Dopis v láhvi', 'A letter in a bottle'),
      t('V roce 1886 hodili námořníci do moře láhev se vzkazem, aby zjistili, kam ji proudy zanesou. Našla se až v roce 2018 na pláži v Austrálii. Vzkaz v ní čekal skoro 132 let!',
        'In 1886 sailors threw a bottle with a note into the sea to find out where the currents would take it. It was not found until 2018, on a beach in Australia. The note had been waiting in it for almost 132 years!'),
      'A thick old glass bottle with a rolled-up yellowed paper inside, half buried in the sand of a wide beach, shells around it; far out on the turquoise sea the silhouette of a three-masted sailing ship like a memory. The paper carries no readable writing.'],
  ],
  crowns: [
    ['nature', t('Strakapoud velký', 'Great spotted woodpecker'),
      t('Za vteřinu klepne zobákem do stromu i dvacetkrát. A jazyk má tak dlouhý, že ho má v hlavě omotaný kolem celé lebky.',
        'It can tap on a tree up to twenty times a second. And its tongue is so long that it is wound around the whole skull inside its head.'),
      'A great spotted woodpecker (black and white, red patch at the back of the head, red under the tail) hammers on a pine trunk, splinters fly, small rings of sound around the beak, evening sun between pine needles.'],
    ['land', t('Nejvyšší strom', 'The tallest tree'),
      t('Nejvyšší strom v Česku je douglaska u Vlastiboře na severu Čech. V roce 2024 k ní lezci vzali pásmo a naměřili skoro 67 metrů. Je vyšší než dvacetipatrový dům!',
        'The tallest tree in Czechia is a Douglas fir near Vlastiboř in the north of Bohemia. In 2024 climbers took a tape measure up and got nearly 67 metres. It is taller than a building with twenty floors!'),
      'A gigantic straight Douglas fir towers over the crowns of a whole forest, seen from slightly below; high up near its top a tiny climber in a red helmet lets a long yellow measuring tape hang down along the trunk. A church tower next to it looks like a toy.'],
    ['post', t('Holubí pošta', 'Pigeon mail'),
      t('Poštovní holub najde cestu domů i ze stovek kilometrů. V zimě roku 1870 nosili holubi dopisy do obležené Paříže. Byly zmenšené na kousek filmu, a tak jich jeden holub unesl tisíce.',
        'A homing pigeon finds its way home from hundreds of kilometres away. In the winter of 1870 pigeons carried letters into besieged Paris. They had been shrunk onto a tiny film, so one pigeon could carry thousands.'),
      'A blue-grey homing pigeon with a small tube tied to a tail feather flies in elegant spread over snowy old Paris roofs and chimneys at dusk, warm light in one attic window with an open dovecote.'],
  ],
  // ------------------------------------------------------------------------------------ the town
  square: [
    ['land', t('Olomoucké tvarůžky', 'Olomouc cheese'),
      t('Jsou malé, zlaté a ucítíš je na sto honů. Poprvé se o nich psalo už v 15. století a prodávaly se na trzích v Olomouci. V Lošticích mají dokonce své muzeum.',
        'They are small, golden, and you can smell them from a mile away. They were first written about in the 15th century and were sold at the markets of Olomouc. In Loštice they even have a museum of their own.'),
      'A market stall with a pyramid of small round golden translucent cheeses on a wooden board, playful wavy lines of smell rising from them; a boy pinches his nose with a laugh while a little mouse in front stretches its nose in delight. Baroque square with a tall column behind.'],
    ['post', t('Poštovní trubka', 'The post horn'),
      t('Kočí poštovního vozu na ni troubil už zdálky. Ostatní vozy mu musely uhnout z cesty a stráže otevřely městskou bránu. Pošta má trubku ve znaku dodnes.',
        'The driver of the mail coach blew it from afar. Other carts had to make way for him, and the guards opened the town gate. The post still has a horn in its sign today.'),
      'A postilion in a yellow-and-black coat and a hat with a feather on a galloping horse in front of a yellow mail coach blows a coiled golden post horn; ahead the gate of a small Bohemian town just opens. Dust, movement, joyful.'],
    ['post', t('Poštovní směrovací číslo', 'The postcode'),
      t('Každá pošta u nás má od roku 1973 své číslo. První číslice napoví, kam dopis pojede: jednička znamená Prahu, šestka jižní Moravu. Jaké číslo máte doma?',
        'Every post office in our country has had a number since 1973. The first digit tells where a letter is going: one means Prague, six southern Moravia. What number does your town have?'),
      'An orange Czech letterbox with a small white flap on a cobbled street; five plain empty square boxes in a row float above it like a row of lit windows, letters fly out of them in different directions to a castle, a mountain, a vineyard, a forest and a mine tower. No digits.'],
  ],
  roofs: [
    ['nature', t('Čáp bílý', 'White stork'),
      t('Zpívat neumí, a tak se domlouvá klapáním zobáku. Své hnízdo každý rok opraví a kousek přistaví. Staré hnízdo může být vysoké i tři metry!',
        'It cannot sing, so it talks by clattering its beak. Every year it mends its nest and builds on a little. An old nest can be three metres tall!'),
      'Two white storks (white body, black wing feathers, red beak and legs) greet each other on an enormous old nest on top of a brick chimney, heads thrown back, beaks clattering; two chicks look over the edge. Red roofs far below, blue hour.'],
    ['land', t('Kominík pro štěstí', 'A chimney sweep for luck'),
      t('Když potkáš kominíka, chyť se za knoflík, prý to nosí štěstí. Něco na tom je: kdo má vymetený komín, nemusí se tolik bát ohně.',
        'When you meet a chimney sweep, hold on to a button: it is said to bring luck. There is something in it: whoever has a clean chimney need not be so afraid of fire.'),
      'A cheerful chimney sweep in black with a white cap, coiled wire brush over the shoulder and a ladder, stands on a roof ridge against a big yellow moon and tips the cap; below in a window a child holds on to a big coat button.'],
    ['post', t('Hradčany', 'Hradčany'),
      t('První československá známka, z prosince 1918. Nakreslil ji malíř Alfons Mucha. Za Pražským hradem na ní vychází slunce, i když ve skutečnosti tam nikdy nevychází!',
        'The first Czechoslovak stamp, from December 1918, drawn by the painter Alfons Mucha. The sun rises behind Prague Castle on it, although in reality it never rises there!'),
      'Prague Castle with the cathedral of St Vitus above the roofs of the Lesser Town, a huge stylised sun with rays rising behind it, all in the flowing Art Nouveau manner around 1918, an ornament of linden leaves and little hearts in the corners. Two colours only: brick red and cream.'],
  ],
  station: [
    ['post', t('Pes Owney', 'Owney the postal dog'),
      t('Pejsek Owney spával v Americe na pytlích s dopisy a jezdil s nimi poštovními vlaky. Všude dostal na obojek známku. V roce 1895 objel s poštou celý svět!',
        'In America, a little dog called Owney used to sleep on sacks of letters and travelled with them on the mail trains. Everywhere he got a tag for his collar. In 1895 he went around the whole world with the mail!'),
      'A scruffy grey-brown terrier mix with bright eyes sits proudly on a pile of mail sacks in the open door of an old American railway mail car, wearing a small harness covered with dozens of jingling metal tags; steam and prairie behind him.'],
    ['land', t('Koněspřežka', 'The horse railway'),
      t('Jednu z prvních železnic v Evropě táhli místo lokomotivy koně. Vedla z Českých Budějovic do rakouského Lince a jezdila po ní hlavně sůl. Cesta trvala čtrnáct hodin.',
        'One of the first railways in Europe was pulled by horses instead of an engine. It led from České Budějovice to Linz in Austria and mostly carried salt. The journey took fourteen hours.'),
      'A strong brown horse pulls a small open coach with a striped roof on iron rails through rolling South Bohemian countryside with a fish pond, 1830s; ladies with parasols and gentlemen in top hats on board, behind it a second wagon with barrels of salt.'],
    ['post', t('Potrubní pošta', 'Pneumatic mail'),
      t('Pod Prahou vede 55 kilometrů trubek. Vzduch jimi hnal pouzdra s dopisy rychlostí deset metrů za vteřinu. Potrubní pošta sloužila přes sto let, až do velké povodně v roce 2002.',
        'There are 55 kilometres of pipes below Prague. Air drove capsules with letters through them at ten metres a second. The pipe mail worked for more than a hundred years, until the great flood of 2002.'),
      'A cut through a Prague street: above cobbles, a gas lamp and an old tram, below the ground shining brass and steel pipes in elegant curves; in a glass piece of pipe a metal capsule with rolled letters shoots past with speed lines, a lady at a wall of brass flaps and dials waits for it.'],
  ],
  // ------------------------------------------------------------------------------- the mountains
  snow: [
    ['nature', t('Sněhová vločka', 'Snowflake'),
      t('Sněhová hvězdička má šest cípů. Farmář Wilson Bentley jich pod mikroskopem vyfotografoval přes pět tisíc, každou dřív, než roztála. Dvě úplně stejné nenašel ani jednou.',
        'A snow star has six points. A farmer called Wilson Bentley photographed more than five thousand of them under his microscope, each before it melted. He never once found two that were quite the same.'),
      'One large, perfectly symmetric six-armed snow crystal in pale blue and silver on deep blue; small in the lower corner a man in a felt hat and scarf in front of a barn catches falling flakes on a black tray beside an old bellows camera.'],
    ['land', t('Krakonoš', 'Krakonoš'),
      t('Pána Krkonoš známe z pohádek: má dlouhé vousy, fajfku a zprávy mu nosí sojka. Na nejstarším známém obrázku, na mapě z roku 1561, má ale paroží, kozlí nohy a ocas!',
        'We know the lord of the Giant Mountains from fairy tales: he has a long beard and a pipe, and a jay brings him the news. But in the oldest known picture, on a map from 1561, he has antlers, goat’s legs and a tail!'),
      'Krakonoš, a kind giant with a very long white beard, a wide hat and a pipe, sits behind snowy mountains as if they were a table, a Eurasian jay on his finger; his shadow on the clouds behind him shows the old shape: antlers and a tail.'],
    ['post', t('Listonoš na lyžích', 'The postman on skis'),
      t('Dvacet zim nosil John Thompson v Americe poštu přes zasněžené hory. Lyže si vyrobil sám a byly tři metry dlouhé. Pytel s dopisy na zádech vážil i čtyřicet kilo.',
        'For twenty winters John Thompson carried the mail over snowy mountains in America. He made his own skis, and they were three metres long. The sack of letters on his back weighed up to forty kilos.'),
      'A bearded man in a wide-brimmed hat and a long coat races down a steep sunlit snow slope on very long wooden skis, one long pole in both hands, a big mail sack on his back, letters peeking out; huge pines, 1860s, powder snow.'],
  ],
  cable: [
    ['nature', t('Kamzík horský', 'Chamois'),
      t('Skočí šest metrů daleko a dva metry vysoko, a to i na skále. Do Jeseníků přivezli první kamzíky z Alp v roce 1913. Žijí tam dodnes.',
        'It can jump six metres far and two metres high, even on a rock. The first chamois were brought from the Alps to the Jeseníky mountains in 1913. They still live there today.'),
      'An Alpine chamois (brown coat, white face with dark stripes, two short hooked horns) in the middle of a great leap between two rock towers high above a sea of clouds, morning sun.'],
    ['post', t('Poštovna na Sněžce', 'The post office on Sněžka'),
      t('Na nejvyšší hoře Česka fungovala pošta už v roce 1899. Dnes tam stojí nová, celá prosklená. Kdo vyleze do výšky 1\u00a0603 metrů, může odtud poslat pohled.',
        'There was a post office on the highest mountain of Czechia as early as 1899. Today a new one stands there, all glass. Whoever climbs up to 1,603 metres can send a postcard from it.'),
      'The bare round summit of Sněžka in the wind: a small modern post office of glass and wood with a warm light inside, beside it a round chapel with a shingle roof; hikers in bright jackets hold their hats, one drops a postcard into an orange letterbox, a cable car cabin arrives.'],
    ['post', t('Balonová pošta', 'Balloon mail'),
      t('V roce 1870 obklíčili Paříž vojáci a nikdo nemohl ven. Dopisy tedy odletěly balonem! Vzduchem jich z města odcestovaly víc než dva miliony.',
        'In 1870 soldiers surrounded Paris and nobody could get out. So the letters flew away by balloon! More than two million of them left the city through the air.'),
      'A big striped 1870s gas balloon with a wicker basket full of mail sacks rises over the roofs of Paris at dawn, an aeronaut in a cap waves with a letter, a cage with two pigeons hangs from the basket; other balloons small in the distance.'],
  ],
  aurora: [
    ['nature', t('Sobí oči', 'The eyes of a reindeer'),
      t('V létě se sobovi lesknou oči ve tmě zlatě, v zimě modře. Promění se samy. Modré zachytí víc světla, a to se v dlouhé polární noci hodí.',
        'In summer a reindeer’s eyes shine gold in the dark, in winter blue. They change all by themselves. Blue ones catch more light, which is handy in the long polar night.'),
      'Portrait of a reindeer from the front, the picture divided softly down the middle: left half summer with flowers, green tundra and a golden shining eye, right half polar night with snow, stars and a deep blue shining eye; one great pair of antlers joins both halves.'],
    ['nature', t('Polární záře nad Českem', 'Northern lights over Czechia'),
      t('Polární záři rozsvěcí Slunce: pošle k Zemi drobné částečky a vzduch vysoko nad námi začne svítit. V květnu 2024 zářila tak silně, že ji bylo vidět po celém Česku.',
        'It is the Sun that switches on the northern lights: it sends tiny particles to the Earth, and the air high above us begins to glow. In May 2024 they shone so strongly that they could be seen all over Czechia.'),
      'Tall curtains of pink, violet and green light over a Czech village with a church with an onion dome, blossoming apple trees and a fish pond that mirrors the lights; a family in pyjamas and blankets stands on a hill and points up.'],
    ['post', t('Psí pošta', 'Dog sled mail'),
      t('Na Aljašce vozila v zimě dopisy psí spřežení. Kde nevedla silnice, tam našli cestu psi. Naposledy vyběhli s poštou v roce 1963, pak je vystřídala letadla.',
        'In Alaska teams of dogs carried the letters in winter. Where there was no road, the dogs found the way. They set out with the mail for the last time in 1963, then aeroplanes took over.'),
      'A team of seven huskies pulls a wooden sled with mail sacks through deep snow towards the viewer, breath steaming, the driver in a fur parka runs behind; low pink polar sun, a small aeroplane far away in the sky.'],
  ],
  // ------------------------------------------------------------------------------- the last part
  camp: [
    ['nature', t('Rys ostrovid', 'Lynx'),
      t('Dva rysové se stejnými skvrnami nejsou. Na Šumavě je v noci fotí fotopasti ukryté mezi stromy. Podle skvrn pak vědci poznají, kdo šel kolem.',
        'No two lynxes have the same spots. In the Šumava forests hidden cameras photograph them at night. From the spots scientists can then tell who was passing by.'),
      'A Eurasian lynx (tufted ears, spotted coat, short tail with a black tip) walks over fresh snow in a moonlit spruce forest and looks straight at us; on a trunk a small box camera with a lens and a tiny red light, round clawless paw prints lead into the picture.'],
    ['nature', t('Lovec s fotoaparátem', 'The hunter with a camera'),
      t('George Shiras býval lovec. Jednou ale odložil pušku a začal zvířata lovit jen fotoaparátem. Jako jeden z prvních na světě je fotil v noci, s bleskem.',
        'George Shiras used to be a hunter. But one day he put his gun away and began to hunt animals only with a camera. He was one of the first in the world to photograph them at night, with a flash.'),
      'Around 1900: a man with a moustache in a canoe on a dark forest lake, an old wooden box camera and a flash pan with a white burst of light in front of him; on the shore three white-tailed deer stand surprised in the light, mirrored in the water.'],
    ['post', t('Pony Express', 'Pony Express'),
      t('V roce 1860 vozili poštu přes půl Ameriky jezdci na koních. Koně střídali asi po dvaceti kilometrech, a tak zvládli tři tisíce kilometrů za deset dní. Za rok a půl je předběhl telegraf.',
        'In 1860 riders on horseback carried the mail across half of America. They changed horses about every twenty kilometres and so managed three thousand kilometres in ten days. A year and a half later the telegraph overtook them.'),
      'A young rider with a neckerchief bends low over a galloping horse at sunset in a red rock landscape, flat leather mail pouches on the saddle; far ahead a tiny wooden station with a fresh horse already waiting, a line of new telegraph poles on the horizon.'],
  ],
  lodge: [
    ['nature', t('Jezevčík', 'Dachshund'),
      t('Jmenuje se podle jezevce. Krátké nohy a dlouhé tělo má proto, aby se protáhl do jezevčí nory. Poštmistr Razítko o tom nerad mluví.',
        'In Czech it is named after the badger. It has short legs and a long body so that it can slip into a badger’s den. Postmaster Razítko does not like to talk about it.'),
      'A black-and-tan dachshund, very long and very low, looks curiously into a round burrow between roots, half of him has already disappeared in it, his tail wags; from a second hole behind him a badger with a striped face watches him, amused.'],
    ['land', t('Pražský orloj', 'The Prague Astronomical Clock'),
      t('Je z roku 1410 a ze všech orlojů, které ještě jdou, je nejstarší na světě. Přes den se v něm každou hodinu ukážou apoštolové, kostlivec zazvoní a nakonec zakokrhá zlatý kohout.',
        'It is from 1410, and of all astronomical clocks that still work it is the oldest in the world. By day the apostles appear in it every hour, a skeleton rings a bell, and at the end a golden rooster crows.'),
      'The Prague Astronomical Clock on its Gothic tower: the big round blue-and-gold dial with rings and golden hands, two small open windows with carved figures above it, a little skeleton with a bell on one side, a golden rooster at the top; tiny people look up. No readable digits.'],
    ['post', t('Modrý mauritius', 'Blue Mauritius'),
      t('Nejslavnější úlovek všech sběratelů. V roce 1847 vytiskli na ostrově Mauricius jen pět set modrých a pět set červených známek. Do dneška se jich zachovalo asi 27.',
        'The most famous catch of all collectors. In 1847 only five hundred blue and five hundred red stamps were printed on the island of Mauritius. About 27 of them have survived to this day.'),
      'On dark green velvet in a small glass case like a hunting trophy hangs one deep blue old stamp with the engraved profile of a young queen, lit by a warm picture lamp; tweezers and an old album beside it, through a round window behind one sees a tropical island with palms and a sailing ship. The stamp carries no readable writing.'],
  ],
  eve: [
    ['nature', t('Stromeček pro zvířátka', 'A tree for the animals'),
      t('Na Štědrý den chodí spousta rodin do lesa ozdobit stromeček zvířátkům. Věší na něj mrkev, jablka, šípky a oříšky. Cukroví ne, z toho by je bolelo břicho.',
        'On Christmas Eve many Czech families go to the forest to decorate a tree for the animals. They hang up carrots, apples, rosehips and nuts. No biscuits: those would give the animals a tummy ache.'),
      'A small snowy spruce in the forest decorated with carrots, red apples, garlands of rosehips and walnuts on ribbons; a hare, a roe deer, a squirrel and two titmice gather around it, a family with a lantern walks away in the distance under the first star.'],
    ['land', t('Vánoční strom republiky', 'The nation’s Christmas tree'),
      t('V roce 1919 našel spisovatel Rudolf Těsnohlídek v zasněženém lese opuštěné děvčátko. O pět let později rozsvítil v Brně velký strom a lidé pod ním vybrali peníze pro děti bez domova. Dnes svítí stromy na náměstích po celé zemi.',
        'In 1919 the writer Rudolf Těsnohlídek found an abandoned little girl in a snowy forest. Five years later he lit a big tree in Brno, and under it people collected money for children without a home. Today such trees shine on squares all over the country.'),
      'A very tall Christmas tree with electric candles on a snowy square in Brno in the 1920s, people in long coats and cloche hats around it, a child on tiptoe puts a coin into a wooden collection box in the shape of a little house. Warm light, falling snow.'],
    ['post', t('Ježíškova pošta', 'Ježíšek’s post office'),
      t('Dopis pro Ježíška můžeš poslat na Boží Dar. Je to nejvýš položené město v Česku. Od roku 1994 tam dopisy dostávají vánoční razítko, každý rok s jiným obrázkem.',
        'You can send a letter to Ježíšek, who brings the presents in Czechia, to Boží Dar. It is the highest town in the country. Since 1994 letters have been getting a Christmas postmark there, with a new picture every year.'),
      'A tiny snowed-in mountain town with a small white church at night, in front a snow-covered letterbox with a golden star on it glowing from inside; dozens of colourful children’s envelopes with drawings fly to it through the snowflakes from all sides. No writing.'],
  ],
};

/** All of them in the order of the rounds. */
export const STAMPS: readonly Stamp[] = ROUND_IDS.flatMap((round) => SHEETS[round].map(([kind, name, fact, picture], i): Stamp => ({ id: `${round}-${(i + 1) as 1 | 2 | 3}`, round, kind, name, fact, picture })));

/** The three stamps of a round, in the order in which its script has them. */
export const stampsOf = (round: RoundId): readonly Stamp[] => STAMPS.filter((stamp) => stamp.round === round);

/** One of them; `index` is counted from 0, as in a saved game. */
export const stampAt = (round: RoundId, index: number): Stamp => stampsOf(round)[index] as Stamp;
