/**
 * Words and sentences for the Czech tasks, chosen for a child in the 3rd class and for the valley of the
 * game. `build.mjs` adds what the word bank of Perlové moře has and writes content/words.json.
 *
 * The letter that is asked for stands in brackets: `kob[y]la`. In word families the brackets hold the
 * root: `pra[les]`. Every line is checked by `check.py` with a Czech morphological dictionary.
 */

/** Words of the bank that are too rare, too technical or too far away for this game. */
export const SKIP = `
  bydlo bytost zpytovat pykat pyskoun pyskatý lýkový lyska plynový pýr Přibyslav Litomyšl Ruzyně ptakopysk mylný dmýchat rozdmýchat
  polykání povykovat vyžle kopytník hlemýždí výří kdyby aby pylový jazykový bytový nábytkový plyšový bylinkový lyžařský lyžování
  velryba korýš krunýř měkkýš mořský hvězdice medúza útes úlovek ústí příliv zátoka maják námořník korál přístav delfín
  vysychat posypat uplynout ubývat zbýt pobyt ubytovna obyvatelka zapýřit pýřit čepýřit načepýřený nachomýtnout zasyčet
  syknout sykot přibývat vysypat rozsypat nasypat bývat dobytčí býčí býložravec mlýnský zablýsknout blyštět neobyčejný
  usychat pyšnit mlynářka tygr trojúhelník neúplný neúspěch nenasytný jemně vískat prostý sírový hýbat nyní příbytek bidlo děti mytí mýval nabít opylovat pít plyn rozbít ty umýt vířit zavýskat umyvadlo úkryt vytí zavýt
`.split(/\s+/).filter(Boolean);

/** Words related to the words of the school rhymes. Those of the bank are added to them. */
export const LISTED = {
  b: `
    být: b[ý]valý dob[ý]vat
    bydlit: b[y]dlet ob[y]dlí b[y]dliště
    obyvatel: ob[ý]vák
    dobytek: dob[y]tče
    obyčej: ob[y]čejný
    bystrý: b[y]střina b[y]strost
    bylina: b[y]linka
    kobyla: kob[y]lka
    býk: b[ý]ček`,
  l: `
    slyšet: usl[y]šet
    mlýn: ml[y]nář ml[ý]nek
    blýskat se: bl[ý]skavý
    polykat: spol[y]kat
    plynout: pl[y]nulý
    plýtvat: pl[ý]tvání
    vzlykat: vzl[y]kot
    lysý: l[y]sina
    lyže: l[y]žař l[y]žařka l[y]žovat
    plyš: pl[y]šák`,
  m: `
    mýt: m[ý]dlo m[y]čka um[ý]vat
    myslit: m[y]šlenka sm[y]sl přem[ý]šlet m[y]slivec vym[y]slet
    mýlit se: om[y]l
    hmyz: hm[y]zí
    myš: m[y]šák m[y]ška m[y]ší
    mýtit: m[ý]tina
    zamykat: odem[y]kat
    smýkat: sm[y]k`,
  p: `
    pýcha: p[y]šný
    pytel: p[y]tlík
    netopýr: netop[ý]ří
    kopyto: kop[ý]tko
    třpytit se: třp[y]t třp[y]tka třp[y]tivý`,
  s: `
    syn: s[y]nek s[y]novec s[y]náček
    sytý: nas[y]tit dos[y]ta
    sýkora: s[ý]korka
    sypat: nás[y]p s[y]pký`,
  v: `
    vysoký: v[ý]ška zv[ý]šit
    zvykat: zv[y]k obv[y]klý zlozv[y]k
    žvýkat: žv[ý]kačka
    vydra: v[y]dří`,
  z: `
    jazyk: jaz[ý]ček
    nazývat: vyz[ý]vat`,
};

/** The prefix vy-, vý-. */
export const PREFIX = `
  v[ý]let v[ý]hra v[ý]hled v[ý]prava v[ý]tah v[ý]stava v[ý]loha v[ý]běr v[ý]buch v[ý]chod v[y]robit v[y]skočit v[y]lézt v[y]hrát
  v[y]nález v[y]savač v[y]mazat v[y]nechat v[y]hodit v[y]letět v[ý]kop v[ý]zdoba
`;

/** i and í after the same consonants, in words that belong to no rhyme. */
export const OTHER = {
  b: 'b[í]lý nab[í]dka ob[i]lí bab[i]čka sb[í]rka b[í]lek žab[i]čka zlob[i]t b[i]tva kab[i]na rub[í]n b[i]č holub[i]ce sb[í]rat vyb[í]rat nab[í]zet slab[i]ka prob[í]hat b[í]da hlub[i]na krab[i]ce',
  l: 'l[i]ška l[í]pa l[i]st kl[i]d bl[í]zko pl[í]ce l[í]ný mal[i]na l[í]mec l[í]zat kl[í]č sl[í]bit sl[i]na vel[i]ký hl[í]na hl[í]dat ul[i]ce kal[i]ch hol[i]č pol[i]ce tal[í]ř l[i]monáda l[í]vanec kl[í]ště l[í]tost pal[i]vo bal[í]k mal[í]ř kl[i]ka bl[i]kat l[i]tr obl[í]bený kol[i]břík',
  m: 'm[i]lý m[i]nce m[í]č m[í]sto m[í]sa m[í]chat m[í]rný m[í]řit m[i]nuta zm[i]je kom[í]n um[í]rat sm[í]ch zm[í]nka kom[i]ník m[i]minko m[i]nulý zm[i]zet krm[i]t krm[í]tko zlom[i]t m[i]ska m[i]str sm[í]řit',
  p: 'p[i]vo p[i]lný p[í]rko p[í]sek p[í]seň op[i]ce čep[i]ce lup[i]č p[i]lot šp[í]na kap[i]tán p[í]šťala skup[i]na šp[i]čka p[i]škot pap[í]r p[i]ha p[i]lník p[í]pat zp[í]vat p[i]rát slep[i]ce kap[i]tola',
  s: 's[í]la s[i]lný s[i]lnice s[i]rka s[i]rup s[i]rotek nos[i]t pros[i]t pros[i]nec měs[í]c tis[í]c kos[i]t s[í]dlo s[í]dliště os[i]ka pos[í]lat vys[í]lač s[i]gnál dus[i]t has[i]č has[i]t us[í]nat',
  v: 'v[í]tr v[i]dět v[í]tat v[í]čko v[í]těz v[í]ko v[i]dlička v[i]šeň v[í]no zv[í]ře kv[í]tí sv[í]tit sv[í]čka nov[i]ny pov[í]dat prav[í]tko lav[i]ce v[i]chr v[i]tamín rukav[i]ce hv[í]zdat v[í]kend lov[i]t bav[i]t slav[í]k v[i]set sv[i]šť',
  z: 'z[i]ma z[í]tra z[í]vat voz[í]k mez[i] z[í]skat jez[í]rko roz[i]nka voz[i]dlo hroz[i]t vz[í]t muz[i]ka z[i]mní voz[i]t kaz[i]t mraz[i]vý raz[í]tko jez[i]nka',
};

export const LETTERS = {
  /** y and ý after h, ch, k, r, d, t, n. */
  hard: 'r[y]ba r[y]bář r[y]bník r[y]chlý k[y]tka k[y]tara k[ý]chat k[y]selý ch[y]ba ch[y]tat ch[y]trý d[ý]ně d[ý]m d[ý]chat t[ý]den t[y]kev t[y]č r[ý]ma r[ý]č r[ý]že r[y]tíř kr[y]sa mot[ý]l k[ý]vat ch[ý]še kor[y]to d[ý]ka',
  /** i and í after ž, š, č, ř, c, j. */
  soft: 'ž[í]zeň ž[i]rafa ž[i]vý ž[i]dle š[i]roký š[i]ška koš[í]k č[í]slo č[i]stý č[í]hat uč[i]tel poč[í]tač ř[í]kat ř[í]dit ř[í]jen kř[í]da př[í]roda př[í]tel c[i]bule c[í]tit j[í]dlo j[í]zda j[i]skra j[i]tro zaj[í]c kraj[í]c vaj[í]čko pavuč[i]na oř[í]šek ž[í]žala',
  /** i and í after d, t, n: the ear decides. */
  heard: 'd[í]tě d[i]vadlo d[i]voký d[í]vka hod[i]na rod[i]na t[i]cho t[i]síc n[i]kdy n[i]kdo n[í]zký hn[í]zdo kn[i]ha sn[í]h sn[í]daně d[í]ra t[í]ha bud[í]k klad[i]vo let[i]ště květ[i]na host[i]na t[i]chý',
  /** ú at the beginning. */
  start: '[ú]kol [ú]nor [ú]hoř [ú]směv [ú]plněk [ú]terý [ú]zký [ú]dolí [ú]roda [ú]spěch [ú]čet [ú]raz [ú]loha [ú]řad',
  /** ů inside and at the end. */
  ring: 'd[ů]m k[ů]ň s[ů]l n[ů]ž v[ů]z st[ů]l r[ů]že r[ů]st dol[ů] dom[ů] k[ů]že p[ů]da m[ů]ra k[ů]ra tr[ů]n l[ů]žko pr[ů]van d[ů]vod v[ů]ně k[ů]zle p[ů]lnoc h[ů]l',
  /** Plain u, so that not everything has a ring. */
  plain: 'r[u]ka k[u]fr [u]cho l[u]pa sl[u]ch d[u]b b[u]k [u]lice h[u]sa k[u]chyň [u]čitel sl[u]nce h[u]dba kr[u]pice',
};

/** Paired consonants: the letter, its pair, a third one to choose from, and a word in which it can be heard. */
export const PAIRS = `
  hra[d] t ť hrady
  ha[d] t ď hadi
  hla[d] t ť hladu
  zápa[d] t ď západu
  souse[d] t ť sousedi
  nápa[d] t ť nápady
  jeřá[b] p v jeřábi
  zu[b] p v zuby
  chlé[b] p d chleba
  holu[b] p v holubi
  hři[b] p v hřiby
  kra[b] p m krabi
  kabá[t] d ť kabáty
  kvě[t] d ď květy
  seši[t] d ď sešity
  pirá[t] d ď piráti
  mos[t] d ď mosty
  stro[p] b v stropy
  čá[p] b v čápi
  slou[p] b v sloupy
  příko[p] b v příkopy
  ší[p] b v šípy
  sli[b] p v sliby
  mrá[z] s c mrazu
  obra[z] s c obrazy
  vů[z] s c vozy
  prova[z] s c provazy
  řetě[z] s c řetězy
  vítě[z] s c vítězi
  dopi[s] z c dopisy
  autobu[s] z c autobusy
  kaktu[s] z c kaktusy
  kompa[s] z c kompasy
  pe[s] z š pejsek
  hla[s] z c hlasy
  no[s] z š nosy
  ča[s] z c časy
  sní[h] ch k sněhu
  kru[h] ch k kruhy
  bře[h] ch k břehu
  hrá[ch] h k hrachu
  stra[ch] h c strachu
  me[ch] h k mechu
  nů[ž] š č nože
  kří[ž] š č kříže
  my[š] ž č myši
  lo[ď] ť d lodě
  labu[ť] ď d labutě
  chu[ť] ď d chuti
  ostro[v] f b ostrovy
  hně[v] f u hněvu
  kre[v] f u krve
  sla[d]ký t ť sladit
  hla[d]ký t ť hladit
  le[h]ký ch k lehounký
  tě[ž]ký š č těžítko
  ní[z]ký s c nizoučký
  ry[b]ka p v ryby
  ža[b]ka p v žáby
  há[d]ka t ď hádat
  tu[ž]ka š č tužek
  no[ž]ka š č nožička
  hru[š]ka ž č hrušeň
  kní[ž]ka š č knížečka
  sva[t]ba d ď svatební
  pro[s]ba z c prosit
`;

/** ě: the letter, and what children write instead. */
export const HOOK = `
  d[ě]ti e je
  t[ě]lo e je
  n[ě]kdo e je
  n[ě]co e je
  t[ě]žký e je
  kot[ě] e je
  hv[ě]zda je e
  m[ě]síc ně e
  m[ě]sto ně e
  ob[ě]d je e
  p[ě]na je e
  sv[ě]t je e
  medv[ě]d je e
  p[ě]kný je e
  m[ě]kký ně e
  v[ě]ž je e
  kv[ě]ten je e
  p[ě]šky je e
  sv[ě]tlo je e
  zp[ě]v je e
  b[ě]žet je e
  sm[ě]lý ně e
  p[ě]st je e
  v[ě]tev je e
  z[e]mě ě je
  st[e]jný ě je
`;

/**
 * Sentences for words that sound like others, and for whoever knows the words alone. Behind the line: the
 * word of the rhyme that explains the y, or the prefix.
 */
export const SENTENCES = {
  b: `
    V lese b[y]dlí starý jezevec. | bydlit
    Sova b[y]la celou noc na lovu. | být
    Hodiny na věži b[i]ly půlnoc.
    Chci b[ý]t strážcem lesa. | být
    V domě u rybníka jsou tři b[y]ty. | byt
    Rozb[i]tá lucerna už nesvítí.
    V ob[ý]vacím pokoji hoří svíčka. | obyvatel
    Na louce se pase kob[y]la s hříbětem. | kobyla
    Po povodni zb[y]l jen jeden most. | být
    Na poli už zraje ob[i]lí.
    Kovář b[i]je kladivem do železa.
    Tohle není ob[y]čejná lucerna. | obyčej
    Babička suší b[y]linky na půdě. | bylina
    Rytíři dob[y]li hrad. | být
    Zvon b[i]l na poplach.
    Kdo vyhrál tu b[i]tvu?`,
  l: `
    Sl[y]šíš, jak houká sova? | slyšet
    Starý ml[ý]n stojí u potoka. | mlýn
    Nad lesem se bl[ý]ská. | blýskat
    Kočka l[í]že mléko z misky.
    V zimě jezdíme na l[y]žích. | lyže
    Čas na hlídce pl[y]ne rychle. | plynout
    Nepl[ý]tvej vodou! | plýtvat
    U cesty stojí stará l[í]pa.
    Ml[y]nář nese pytel mouky. | mlýn
    Po poli běží rezavá l[i]ška.
    Čáp pol[y]ká rybu. | polykat
    Na zdi se vyhřívá l[í]ný kocour.
    Pod postelí leží pl[y]šový medvěd. | plyš
    Dědeček má l[y]sou hlavu. | lysý
    Bl[í]zko mostu bydlí vodník.`,
  m: `
    Pod skříní sedí malá m[y]š. | myš
    Musíš si m[ý]t ruce. | mýt
    Zítra budeme m[í]t prázdniny.
    Do lesa půjdeme jen m[y] dva. | my
    Podej m[i] tu svíčku.
    Sova dlouho přem[ý]šlela. | myslit
    Na noc zam[y]káme dveře. | zamykat
    Po dešti vylezl hlem[ý]žď. | hlemýžď
    Nad loukou létá hm[y]z. | hmyz
    Kdo se zm[ý]lil, začne znovu. | mýlit
    Vítr nese chm[ý]ří z pampelišek. | chmýří
    Na stole je m[í]sa s ovocem.
    Kolik m[i]nut zbývá do půlnoci?
    Ježek hledá m[í]sto na spaní.
    Kluci hledají ztracený m[í]č.
    Vedle zrcadla leží m[ý]dlo. | mýt`,
  p: `
    Netop[ý]r visí hlavou dolů. | netopýr
    Kůň hrabe kop[y]tem. | kopyto
    Mlynář zavázal p[y]tel. | pytel
    Páv je p[y]šný na svůj ocas. | pýcha
    Včela sbírá p[y]l z květů. | pyl
    Kluk p[i]l horké mléko.
    Hvězdy se třp[y]tí nad lesem. | třpytit
    Kdo v noci klop[ý]tl o kořen? | klopýtat
    Pod kamenem spí slep[ý]š. | slepýš
    Slep[í]š mi ten roztržený papír?
    Kůň má měkké p[y]sky. | pysk
    U řeky je jemný p[í]sek.
    Na dopise je krásné p[í]smo.
    Kos ráno zp[í]vá na střeše.`,
  s: `
    Král měl tři s[y]ny. | syn
    Myš si odnesla kousek s[ý]ra. | sýr
    Za oknem zpívá s[ý]kora. | sýkora
    Venku je s[y]chravé počasí. | sychravý
    Po obědě jsme s[y]tí. | sytý
    Rybář hodil do vody s[í]ť.
    Had s[y]čí v trávě. | syčet
    Pekař s[y]pe cukr na koláče. | sypat
    Maso na ohni je ještě s[y]rové. | syrový
    Obr měl velkou s[í]lu.
    Na střeše houká s[ý]ček. | sýček
    Na poli pobíhá s[y]sel. | sysel
    V pros[i]nci napadl sníh.
    Můžu tě pros[i]t o pomoc?
    Holubi nos[i]li dopisy.`,
  v: `
    V lese houká v[ý]r. | výr
    Loďku stáhl pod hladinu v[í]r.
    Vlci v noci v[y]jí. | výt
    Děti v[i]jí věnce z květin.
    Věž je velmi v[y]soká. | vysoký
    V řece žije v[y]dra. | vydra
    Kráva žv[ý]ká trávu. | žvýkat
    Na věšáku v[i]sí kabát.
    Půjdete s námi i v[y]? | vy
    Na v[ý]letě jsme viděli hrad. | vý-
    Oči si zv[y]kly na tmu. | zvykat
    Zahradník v[y]sel mrkev a hrách. | vy-
    Na háku v[i]sel starý klobouk.
    Děti v[ý]skaly radostí. | výskat
    Zv[í]řata chodí pít k potoku.
    Nad střechami fouká v[í]tr.
    Kdo ztropil ten pov[y]k? | povyk`,
  z: `
    Slunce vyjde brz[y] ráno. | brzy
    Pes má dlouhý jaz[y]k. | jazyk
    Jak se naz[ý]vá tahle hvězda? | nazývat
    Z lesa se oz[ý]vá sova. | nazývat
    Z[í]tra bude úplněk.
    Unavený kocour z[í]vá.
    V z[i]mě ježek spí.
    Mez[i] stromy svítí okno chalupy.`,
  /** The rule follows from the letter and its neighbours. */
  letters: `
    V potoce plavou r[y]by.
    Z komína stoupá d[ý]m.
    Pavouk ch[y]tá mouchy.
    Na zahradě roste d[ý]ně.
    V lese je úplné t[i]cho.
    V kolébce spí d[í]tě.
    U stolu stojí ž[i]dle.
    Kocour č[í]há na myš.
    Sova má v dutině hn[í]zdo.
    U řeky stojí malý d[ů]m.
    Polévce chybí s[ů]l.
    K[ů]ň pije z potoka.
    Dnes nemáme žádný [ú]kol.
    Krtek leze dol[ů] do nory.
    Za světlem letí m[ů]ra.
    Ježek se vrací dom[ů].
    V noci bude [ú]plněk.
    Mezi mraky je [ú]zký srpek měsíce.
    Na kopci stojí starý hra[d].
    Po rybníku pluje lo[ď].
    V noci udeřil mrá[z].
    Na rybníku je tenký le[d].
    Le[t] balonem trval hodinu.
    Na střechách leží sní[h].
    Babičku bolí zu[b].
    Na římse sedí holu[b].
    Pekař peče chlé[b].
    Med je sla[d]ký.
    Pod stolem spí pe[s].
    Ten batoh je hodně tě[ž]ký.
    V noci svítí hv[ě]zdy.
    Nad lesem vyšel m[ě]síc.
    D[ě]ti už spí.
    N[ě]kdo klepe na dveře.
    Kotě má m[ě]kký kožíšek.`,
};

/**
 * Word families: the word, its relatives, words that only look alike, words that only belong to the same
 * place. Only clear cases: no pair about which books disagree (svět and světlo, okno and oko), and no word that
 * asks for a family with a second meaning ("let" is also "pět let", and then "letos" belongs to it).
 */
export const FAMILIES = `
  les | [les]ní [les]ník [les]ík pra[les] | leskne losos lesklý | strom houba jelen srna
  voda | [vod]ník [vod]ní [vod]ička [vod]opád pod[vod]ní | vodit závod důvod | řeka mokrý pít déšť
  ryba | [ryb]ář [ryb]ník [ryb]ička [ryb]í [ryb]ařit | rybíz rychlý | kapr udice potok
  noc | [noč]ní půl[noc] [noc]leh | nos nosič noty | tma měsíc spát hvězda
  hora | [hor]ský [hor]olezec po[hoř]í | hořet hořký horký | kopec skála vrchol
  zub | [zub]ař [zub]ní [zoub]ek [zub]atý | zubr zobat | pusa jazyk kartáček
  myš | [myš]ák [myš]ka [myš]ička | myslet myslivec | krysa sýr kočka
  letět | [let]adlo [let]ec [let]iště od[let] při[let]ět | léto letos letní | pták křídlo vítr
  zima | [zim]ní [zim]oviště za[zim]ovat | zinek zívat | sníh led kabát
  dům | [dom]ek [dom]ácí [dom]ov [dom]eček | domino důl | střecha okno stavět
  hvězda | [hvězd]ář [hvězd]ný [hvězd]ička sou[hvězd]í | hvízdat hnízdo | měsíc nebe zářit
  mráz | [mraz]ivý z[mrz]lina [mrz]nout [mraz]ík | mrak mravenec mrkev | led zima vločka
  sníh | [sněh]ulák [sněž]it [sněž]ný | snídaně sníst snaha | zima vločka lyže
  slovo | [slov]ník [slov]ní [slov]íčko | slon sloup slavík | věta písmeno mluvit
  kniha | [knih]ovna [kníž]ka [knih]ovník | kníže knír knoflík | číst strana papír
  psát | [pís]mo [pís]meno do[pis] pod[pis] zá[pis] [ps]aní | písek píseň pískat | tužka sešit číst
  malovat | [mal]íř [mal]ba na[mal]ovat | malý malina | barva štětec obraz kreslit
  plavat | [plav]ec [plav]ky [plav]čík za[plav]at | plakat plamen | voda bazén loď
  škola | [škol]ní [škol]ák [škol]ník [škol]ka | škoda skála | učitel třída žák
  pero | [peř]í [pír]ko o[peř]ený [peř]ina | perla perník | pták křídlo husa
  kámen | [kamen]í [kamen]ný [kamen]ík [kamín]ek | kamarád komín kamera | skála písek tvrdý
  strom | [strom]ek [strom]ový [strom]eček | strop stroj | větev kořen list
  kůň | [koň]ský [kon]íček [kon]ík | konec konev končit | sedlo podkova stáj
  ucho | [uš]ák [uš]atý ná[uš]nice [ouš]ko | ušít uhlí | hlava slyšet nos
  ruka | [ruk]áv [ruk]avice [ruč]ní [ruč]ník | růže rušit | prst loket dlaň
  noha | [nož]ka [noh]avice pod[nož]ka sto[nož]ka | nožík nos | koleno bota chodit
  řeka | [říč]ní [řeč]iště [říč]ka | řeč řečník říkat | voda most proud
  slunce | [slun]eční [slun]íčko [slun]it | sluch slušný | den teplo nebe
  zahrada | [zahrad]ník [zahrad]ní [zahrád]ka | zahrát záhada | květina plot tráva
  med | [med]ový [med]ovník [med]ovina | medaile měď | včela úl sladký
  hlava | [hlav]ička [hlav]ní [hlav]atý | hlad hlas hladký | vlasy čelo klobouk
  strach | [straš]it [straš]ný [straš]idlo [straš]ák | strana strakatý | tma utíkat odvaha
  pes | [ps]í [pejs]ek [ps]ík | pestrý pěst | kočka bouda štěkat
  včela | [včel]ař [včel]í [včel]ka [včel]ín | včera včas | med úl květ
  zpívat | [zpěv]ák [zpěv] [zpěv]ník za[zpív]at | zpátky zpráva | kytara hudba nota
`;

/** word > the opposite > two others that are not. */
export const OPPOSITES = `
  tichý > hlučný > klidný pomalý
  hlučný > tichý > hlasitý rychlý
  mokrý > suchý > studený vlhký
  suchý > mokrý > tvrdý teplý
  otevřít > zavřít > odemknout vejít
  zavřít > otevřít > zamknout schovat
  začátek > konec > úvod cesta
  konec > začátek > závěr cíl
  den > noc > ráno týden
  světlo > tma > lampa svíčka
  nahoře > dole > vysoko venku
  daleko > blízko > dlouho široko
  brzy > pozdě > hned rychle
  vesele > smutně > hlasitě rychle
  těžký > lehký > velký tvrdý
  měkký > tvrdý > hebký jemný
  čistý > špinavý > umytý nový
  plný > prázdný > celý široký
  nový > starý > čistý hezký
  mladý > starý > malý čilý
  silný > slabý > velký statečný
  dlouhý > krátký > vysoký rovný
  široký > úzký > dlouhý velký
  hluboký > mělký > čistý studený
  ostrý > tupý > špičatý tvrdý
  drahý > levný > vzácný velký
  zdravý > nemocný > silný veselý
  pravda > lež > slovo důkaz
  přítel > nepřítel > kamarád soused
  vyhrát > prohrát > zvítězit hrát
  přijít > odejít > dorazit čekat
  koupit > prodat > zaplatit vybrat
  najít > ztratit > hledat vidět
  stoupat > klesat > letět lézt
  léto > zima > podzim teplo
  sever > jih > východ mapa
  vpředu > vzadu > vedle uvnitř
  venku > uvnitř > vedle daleko
  štíhlý > tlustý > vysoký pružný
  hladový > sytý > žíznivý unavený
  pomalu > rychle > tiše opatrně
  všechno > nic > něco mnoho
  všude > nikde > někde venku
  nikdy > vždycky > občas zřídka
  líný > pilný > unavený pomalý
  přidat > ubrat > dostat nalít
  rozsvítit > zhasnout > zapálit svítit
  radost > smutek > úsměv odvaha
`;

/** word > the same > two others that are not. */
export const SAME = `
  chlapec > hoch > dívka muž
  dívka > děvče > chlapec teta
  statečný > odvážný > opatrný silný
  rychlý > hbitý > pomalý hlasitý
  smutný > nešťastný > veselý unavený
  veselý > radostný > smutný hlasitý
  začít > zahájit > skončit hledat
  začátek > počátek > konec cesta
  mluvit > hovořit > mlčet slyšet
  dům > stavení > ulice zahrada
  utíkat > prchat > stát číhat
  hledat > pátrat > najít ztratit
  malý > drobný > velký úzký
  obrovský > ohromný > malý krásný
  hezký > pěkný > ošklivý nový
  chytrý > bystrý > hloupý silný
  ošklivý > škaredý > pěkný starý
  křičet > řvát > šeptat zpívat
  chyba > omyl > úkol otázka
  kamarád > přítel > soused bratr
  lékař > doktor > učitel pacient
  maminka > matka > babička teta
  tatínek > otec > strýc děda
  jídlo > pokrm > pití talíř
  nemocný > churavý > zdravý líný
  pomalý > loudavý > rychlý krátký
  pilný > snaživý > líný chytrý
  tma > temnota > světlo stín
  náhle > najednou > pomalu občas
  spěchat > pospíchat > čekat chodit
  obr > velikán > trpaslík král
  dárek > dar > obal svátek
  povídat > vyprávět > mlčet číst
  neznámý > cizí > známý slavný
  moudrý > rozumný > hloupý starý
  hluk > rámus > ticho hudba
  loď > koráb > voda vlak
`;

/**
 * A general word, what is caught in a swarm ("Chytej ptáky"), the same in English, what belongs under it,
 * and what only seems to. A star: these are parts or members, so the first word is not a general word.
 * At the end: words of other groups that belong here as well, or could be meant like that (a horse in the gym is
 * „nářadí“, the sun „září“). They are never a wrong answer in this group.
 */
export const GROUPS = `
  hmyz | hmyz | insects | komár včela mravenec motýl brouk moucha čmelák | pavouk žížala
  pták | ptáky | birds | sova čáp vrabec kos sýkora vlaštovka datel | netopýr motýl
  strom | stromy | trees | dub lípa buk smrk borovice bříza javor | keř tráva | hruška švestka třešeň
  ovoce | ovoce | fruit | jablko hruška švestka jahoda třešeň malina | mrkev cibule
  zelenina | zeleninu | vegetables | mrkev okurka květák cibule zelí kedlubna | jahoda houba
  nářadí | nářadí | tools | kladivo pila kleště sekera šroubovák lopata | hřebík dřevo | kůň
  nábytek | nábytek | furniture | stůl židle skříň postel lavice křeslo | dveře okno
  oblečení | oblečení | clothes | kabát sukně svetr kalhoty košile bunda | deštník skříň
  nádobí | nádobí | dishes | talíř hrnek hrnec miska konvice sklenice | stůl polévka
  savec | savce | mammals | netopýr ježek vydra myš liška kůň krtek | sova žába
  květina | květiny | flowers | růže tulipán sněženka kopretina fialka narcis | dub mech
  *počasí | slova o počasí | words about the weather | déšť bouřka mlha sníh vítr mráz | kámen lampa | září
  *rodina | členy rodiny | family members | teta strýc babička bratr sestra dědeček | soused učitel
  *tělo | části těla | parts of the body | ruka koleno ucho nos hlava loket | čepice bota
  měsíc | měsíce v roce | months | leden březen květen červenec září listopad | středa podzim
  den | dny v týdnu | days of the week | pondělí úterý středa čtvrtek sobota neděle | leden ráno
`;

/** noun, adjective, verb, adverb with the same root; a dash where there is none that is clear. */
export const ROOTS = `
  rychlost rychlý zrychlit rychle
  ticho tichý utichnout -
  smutek smutný posmutnět smutně
  hluk hlučný hlučet hlučně
  krása krásný zkrásnět krásně
  odvaha odvážný - odvážně
  hlad hladový hladovět hladově
  strach strašný strašit strašně
  hra hravý hrát hravě
  síla silný zesílit silně
  zpěv zpěvavý zpívat zpěvavě
  zima zimní přezimovat -
  let letecký letět letecky
  tma tmavý ztmavnout tmavě
  práce pracovní pracovat -
  radost radostný - radostně
  smích směšný - směšně
  noc noční přenocovat -
  skok skákací skákat -
  chyba chybný chybovat chybně
  vtip vtipný vtipkovat vtipně
  barva barevný obarvit barevně
`;
/** Words of these roots that are asked only beside their relatives: alone they can be adverbs, too („je ticho“, „je mi zima“). */
export const TOGETHER = 'ticho zima';

/** Words by their class, in the basic form or in one that can be nothing else. */
export const KINDS = {
  noun: 'netopýr lucerna kniha měsíc okno sova odvaha křídlo spánek déšť písmeno smích plavec zpěvák radost skok zpěv krása rychlost myšlenka hlava strom ježek',
  adj: 'tichý velký modrý veselý noční starý rychlý měkký lesní chytrý kulatý hladový ostrý líný tmavý sladký zvědavý hluboký statečný mokrý dřevěný tajný',
  pron: 'já ty my on ten náš kdo něco nikdo můj tvůj váš někdo tenhle svůj',
  num: 'tři sedm první pátý sto dvacet čtyři desátý dvakrát osm třetí šest',
  verb: 'letět spát běžet číst hledat kreslit svítit zpívat skočit plavat mluvit bručet zavřít chytat houkat myslet usnout běží svítí houká kreslí chytá',
  adv: 'rychle doma dnes zítra vesele nahoře venku pomalu hlasitě brzy včera daleko tam nikdy často tiše',
  prep: 'na pod nad před za mezi do od přes pro při u k',
  conj: 'a ale protože nebo když aby ani že',
  interj: 'haf bum hurá mňau žbluňk kuku cink fuj bác šplouch',
};

/** The word in brackets, and its class in the sentence. */
export const IN_SENTENCES = `
  Malá [myška] běží domů. | noun
  Po půlnoci nastalo [ticho]. | noun
  Ježek má z bouřky [strach]. | noun
  Ten [let] trval celou noc. | noun
  Nad věží svítí [měsíc]. | noun
  V noci je [hluboké] ticho. | adj
  Na střeše sedí [černý] kocour. | adj
  Pozorovali jsme [noční] oblohu. | adj
  Komár má [dlouhý] sosák. | adj
  To byl [strašný] rámus! | adj
  Kdo zhasl [naši] lucernu? | pron
  Sova [mi] poslala dopis. | pron
  [Někdo] ťuká na okno. | pron
  Půjdu tam s [tebou]. | pron
  [Tři] žáby skočily do vody. | num
  Přišel [první] sníh. | num
  Hodiny odbily [dvanáct]. | num
  Doběhl do cíle jako [pátý]. | num
  Komár mi [bzučí] u ucha. | verb
  Kdo [rozsvítil] hvězdy? | verb
  V trávě něco [šustí]. | verb
  Netopýr umí [létat]. | verb
  Vlnka [rychle] otevřela okno. | adv
  [Včera] pršelo. | adv
  Jiskra svítí [nahoře]. | adv
  Mluv [tiše], sova spí. | adv
  Sova letí [nad] lesem. | prep
  Šiška seděla [mezi] kameny. | prep
  Půjdeme tam [bez] lucerny. | prep
  Zůstaň tady, [protože] prší. | conj
  Venku je tma, [ale] já se nebojím. | conj
  Vezmi si čepici [nebo] šálu. | conj
  [Hurá], jsme doma! | interj
  [Žbluňk], žába skočila do vody. | interj
  A najednou [bum]! | interj
`;

/** Gaps in which another letter makes a word that children know. They are asked only in a sentence. */
export const TWINS = 'b_t m_t m_ p_l p_sk slep_š s_rový s_pat v_r v_t v_ v_skat l_že dol_ dom_ mez_ v_set v_kop pros_t s_r';

/**
 * Gaps into which a quite different letter fits as well: "m_sto" can be místo or město. With i, í, y, ý to
 * choose from that is no question, but in a swarm or among three words it would not be fair. The first ones
 * were found by the second reader, the others with the dictionary.
 */
export const LOOSE = `
  l_pa sl_na hl_dat kl_ště kl_ka l_tr m_lý m_č m_sto m_sa m_řit m_minko m_ska p_rko p_sek p_pat s_rup s_dlo v_dět
  m_ška m_ší m_š sm_k sm_kat zv_k v_let v_hled v_tah v_letět s_n s_ček b_k d_m t_č r_že kr_sa k_vat d_ka
  č_stý ř_dit př_tel j_dlo d_vka n_kdy n_kdo n_c t_ha _terý _raz _loha _cho s_l n_ž v_z st_l k_že m_ra k_ra
  m_dlo v_ně r_ka m_chat v_tat d_ně sl_šet š_ška bud_k h_l dus_t v_šeň v_dra sv_tit mot_l v_no s_lný b_ček nikd_ l_st pol_kat
  zápa_ hla_ chlé_ kra_ sli_ stro_ vů_ pe_ no_ ča_ sní_ hrá_ me_ my_ lo_
`;

/** Other letters that make a word as well, but one that no child would think of. Reviewed by hand. */
export const RARE = `
  obílí plice klič slyna kalých litost myč pívo čepíce slepíce sila syrup vičko viko vino povidat zývat vzit obyvák bílinka
  umívat smýk vybuch kýtka dím týč rima ryč dika řikat dývka uhoř učet uraz nuž stul mura kura kúra hul hlať zup zuv břek mek chud
  neco objed kveten pešky pest blyskat cil křidlo syť smykat sin sír zamýkat vyzívat sliv
`;

/** Words whose class is plain at school, although the dictionary knows a rare word that is written the same. */
export const PLAIN = 'starý lesní tajný tři rychle doma vesele venku daleko tiše na mezi při ale aby smutně krásně barevně';
