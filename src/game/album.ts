import type { Text } from '../learn/types';
import type { Goal } from './progress';

/**
 * The album of night animals: who else is awake while the patrol flies. Every fact is true. Most of
 * them wait at the end of a secret passage, the others come with golden mosquitoes and night patrols.
 */
export interface Creature {
  id: string;
  name: Text;
  latin: string;
  fact: Text;
  goal: Goal;
}

const t = (cs: string, en: string): Text => ({ cs, en });
const of = (id: string, cs: string, en: string, latin: string, what: Goal['what'], goal: number, factCs: string, factEn: string): Creature => ({ id, name: t(cs, en), latin, fact: t(factCs, factEn), goal: { what, goal } });

export const ALBUM: readonly Creature[] = [
  of('mlok', 'Mlok skvrnitý', 'Fire salamander', 'Salamandra salamandra', 'secret:cave', 1,
    'Žluté skvrny má každý mlok jiné, stejně jako my máme každý jiné otisky prstů.',
    'Every salamander has its own pattern of yellow spots, just as each of us has different fingerprints.'),
  of('plch', 'Plch velký', 'Edible dormouse', 'Glis glis', 'secret:grove', 1,
    'Je to velký spáč: z dvanácti měsíců v roce jich prospí asi sedm.',
    'It is a great sleeper: it sleeps through about seven of the twelve months of a year.'),
  of('rak', 'Rak říční', 'Noble crayfish', 'Astacus astacus', 'secret:rapids', 1,
    'Krunýř s ním neroste. Když je mu malý, celý si ho svlékne a počká, až ztvrdne nový.',
    'Its shell does not grow. When it gets too small, the crayfish slips out of it and waits until a new one hardens.'),
  of('jezevec', 'Jezevec lesní', 'Badger', 'Meles meles', 'secret:mine', 1,
    'Jeho noře se říká hrad. Chodby mají i desítky metrů a bydlí v nich celé rodiny.',
    'Its den can have tunnels tens of metres long, and whole families live in it.'),
  of('rosnicka', 'Rosnička zelená', 'Tree frog', 'Hyla arborea', 'secret:pond', 1,
    'Naše jediná žába, která leze po keřích a stromech. Na prstech má přísavky.',
    'The only frog we have that climbs bushes and trees. It has suckers on its toes.'),
  of('vydra', 'Vydra říční', 'Otter', 'Lutra lutra', 'secret:reeds', 1,
    'Její kožich je tak hustý, že na kousku velkém jako nehet roste asi 50 000 chlupů. Voda se k tělu nedostane.',
    'Its fur is so thick that about 50,000 hairs grow on a piece the size of a fingernail. No water gets through to its skin.'),
  of('pustik', 'Puštík obecný', 'Tawny owl', 'Strix aluco', 'secret:mill', 1,
    'Očima hýbat neumí. Zato otočí hlavu o tři čtvrtiny kruhu.',
    'It cannot move its eyes. Instead it turns its head by three quarters of a circle.'),
  of('sumec', 'Sumec velký', 'Wels catfish', 'Silurus glanis', 'secret:deep', 1,
    'Naše největší ryba. Může být delší než dva metry a v kalné vodě hledá cestu šesti vousy.',
    'The biggest fish we have. It can be longer than two metres and finds its way in muddy water with six whiskers.'),
  of('kuna', 'Kuna skalní', 'Beech marten', 'Martes foina', 'secret:town', 1,
    'Nejraději bydlí na půdě. Vyšplhá i po zdi a ve dne tam spokojeně spí.',
    'Its favourite home is an attic. It can climb up a wall, and it sleeps there happily all day.'),
  of('jezek', 'Ježek západní', 'Hedgehog', 'Erinaceus europaeus', 'secret:market', 1,
    'Na zádech má asi šest tisíc bodlin. Mléko mu nedávej, bolí ho po něm bříško. Vodu má rád.',
    'It has about six thousand spines on its back. Do not give it milk, it gets a tummy ache. It likes water.'),
  of('sova', 'Sova pálená', 'Barn owl', 'Tyto alba', 'secret:clock', 1,
    'Obličej ve tvaru srdce jí pomáhá chytat zvuky. Myš najde i v úplné tmě.',
    'Her heart-shaped face helps her to catch sounds. She finds a mouse even in complete darkness.'),
  of('vyr', 'Výr velký', 'Eagle owl', 'Bubo bubo', 'secret:castle', 1,
    'Naše největší sova. Rozpětí křídel má přes metr a půl, tedy víc, než měříš ty.',
    'The biggest owl we have. Its wings span more than a metre and a half, which is more than you are tall.'),
  of('lelek', 'Lelek lesní', 'Nightjar', 'Caprimulgus europaeus', 'secret:isles', 1,
    'Ve dne sedí nehnutě na větvi a vypadá přesně jako kus kůry.',
    'By day it sits on a branch without moving and looks exactly like a piece of bark.'),
  of('martinac', 'Martináč hrušňový', 'Great peacock moth', 'Saturnia pyri', 'secret:thunder', 1,
    'Největší evropský motýl. S roztaženými křídly je široký jako talířek, a přitom jako motýl vůbec nejí.',
    'The biggest moth in Europe. With open wings it is as wide as a small plate, and yet the grown moth never eats.'),
  of('smrtihlav', 'Lišaj smrtihlav', "Death's-head hawkmoth", 'Acherontia atropos', 'secret:fleet', 1,
    'Na zádech má kresbu, která vypadá jako lebka. Umí pískat a chodí včelám na med.',
    'The drawing on its back looks like a skull. It can squeak, and it steals honey from bees.'),
  of('svetluska', 'Světluška menší', 'Firefly', 'Lamprohiza splendidula', 'secret:storm', 1,
    'Její světlo skoro vůbec nehřeje. Žádná žárovka to tak dobře neumí. Jiskra je na to pyšná.',
    'Its light gives off almost no heat. No light bulb can do that so well. Jiskra is proud of it.'),
  of('stirek', 'Štírek knižní', 'Book scorpion', 'Chelifer cancroides', 'secret:books', 1,
    'Má klepeta jako štír, ale je menší než zrnko rýže. Ve starých knihách loví hmyz, který žere papír.',
    'It has claws like a scorpion but is smaller than a grain of rice. In old books it hunts insects that eat paper.'),
  of('rybenka', 'Rybenka domácí', 'Silverfish', 'Lepisma saccharinum', 'secret:ink', 1,
    'Není to ryba, ale hmyz se stříbrnými šupinkami. Její předci běhali po Zemi dřív než dinosauři.',
    'It is not a fish but an insect with silver scales. Its ancestors ran about on Earth before the dinosaurs.'),
  of('srsen', 'Sršeň obecná', 'European hornet', 'Vespa crabro', 'secret:paper', 1,
    'Papír si vyrábí sama: rozžvýká dřevo a postaví z něj celé hnízdo. Létá i v noci.',
    'It makes its own paper: it chews wood and builds its whole nest from it. It flies at night, too.'),
  of('pokoutnik', 'Pokoutník domácí', 'House spider', 'Tegenaria domestica', 'secret:blot', 1,
    'Jeho síť vůbec nelepí. Kořist v ní jen zakopne a pokoutník k ní v tu chvíli přiběhne.',
    'Its web is not sticky at all. The prey only stumbles in it, and at that moment the spider comes running.'),
  of('kobylka', 'Kobylka zelená', 'Great green bush-cricket', 'Tettigonia viridissima', 'gold', 1,
    'Cvrká křídly a poslouchá předníma nohama: má na nich uši.',
    'It chirps with its wings and listens with its front legs: that is where its ears are.'),
  of('rohac', 'Roháč obecný', 'Stag beetle', 'Lucanus cervus', 'gold', 5,
    'Několik let žije jako larva ve starém dřevě. Brouk s parohy z ní je jen na jedno léto.',
    'It lives in old wood as a grub for several years. It is a beetle with antlers for one summer only.'),
  of('liska', 'Liška obecná', 'Red fox', 'Vulpes vulpes', 'gold', 12,
    'Uslyší myš i pod sněhem. Pak vyskočí do vzduchu a zabodne se do závěje po hlavě.',
    'It can hear a mouse even under the snow. Then it leaps into the air and dives into the drift head first.'),
  of('ropucha', 'Ropucha obecná', 'Common toad', 'Bufo bufo', 'nights', 1,
    'Na jaře putuje k rybníku, ve kterém se sama vylíhla. Najde ho i po letech.',
    'In spring it walks to the pond where it hatched. It finds it even years later.'),
  of('slavik', 'Slavík obecný', 'Nightingale', 'Luscinia megarhynchos', 'nights', 3,
    'Zpívá i o půlnoci a zná přes sto různých slok.',
    'It sings even at midnight and knows more than a hundred different verses.'),
  of('krecek', 'Křeček polní', 'European hamster', 'Cricetus cricetus', 'nights', 6,
    'Zrní nosí domů v tvářích. Na zimu si ho schová i několik kilogramů.',
    'It carries grain home in its cheeks and hides several kilograms of it for the winter.'),
  of('bobr', 'Bobr evropský', 'Beaver', 'Castor fiber', 'nights', 10,
    'Zuby mu rostou celý život a jsou oranžové, protože je v nich železo.',
    'Its teeth grow all its life, and they are orange because there is iron in them.'),
  of('colek', 'Čolek velký', 'Great crested newt', 'Triturus cristatus', 'nights', 15,
    'Když přijde o nohu, doroste mu celá nová.',
    'When it loses a leg, a whole new one grows.'),
];
