"""Who tried for the parts of World 2: the lines they read, and the candidates with the styles they were asked to act.

    python tools\\audio\\audition.py --part nimrod

Before that, all 231 voices of the service that speak more than their own language had read two lines full of ř, ě and long vowels. Those
who did that well are here, each where age and temper might fit. The winners, and what was made of them, are in cast_post.py.
"""

FAMILIES = {
    "OMNI": "DragonHDOmniLatestNeural", "OMNI2": "DragonHDOmniV2Neural", "MAI": "MAI-Voice-2.1", "HD": "DragonHDLatestNeural", "HD3": "DragonHDV3Neural",
    "DRAGON": "DragonLatestNeural",
}


def part(lines: tuple[str, ...], *candidates: str) -> dict:
    """A candidate is `voice:FAMILY style style ...`; without a family it is the full name of an older voice, which does not act."""
    voices = []
    for candidate in candidates:
        name, *styles = candidate.split()
        voice, _, family = name.partition(":")
        voices.append((f"{voice}:{FAMILIES[family]}" if family else voice, styles or [None]))
    return {"lines": list(lines), "voices": voices}


PARTS_POST = {
    "razitko": part(
        (
            "Dobré ráno, listonoško! Přes louku rovnou za nosem. Oříšky ti ukážou cestu.",
            "Tahle váha čeká na jedno číslo. Klidně si ho spočítej na papíře. Pak ho napiš.",
            "Zlatá medaile! Počkej, musím si otřít brýle.",
        ),
        "en-AU-William:OMNI2 calm serious reassuring", "en-GB-Harry:MAI narrator audiobook", "ru-RU-Lev:MAI reflective friendlycheerful",
        "cs-CZ-Grant:MAI audiobook narrator", "pt-BR-Rafael:MAI happy softvoice", "hu-HU-Levente:MAI", "es-MX-JorgeMultilingualNeural",
        "fr-FR-LucienMultilingualNeural", "ur-PK-Ghalib:DRAGON", "en-US-Davis:OMNI calm serious", "zh-HK-WanLung:OMNI2 calm reassuring",
    ),
    "krikla": part(
        (
            "Já jsem Křikla! Poletím s tebou a všechno ti povím! Úplně všechno!",
            "Ticho! Lovci! Kam jim svítí oči, tam tě uvidí! Schovej se do listí!",
            "Tajná dutina! O té nevěděl nikdo! Ani já! A já vím všechno!",
        ),
        "en-US-Phoebe:OMNI excited happy fast", "zh-HK-HiuMaan:OMNI2 excited happy", "en-AU-Isla:MAI excited joyful",
        "en-US-Olivia:MAI excited joyful", "en-GB-Emily:MAI excited joyful", "ko-KR-Haena:MAI excited joyful", "hi-IN-Kavya:MAI excited joyful",
        "de-DE-Mia:MAI excited joyful", "zh-CN-Xiaoyou:DRAGON", "ro-RO-Elena:MAI", "ro-RO-Ioana:MAI", "hu-HU-Reka:MAI",
    ),
    "vlocka": part(
        (
            "Dobrý den! Nesu vám dopis. Letěla jsem s ním přes celé údolí.",
            "U nás na Sibiři je sníh až po střechu! Tady je tak hezky!",
        ),
        "ko-KR-Haena:MAI happy hopeful", "ro-RO-Elena:MAI", "en-AU-Isla:MAI happy softvoice", "zh-CN-Xiaoyou:DRAGON", "en-GB-Emily:MAI happy joyful",
        "en-US-Olivia:MAI happy hopeful", "ro-RO-Ioana:MAI",
    ),
    "babicka": part(
        (
            "Zlatíčko moje! Píšu ti ocáskem, tlapky mám v palčácích. U nás je minus čtyřicet, takže docela hezky.",
            "Až uvidíš zelené světlo, zamávej mu. Já mu mávám taky. Je to totiž pořád to samé nebe.",
        ),
        "en-US-Iris:MAI", "ru-RU-Masha:MAI friendlycheerful", "fr-FR-Soleil:MAI happy softvoice", "en-US-Dana:OMNI calm sympathetic",
    ),
    "zrzka": part(
        (
            "Takže ty jsi ta nová. Já jsem Zrzka. Běhám rychleji. Jen abys věděla.",
            "Kdo bude první, vyhrává! Tři, dva, jedna… já už běžím!",
            "Cože? Ty jsi v cíli dřív? To chce odvetu!",
        ),
        "en-US-Olivia:MAI determined joyful", "en-US-Phoebe:OMNI confident sarcastic joking", "de-DE-Mia:MAI determined joyful",
        "pt-BR-Luana:MAI determined excited", "en-US-Blushzephyr:OMNI confident sarcastic", "hi-IN-Kavya:MAI determined joyful",
        "es-MX-Valeria:MAI determined joyful", "en-US-Serena:OMNI2 confident sarcastic", "zh-HK-HiuMaan:OMNI2 confident joking",
    ),
    "nimrod": part(
        (
            "Chá! Největší lovec světa! A teď se otočím a… jejda!",
            "Klobouk v pořádku. Péro v pořádku. Lovec v pořádku.",
            "Kdepak se schovává? Já na jejím místě bych byl… támhle!",
        ),
        "de-DE-Klaus:MAI determined excited shouting happy joyful", "it-IT-Luca:MAI determined excited shouting happy",
        "fr-FR-Marc:MAI determined excited shouting", "en-US-Brian:OMNI2 proud defiant", "en-US-Caleb:OMNI proud defiant shouting excited",
        "ru-RU-Lev:MAI adventurous excited friendlycheerful", "en-US-Jasper:MAI", "hi-IN-Dhruv:MAI determined excited",
        "zh-CN-Wei:MAI excited joyful", "es-MX-Alejo:MAI determined excited", "fr-FR-LucienMultilingualNeural",
    ),
    "pytlik": part(
        (
            "To bude svačina, pane Nimrode. Mám tu chleba s tvarůžkem.",
            "Promiňte! Já nechtěl! Pan Nimrod říkal, že musím.",
            "Já se nebojím. Jen se dívám, jestli je se čeho bát.",
        ),
        "th-TH-Nattapong:MAI caringempathy saddisappointed curious", "en-US-Ethan:MAI embarrassed fearful hopeful",
        "pt-BR-Caio:MAI embarrassed fearful hopeful", "th-TH-Krit:MAI caringempathy curious", "it-IT-Luca:MAI embarrassed fearful",
        "ro-RO-Andrei:MAI", "ko-KR-Junho:MAI embarrassed softvoice", "zh-CN-Yunqi:OMNI shy anxious", "pt-BR-Pedro:MAI embarrassed hopeful",
        "en-US-Brian:OMNI shy anxious", "hi-IN-Arjun:MAI embarrassed fearful", "es-MX-Alejo:MAI embarrassed fearful", "pt-PT-Rui:MAI embarrassed",
        "en-US-Jasper:MAI",
    ),
    "kuna": part(
        (
            "Tak tohle je ta poletuška. Hezky voníš. Jako oběd.",
            "Já se usmívám. Takhle já se usmívám.",
        ),
        "en-US-Iris:MAI", "en-AU-Cyanspark:OMNI sarcastic secretive", "fr-FR-Soleil:MAI softvoice whispering", "it-IT-Rosa:MAI softvoice happy",
        "zh-CN-Mei:MAI softvoice whispering", "ru-RU-Masha:MAI reflective curious", "en-US-Serena:OMNI2 sarcastic secretive",
    ),
    "jezek": part(
        (
            "Dopis? Pro mě? Objal bych tě, ale s bodlinami to nejde.",
            "Uááá… Dopis? Přečtu si ho na jaře. Dobrou noc.",
            "Děkuju. Já… no. Děkuju. Víc ti toho neřeknu.",
        ),
        "hu-HU-Levente:MAI", "en-US-Grant:MAI embarrassed happy", "en-GB-Harry:MAI narrator surprised",
        "ru-RU-Lev:MAI caringempathy friendlycheerful", "hi-IN-Dhruv:MAI embarrassed happy", "en-US-Andrew:OMNI shy annoyed",
        "en-US-Davis:OMNI shy annoyed", "zh-CN-Bo:MAI embarrassed happy",
    ),
    "snek": part(
        (
            "Jsem šnek Expres. Vyběhl jsem ti naproti. Už v úterý.",
            "Nespěchám. Já prostě letím. Skoro.",
        ),
        "zh-HK-WanLung:OMNI2 proud slow", "en-AU-William:OMNI2 proud slow", "en-US-Adam:OMNI proud slow", "pt-BR-Rafael:MAI softvoice determined",
        "zh-CN-Bo:MAI softvoice determined", "hi-IN-Arjun:MAI happy hopeful", "ur-PK-Ghalib:DRAGON",
    ),
    "mysky": part(
        (
            "My už umíme psát svoje jména! Teda kromě Pepíka. Pepík tužky kouše.",
            "Dopis! Dopis! Já první! Ne, já!",
        ),
        "en-US-Goldenspark:OMNI laughing excited", "en-US-Jelly:OMNI laughing excited", "zh-CN-XiaoshuangMultilingualNeural", "zh-CN-Xiaoyou:DRAGON",
        "zh-CN-Xiaoshuang:DRAGON", "zh-HK-HiuMaan:OMNI2 laughing excited",
    ),
    "strakapoud": part(
        (
            "Ťuk, ťuk. Doktor Strakapoud. Dopis? Výborně. Ten berte třikrát denně.",
            "Vyplázněte jazyk. Děkuji. Další pacient, prosím.",
        ),
        "en-US-Juno:HD", "ko-KR-Junho:MAI determined joyful", "zh-CN-Yunqi:OMNI confident fast", "ro-RO-Radu:MAI", "en-US-Steffan:HD",
        "en-US-Sage:MAI agent educational", "fr-FR-Marc:MAI determined joyful", "hu-HU-Bence:MAI",
    ),
    "vyr": part(
        (
            "Hú! Déšť tomuhle dopisu smyl adresu. Komu asi patří?",
            "Hú. Kde jen mám brýle? Aha. Na čele. Jako vždycky.",
        ),
        "en-GB-Harry:MAI narrator educational", "en-AU-William:OMNI2 confused calm", "pt-BR-Rafael:MAI confused softvoice",
        "zh-CN-Bo:MAI confused softvoice", "en-US-Davis:OMNI confused calm", "en-US-Adam:OMNI confused calm", "en-US-Grant:MAI confused narrator",
    ),
    "bobr": part(
        (
            "Inženýr Hráz. Ta voda tu být má. Přesně tak jsem to spočítal.",
            "Já chyby nedělám. Já dělám úpravy projektu.",
        ),
        "ur-PK-Ghalib:DRAGON", "fr-FR-LucienMultilingualNeural", "es-MX-JorgeMultilingualNeural", "en-US-Caleb:OMNI confident serious",
        "ar-SA-Rashid:HD3", "zh-HK-WanLung:OMNI2 confident serious", "en-US-Grant:MAI determined agent", "en-US-Colin:HD3", "ja-JP-Masaru:HD",
    ),
    "rosnicka": part(
        (
            "Kvá! Zítra zataženo, večer déšť. A dnes přišla pošta!",
            "Kvá! Hlásím oblačno, místy žížaly. Vítr mírný až čerstvý.",
        ),
        "en-US-Serena:OMNI2 optimistic confident", "en-US-Aria:HD", "en-GB-Emily:MAI agent joyful", "zh-CN-Mei:MAI joyful excited", "en-US-Jenny:HD",
        "cs-CZ-Harper:MAI agent narrator", "cs-CZ-VlastaNeural", "en-US-Iris:MAI",
    ),
    "vydra": part(
        (
            "Jupí! Klouzačka! Kdo bude dole první, dostane rybu!",
            "Hoď mi ten dopis! Chytím ho ve vzduchu! Mám!",
        ),
        "it-IT-Rosa:MAI excited joyful", "pt-BR-Luana:MAI excited joyful happy", "ru-RU-Masha:MAI excited adventurous", "hu-HU-Lilla:MAI",
        "de-DE-Mia:MAI excited joyful happy", "es-MX-Valeria:MAI excited joyful happy", "tr-TR-Elif:MAI excited adventurous",
        "en-US-Emma:OMNI excited laughing", "hi-IN-Kavya:MAI happy joyful", "en-US-Olivia:MAI happy", "fr-FR-Soleil:MAI happy",
        "zh-CN-Mei:MAI happy",
    ),
    "pekarka": part(
        (
            "Pojď sem, holka zlatá! Rohlíky jsou ještě teplé! Vezmi si dva, nebo rovnou šest!",
            "Kdo nejí, ten nelétá! Tady máš koláč na cestu!",
        ),
        "en-US-Emma:OMNI happy excited shouting", "fr-FR-Soleil:MAI joyful excited shouting", "it-IT-Rosa:MAI joyful shouting",
        "es-ES-ArabellaMultilingualNeural", "de-DE-SeraphinaMultilingualNeural", "ru-RU-Masha:MAI friendlycheerful excited",
        "hi-IN-Priya:MAI joyful shouting", "en-US-Harper:MAI joyful shouting",
    ),
    "kvetinarka": part(
        (
            "Ten dopis voní po levanduli. Dám ho do vázy, ať mi vykvete.",
            "Květiny taky píšou dopisy. Jenom hrozně pomalu.",
        ),
        "en-US-Dana:OMNI calm sympathetic", "ko-KR-Haena:MAI softvoice hopeful", "en-AU-Siennatopaz:OMNI2 calm reassuring",
        "en-AU-Isla:MAI softvoice hopeful", "tr-TR-Elif:MAI nostalgic reflective", "zh-CN-XiaoxiaoMultilingualNeural",
        "zh-CN-Xiaoyue:OMNI calm happy",
    ),
    "kapelnik": part(
        (
            "Raz, dva, tři! Dopis v pravé ruce, taktovka v levé! A všichni najednou!",
            "To není hluk, vážená! To je pochod! A já ho složil!",
        ),
        "it-IT-Luca:MAI excited determined", "fr-FR-Marc:MAI excited shouting", "de-DE-Florian:HD", "it-IT-Giuseppe:HD3", "it-IT-Alessio:HD",
        "pt-BR-Macerio:HD", "zh-CN-Wei:MAI excited joyful", "de-DE-Klaus:MAI excited joyful",
    ),
    "cap": part(
        (
            "Dopis. Dobře. Já taky roznáším. Zásilku na tři a půl kila… a křičí.",
            "Přiletěl jsem z Afriky. Bylo tam teplo. Tady… není.",
        ),
        "en-US-Davis:OMNI serious slow", "en-US-Sage:MAI narrator educational", "hi-IN-Dhruv:MAI determined relieved", "en-US-Jimmie:HD",
        "en-GB-Harry:MAI educational agent", "es-ES-TristanMultilingualNeural", "en-US-Lewis:OMNI serious skeptical",
        "en-US-FableMultilingualNeuralHD",
    ),
    "kominice": part(
        (
            "Ahoj! Nelekej se! Já nejsem černá, já jsem jen hodně pracovitá!",
            "Chceš štěstí? Sáhni si! Jenom potom na nic nesahej!",
        ),
        "hi-IN-Kavya:MAI joyful excited", "pt-BR-Luana:MAI joyful happy", "de-DE-Mia:MAI joyful happy", "es-MX-Valeria:MAI joyful happy",
        "hu-HU-Lilla:MAI", "fr-FR-Soleil:MAI joyful happy", "it-IT-Isabella:HD", "en-US-Blushzephyr:OMNI joking happy",
    ),
    "hvezdar": part(
        (
            "Pst! Vidíš ji? To je kometa! Čekal jsem na ni sedmdesát let!",
            "Támhle ta hvězda… ta mi mrkla! Zapisuju si: mrkla!",
        ),
        "en-US-Adam:OMNI whispering amazed", "en-AU-William:OMNI2 whispering amazed", "en-US-Davis:OMNI whispering amazed",
        "en-US-Grant:MAI whispering excited", "pt-BR-Rafael:MAI softvoice surprised", "fr-FR-Marc:MAI whispering surprised",
        "en-US-Lewis:OMNI whispering amazed", "en-US-Caleb:OMNI whispering amazed", "zh-HK-WanLung:OMNI2 whispering amazed", "hu-HU-Levente:MAI",
        "hi-IN-Arjun:MAI surprised excited", "zh-CN-Bo:MAI whispering surprised", "hi-IN-Dhruv:MAI whispering surprised",
        "de-DE-Klaus:MAI whispering surprised", "es-MX-Alejo:MAI whispering surprised", "en-US-Andrew:OMNI whispering amazed",
        "ru-RU-Lev:MAI curious adventurous",
    ),
    "vypravci": part(
        (
            "Vlak číslo sedm odjíždí v patnáct hodin a čtyři minuty. Ani o vteřinu později.",
            "Pošta přijela včas. To se mi líbí. Zapisuji: tři nula osm a dvanáct vteřin.",
        ),
        "cs-CZ-AntoninNeural", "cs-CZ-Grant:MAI agent customer_call_center", "en-US-Sage:MAI agent", "en-GB-Harry:MAI agent",
        "zh-CN-YunxiaoMultilingualNeural", "en-US-Steffan:HD",
    ),
    "zajic": part(
        (
            "Uf! Dopis? Pro mě? Počkej, běžel jsem sem přes tři kopce! Uf!",
            "Nemám čas! Musím běžet! Děkuju! Ahoj! Vlastně, kam běžím?",
        ),
        "th-TH-Krit:MAI excited adventurous", "pt-BR-Caio:MAI excited fearful", "en-US-Andrew:OMNI panting panicked",
        "zh-CN-Yunqi:OMNI panting panicked", "en-US-Brian:OMNI panting panicked", "en-US-Ethan:MAI excited fearful",
        "es-MX-Alejo:MAI excited fearful", "nl-NL-Sander:MAI excited",
    ),
    "hajny": part(
        (
            "Dobrý den. V lese se nekřičí. V lese se poslouchá. Děkuju za dopis.",
            "Ty stopy tady jsou čerstvé. Dva lovci a jeden malý pes.",
        ),
        "es-MX-JorgeMultilingualNeural", "fr-FR-LucienMultilingualNeural", "en-US-Caleb:OMNI calm serious", "ar-SA-Rashid:HD3",
        "ur-PK-Ghalib:DRAGON", "en-US-BrandonMultilingualNeural", "pt-BR-Rafael:MAI softvoice relieved",
    ),
    "kamzik": part(
        (
            "Nahoru. Potom doleva. Nedívej se dolů. Já se taky nedívám.",
            "Dobrý krok. Pevná tlapa. Půjdeš se mnou.",
        ),
        "tr-TR-Aydin:MAI serious encouraging", "de-DE-Klaus:MAI determined", "ko-KR-Junho:MAI determined", "de-DE-Florian:HD", "hu-HU-Bence:MAI",
        "ko-KR-Hyunsu:HD", "it-IT-Luca:MAI determined",
    ),
    "svist": part(
        (
            "Už je jaro? Ne? Tak mi ten dopis přečti až na jaře.",
            "Já nespím. Já jen odpočívám se zavřenýma očima.",
        ),
        "pt-PT-Rui:MAI softvoice confused", "en-US-Adam:OMNI resigned slow", "th-TH-Nattapong:MAI reflective nostalgic",
        "hi-IN-Arjun:MAI regretful confused", "it-IT-Luca:MAI softvoice regretful", "zh-CN-Yunqi:OMNI slow resigned",
        "en-US-Brian:OMNI slow resigned",
    ),
    "bernardyn": part(
        (
            "Neboj se. Já tě zahřeju. Posaď se ke mně a v klidu dýchej.",
            "Hledal jsem ve sněhu už mnoho lidí. Dopis hledá poprvé mě.",
        ),
        "ur-PK-Ghalib:DRAGON", "en-US-OnyxMultilingualNeuralHD", "es-MX-JorgeMultilingualNeural", "zh-CN-Bo:MAI softvoice relieved",
        "en-US-Grant:MAI softvoice relieved", "zh-HK-WanLung:OMNI2 reassuring calm", "fr-FR-LucienMultilingualNeural",
    ),
    "rys": part(
        (
            "Dobrý večer. Vy jste ta nová listonoška? Nebojte se. Já už jsem večeřel.",
            "Chodím velice tiše. Stál jsem za vámi celou dobu.",
        ),
        "fr-FR-Marc:MAI softvoice whispering", "ru-RU-Lev:MAI reflective caringempathy", "fr-FR-Remy:HD", "pt-BR-Rafael:MAI softvoice",
        "hi-IN-Arjun:MAI happy", "tr-TR-Aydin:MAI reflective serious", "it-IT-Luca:MAI softvoice", "en-GB-OllieMultilingualNeural",
    ),
    "stracena": part(
        (
            "Bú! To je pro mě? Bú! Já umím číst jenom velká písmena!",
            "Bú. Dopis? Položte ho na seno. Až dožvýkám, přečtu si ho.",
        ),
        "es-ES-ArabellaMultilingualNeural", "en-US-Emma:OMNI slow happy", "fr-FR-Soleil:MAI happy surprised",
        "ru-RU-Masha:MAI friendlycheerful curious", "en-US-Harper:MAI happy confused", "en-US-NancyMultilingualNeural", "en-US-Nova:HD",
    ),
}
