---
status: ready-for-agent
---

# Sorrendező kérdéstípus

Forrás: a `/grill-with-docs` beszélgetés (2026-11-24), [GLOSSARY.md](../../GLOSSARY.md) (Sorrendező, Block), [Multiple-choice spec](../multiple-choice/spec.md). A felület és a működés ebből a specből indul ki.

## Problem Statement

A Sorrendező (`ordered`) kérdéstípus félkész. A szerkesztőben már választható, és a mentéskor a backend is elfogadja. Gyakorlás közben viszont a Practice kihagyja ezeket a Questionöket, így a szülő hiába ír ilyen kérdést, a gyerekek nem találkoznak vele. Hiányoznak azok a feladatok, ahol a helyes válaszokat sorrendbe kell tenni, például eseményeket időrendbe vagy egy folyamat lépéseit. A mostani mentési szabály ráadásul elfogad olyan sorrendezőt is, amelynek egyetlen helyes eleme van, vagy amelyben ismétlődnek az elemek. Ezek a kérdések nem értelmezhetők.

## Solution

A Sorrendező játszható Question type lesz, amely a Többválasztásos felületére épül. A Participant látja a kérdést és egy listát a válaszlehetőségekről. A lista zavaró elemeket is tartalmazhat. A Participant sorban rákoppint a helyes elemekre. Minden koppintásnál az elem megkapja a következő sorszámot, és felugrik a lista tetejére, a kiválasztottak sorába. Egy kiválasztott elemre újra koppintva az elem visszamegy az eredeti helyére, a mögötte levő kiválasztottak pedig felzárkóznak. A „Kész” gombra a Block kiértékelődik. Helyes a válasz, ha minden helyes elemet kiválasztott, zavarót egyet sem, és a sorrend is jó. Utána zöld–piros visszajelzés jön, a hibás és a kimaradt elemek mellett a helyes sorszámmal, majd a Block hangja szól.

## User Stories

1. Mint Participant, látni akarom a kérdésszöveget (például „Tedd időrendbe!”), hogy tudjam, mit kell sorba raknom.
2. Mint Participant, egy függőleges gomblistában akarom látni a válaszlehetőségeket, mint a többválasztásosnál, hogy ugyanúgy kezelhessem.
3. Mint Participant, a válaszlehetőségeket véletlen sorrendben akarom látni, hogy ne a megírt sorrendből tudjam a választ.
4. Mint Participant, a kezdő sorrendben a helyes elemek sosem követhetik egymást a helyes sorrendben, hogy ne lehessen fentről lefelé végigkoppintva jól válaszolni.
5. Mint Participant, egy elemre koppintva azt akarom, hogy megkapja a következő sorszámot (1, 2, 3…), és felugorjon a lista tetejére, a kiválasztottak sorába, hogy lássam, mit milyen sorrendben választottam.
6. Mint Participant, a kiválasztott elemeket felül, a kiválasztás sorrendjében akarom látni, a még nem kiválasztottakat alattuk, hogy a lista teteje maga a válaszom legyen.
7. Mint Participant, egy kiválasztott elemre újra koppintva azt akarom, hogy visszamenjen a nem kiválasztottak közé, hogy javíthassak.
8. Mint Participant, egy visszavett elem az eredeti helyére kerüljön vissza a nem kiválasztottak között, hogy a lista alsó része ne keveredjen át minden javításnál.
9. Mint Participant, bármelyik kiválasztott elemet vissza akarom tudni venni, nem csak az utoljára választottat, hogy egy elrontott elemet a középről is kivehessek.
10. Mint Participant, egy elem visszavétele után a mögötte levő kiválasztott elemek sorszáma csökkenjen eggyel, hogy a sorszámok mindig folytonosak legyenek.
11. Mint Participant, a zavaró elemeket ki akarom hagyni, hogy csak a kérdéshez illő elemeket rakjam sorba.
12. Mint Participant, egy „Kész” gombot akarok a láblécben, mint a többválasztásosnál, hogy én döntsem el, mikor kész a válaszom.
13. Mint Participant, a „Kész” gombot bármikor meg akarom tudni nyomni, mert a zavaró elemek miatt a felület nem tudhatja, mikor teljes a válaszom.
14. Mint Participant, a „Kész” után teljes pontot csak akkor akarok kapni, ha minden helyes elemet kiválasztottam, zavarót egyet sem, és a sorrend is jó, hogy a pontozás egyértelmű legyen.
15. Mint Participant, minden más esetben 0 pontot kapjak, részpont nélkül, mint a többi kérdéstípusnál.
16. Mint Participant, kiértékelés után a jó helyen levő helyes elemet zöldnek akarom látni, hogy lássam, mit találtam el.
17. Mint Participant, kiértékelés után a kiválasztott zavaró elemet pirosnak akarom látni, hogy lássam, mi nem tartozott a sorba.
18. Mint Participant, a rossz helyre tett helyes elemet pirosnak akarom látni, mellette a helyes sorszámával, hogy megtanuljam a jó sorrendet.
19. Mint Participant, a kimaradt helyes elemet pirosnak akarom látni, mellette a helyes sorszámával, hogy lássam, mi hiányzott a sorból.
20. Mint Participant, a ki nem választott zavaró elemet halványan akarom látni, hogy lássam, ezt jól hagytam ki, de ne vonja el a figyelmet.
21. Mint Participant, kiértékelés után a koppintás hatástalan legyen, hogy a visszajelzés ne változzon.
22. Mint Participant, ha a „Kész” előtt lejár az idő, a Block hibás legyen, és minden helyes elem piros legyen a helyes sorszámával, mint a többválasztásosnál.
23. Mint Participant, helyes válasz után a jó hangot, hibás után a rossz hangot akarom hallani, hogy tudjam, sikerült-e.
24. Mint Participant, a kérdés megjelenésekor hallani akarom a kérdésszöveget, ha van `speak_text`, hogy olvasás nélkül is értsem.
25. Mint Participant, egy elem kiválasztásakor hallani akarom a szövegét, ha van `speak_answer`, hogy halljam, mit választottam.
26. Mint Participant, egy elem visszavételekor ne szóljon semmi, mint a többválasztásos kijelölés feloldásakor.
27. Mint Participant, a felolvasás gombbal a kérdést bármikor újra meg akarom hallgatni, kiértékelés előtt is.
28. Mint Participant, kiértékelés után csak a Block hangja szóljon, felolvasás ne kövesse, és bekapcsolt auto-advance mellett 2 másodperccel a pontozás után jöjjön a következő Block.
29. Mint Participant, egy Blockban egy sorrendező kérdés legyen, hogy egy kérdés egy kiértékelésnek feleljen meg.
30. Mint Participant, a sorrendező kérdések a többi játszható típussal vegyesen jöjjenek az adott Difficulty-tartományból, hogy a tartomány mindent gyakoroltasson, ami benne van.
31. Mint Participant, egy Practice-ben minden sorrendező kérdés csak egyszer jöjjön.
32. Mint Participant, egy Difficulty-tartomány már egyetlen sorrendező kérdéssel is gyakorolható legyen.
33. Mint Participant, kikapcsolt felolvasásnál (a Beállítások eszközönkénti kapcsolója) a sorrendezőnél se szóljon felolvasás, de a jó és a rossz hang igen.
34. Mint szülő, a szerkesztőben a „Sorrendező” típust választva a sor ugyanazokat a mezőket mutassa, mint a többválasztásosnál: kérdésszöveg, válaszlehetőségek, helyes válaszok, opcionális kiejtés.
35. Mint szülő, a válaszlehetőségeket és a helyes válaszokat `;`-vel elválasztva akarom beírni, mint a többválasztásosnál.
36. Mint szülő, a helyes válaszok mezőnél egy tipp jelezze, hogy helyes sorrendben kell beírni őket, hogy ne felejtsem el, hogy a sorrend számít.
37. Mint szülő, a válaszlehetőségek közé zavaró elemeket is fel akarok venni, amelyek nem kerülnek bele a helyes sorba, hogy a feladat ne csak a sorrendről szóljon.
38. Mint szülő, a mentés hibát adjon, ha 2-nél kevesebb a válaszlehetőség.
39. Mint szülő, a mentés hibát adjon, ha 2-nél kevesebb a helyes válasz, mert egy elemnél nincs mit sorba rakni.
40. Mint szülő, a mentés hibát adjon, ha egy válaszlehetőség kétszer szerepel, mert akkor nem dönthető el, melyik a helyes.
41. Mint szülő, a mentés hibát adjon, ha egy helyes válasz kétszer szerepel.
42. Mint szülő, a mentés hibát adjon, ha egy helyes válasz nincs a válaszlehetőségek között, hogy az elírást észrevegyem.
43. Mint szülő, a hibák a soron jelenjenek meg, magyarul, mint a többi típusnál.
44. Mint szülő, a többválasztásos kérdésekre vonatkozó mentési szabályok ne változzanak, hogy a meglévő Quizek továbbra is menthetők legyenek.
45. Mint szülő, a Quiz-lista típusonkénti kérdésszámai a sorrendezőt is tartalmazzák, hogy az indítóképernyő tudja, egy tartomány gyakorolható-e.

## Implementation Decisions

- **Question type:** a típuskulcs a meglévő `ordered`, a megjelenített neve *Sorrendező*. Bekerül a Practice engine játszható típusai közé. Egy Block 1 Questionből áll, mint a betűzésnél és a többválasztásosnál, így egy Difficulty-tartomány már egyetlen sorrendező kérdéssel is használható. A Glossary **Playable type** bejegyzésébe akkor kerül be, amikor játszható lesz.
- **Adatszerkezet:** nincs sémaváltozás.
  - `text`: a kérdésszöveg.
  - `options`: a felkínált elemek, zavarókkal együtt.
  - `answer`: a helyes elemek helyes sorrendben, mindegyik az `options`-ből.
  - `speak_text`, `speak_answer`, `time`: opcionálisak, ugyanúgy működnek, mint a többválasztásosnál.
- **Mentési szabályok (backend):** a sorrendezőnek saját szabálya lesz, és már nem a többválasztásossal közös szabályt használja.
  - Az `options`-ben legalább 2 nem üres elem kell, ismétlés nélkül.
  - Az `answer`-ben legalább 2 elem kell, ismétlés nélkül.
  - Minden `answer` elem szerepeljen az `options`-ben.
  - Az első hiba a saját mezőjén (`options` vagy `answer`) jelenik meg, magyar üzenettel.
  - A többválasztásos szabálya nem változik.
- **Kezdő sorrend:** a Practice véletlenforrásával kevert. A helyes elemek sosem következhetnek egymás után a helyes sorrendjükben. Ezt a keverés determinisztikusan biztosítja, a többválasztásos „sosem a megírt sorrend” mintájára. A zavaró elemek a helyes elemek közé is kerülhetnek.
- **Kiválasztás és visszavétel:**
  - Egy nem kiválasztott elemre koppintva az elem a kiválasztottak sorának végére kerül, a következő sorszámmal.
  - Egy kiválasztott elemre koppintva az elem kikerül a sorból, a mögötte levők sorszáma eggyel csökken. Az elem a nem kiválasztottak között az eredeti helyén jelenik meg újra.
  - Bármelyik kiválasztott elem visszavehető. Kiértékelés után a koppintás hatástalan.
- **Practice modul:**
  - A meglévő műveleteket használja: `toggle` a kiválasztásra és a visszavételre (az elem megjelenített indexével), `close` a „Kész”-re.
  - A futó pillanatkép kap egy sorrendező nézetet: a kérdésszöveget, a kiválasztottakat sorrendben (sorszámmal), majd a nem kiválasztottakat az eredeti kevert sorrendjükben.
  - Kiértékelés után minden elemnél megjelenik a jelölés (`right`/`wrong`), a helyes elemeknél a helyes sorszám, ha az eltér, és a halványítás a ki nem választott zavaró elemeken.
  - A színek és feliratok a képernyőben maradnak. Az engine továbbra sem függ a felülettől.
- **Pontozás:**
  - 100%, ha a kiválasztottak sora pontosan megegyezik az `answer`-rel (ugyanazok az elemek, ugyanabban a sorrendben); minden más 0%.
  - Egy próbálkozás van.
  - Lejárt időnél a Block hibás, és minden helyes elem `wrong` jelölést kap a helyes sorszámmal, mint a többválasztásosnál.
- **Visszajelzés-szabályok (kiértékelés után):**
  - **Zöld:** kiválasztott helyes elem a jó sorszámon.
  - **Piros:** kiválasztott zavaró elem.
  - **Piros, helyes sorszámmal:** kiválasztott helyes elem rossz sorszámon, és ki nem választott helyes elem.
  - **Halvány:** ki nem választott zavaró elem.
- **Felolvasás:** a többválasztásos szabálya érvényes.
  - Megjelenéskor a kérdés szól, ha van `speak_text`.
  - Kiválasztáskor az elem szól, ha van `speak_answer`. Visszavételkor csend van.
  - A `readAloud` bármikor újraolvassa a kérdést.
  - Kiértékeléskor `stop`, majd a Block hangja szól, felolvasás nem követi. Az auto-advance 2 másodperce a pontozástól számít.
  - Az eszközönkénti felolvasás kapcsolót a hang-adapter érvényesíti, ehhez nem kell változtatás.
- **Kiválasztás a Practice-be:** a sorrendező Questionök ugyanúgy kerülnek a Practice-be, mint bármely más játszható típus.
- **Quiz-összesítők:** a típusonkénti darabszámok már most is minden típust számolnak. Ellenőrizni kell, hogy az `ordered` megjelenik bennük, és az indítóképernyő egy sorrendezővel is gyakorolhatónak tekinti a tartományt.
- **Szerkesztő:**
  - A „Sorrendező” sor mezői ugyanazok, mint a többválasztásosnál.
  - A helyes válaszok mezőnél egy tipp áll: „helyes sorrendben”.
  - A szerveroldali hibák a soron jelennek meg.
- **Képernyő:**
  - A többválasztásos elrendezése az alap: kérdésszöveg, függőleges gomblista görgetéssel, „Kész” a láblécben.
  - A kiválasztott elemek felül állnak, sorszám-jelvénnyel.
  - Kiértékelés után a helyes sorszám a hibás és a kimaradt helyes elemek mellett jelenik meg.

## Testing Decisions

- Jó teszt a nyilvános interfészen keresztül hajtja a rendszert, és azt ellenőrzi, amit egy Participant vagy a szülő észrevenne: a megjelenített állapotot, a pontszámot, a hangok és felolvasások sorrendjét, azt, hogy mi mentődik és mi utasítódik el. A belső működést soha nem ellenőrzi.
- **Practice modul (`createPractice`)** a fő tesztelési pont, a meglévő Practice-tesztek mintájára, a többválasztásos tesztek párjaként. Memóriabeli data porttal, rögzítő audio porttal, vezérelt órával és véletlenforrással fut. Lefedi:
  - a kiválasztást, a sorszámokat és a kiválasztottak sorát;
  - a visszavételt középről (felzárkózás, az eredeti helyre kerülés);
  - a „Kész” pontozását: jó sorrend, rossz sorrend, kiválasztott zavaró, kimaradt helyes elem, üres válasz;
  - a visszajelzést: jelölések, helyes sorszámok, halványítás;
  - a lejárt időt;
  - a kezdő keverést, amely sosem adja ki a helyes sorrendet;
  - a felolvasásokat: megjelenéskor, kiválasztáskor, visszavételkor csend, `readAloud`, kiértékelés után csak a Block hangja;
  - az auto-advance 2 másodpercét;
  - a Blockonként egy kérdést, a más típusokkal való keveredést és a tartomány gyakorolhatóságát egy sorrendezővel.
- **Backend HTTP API**, a meglévő Quiz API tesztek mintájára.
  - Egy érvényes, zavaró elemeket tartalmazó sorrendező Quiz mentődik.
  - Minden elutasítás a saját mezőjét és üzenetét adja vissza: 2-nél kevesebb opció, 2-nél kevesebb helyes válasz, ismétlődő opció, ismétlődő helyes válasz, helyes válasz nincs az opciók között.
  - Egy egyelemű `answer`-ű többválasztásos továbbra is mentődik.
  - A Quiz-összesítők számolják az `ordered`-et.
- **Kézi ellenőrzés:** a telefonos elrendezés (sorszám-jelvény, felugrás, hosszú elemek tördelése), valamint a szerkesztő típusválasztója és tippje.

## Out of Scope

- Húzással (drag & drop) történő átrendezés: a sorrendet csak koppintással lehet felépíteni.
- Részpontozás (például a jó helyen levő elemek aránya).
- Képes vagy multimédia elemek: csak szöveg.
- A megjelenítés részletei (méretek, színek, animáció): kézi ellenőrzés.

## Further Notes

- A sorrendező a többválasztásos kiterjesztése. Ugyanúgy kiválaszt elemeket egy zavarókat is tartalmazó listából, és a „Kész” zárja le. A különbség az, hogy a kiválasztás sorrendje is számít, és a kiválasztott elemek a sorrendjükkel együtt felülre kerülnek.
- Már van egy sorrendező kérdés a „history” tantárgy 3. szintjén: „Tedd időrendbe a helyes válaszokat!”, egy zavaró elemmel. Ez megfelel az új mentési szabályoknak, és ez lesz az első, ami játszható lesz.
