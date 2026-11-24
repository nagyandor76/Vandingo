---
status: ready-for-agent
---

# Kérdéstípus-modulok és nézet minden Blocknak

Forrás: `/improve-codebase-architecture` (2026-11-24), 1. és 2. jelölt, majd a grilling ugyanabban a beszélgetésben. Fogalmak: [GLOSSARY.md](../../GLOSSARY.md). Rétegek és szabályok: [docs/practice-modul.md](../../docs/practice-modul.md), [CODING_STANDARDS.md](../../CODING_STANDARDS.md).

## Problem Statement

Egy Question type tudása szét van szórva. Kb. 25 helyen él 7 fájlban, és ezek közül kb. 10 hely csak az `engine.ts`-ben van: Block-méret, előkészítés, felolvasás, lezárhatóság, pontozás, nézet, műveletek. A Sorrendező bevezetése 9 kódfájlt érintett. Az `engine.ts` és a `Practice.tsx` egyenként kb. 700 sor.

A `Block` egy lapos szerkezet csak egyes típusoknál használt, opcionális mezőkkel, ezért a kód tele van `!` kényszerítéssel. A képernyő az igaz–hamis és a szópárosító Blockot, valamint a láblécet a nyers `Block`-ból számolja. Ez sérti a „megjelenítési tény a pillanatképből jön” szabályt.

## Solution

Minden Question type egy module egy közös interface mögött, és az engine csak a közös menetet viszi. A Practice pillanatképe minden típusnak nézetet ad, a képernyő pedig típusonként külön fájlba bomlik, és csak ezt a nézetet olvassa. A Participant számára semmi nem változik.

## User Stories

1. Mint fejlesztő (vagy agent), egy Question type minden szabályát egy fájlban akarom megtalálni, hogy egy típus változtatásához ne kelljen az engine-ben tíz helyet keresni.
2. Mint fejlesztő, új Question type felvételéhez egy új típusmodult, egy új képernyőfájlt és egy sort a közös listában akarok írni, hogy ne kelljen a meglévő típusok `if`-jei közé nyúlni.
3. Mint fejlesztő, egy Question type törléséhez a fájljait és a listabeli sorát akarom törölni, hogy a típus átmenjen a törlési próbán.
4. Mint fejlesztő, azt akarom, hogy a fordító ellenőrizze, hogy egy típus csak a saját Block-mezőihez nyúl, hogy ne kelljen `!` kényszerítés.
5. Mint fejlesztő, azt akarom, hogy a képernyő csak a pillanatkép nézetét olvassa, hogy minden megjelenített tény tesztelhető legyen a Practice modulon keresztül.
6. Mint fejlesztő, a képernyőn egy Question type megjelenítését a saját fájljában akarom látni, hogy a `Practice.tsx` csak a keretet tartalmazza.
7. Mint fejlesztő, a teszteket a Practice modul interface-én keresztül akarom írni minden típusra, hogy egy belső átrendezés ne törje el őket.
8. Mint fejlesztő, a docs/practice-modul.md-ben térképet akarok arról, mi van egy típusmodulban, és hogyan kell új típust felvenni.
9. Mint Participant, a gyakorlás pontosan ugyanúgy működjön, mint eddig: ugyanaz a kiválasztás, keverés, pontozás, hang, felolvasás, időzítés és ugyanaz a mentett Result.

## Implementation Decisions

- **Típusmodulok:** a `practice/types/` alatt típusonként egy fájl van (`trueFalse`, `wordMatching`, `spelling`, `multipleChoice`, `ordered`). Mindegyik ugyanazt a közös `QuestionTypeRules` interface-t valósítja meg, és ez a típus minden tudását hordozza:
  - a Block-méretet;
  - a Block előkészítését (keverés, betűgombok, kevert opciók);
  - a megjelenéskori felolvasást;
  - hogy a felolvasás a kiértékelés utánig vár-e (betűzés);
  - a lezárhatóságot;
  - a pontozást;
  - a nézetet;
  - a Participant műveleteinek hatását.

  A pontos interface-t az implementáló választja meg. Elég kicsi legyen ahhoz, hogy egy új típus csak ezt valósítsa meg.
- **Közös lista:** a `types/index` sorolja fel a típusokat `QuestionType` szerint. Ebből adódnak a játszható típusok, a mai `blockSizes` és `usableTypes` alapja. Az engine csak ezen keresztül fordul a típushoz, a típusnév szerinti elágazás eltűnik az engine-ből.
- **Engine:** csak a közös menetet viszi: kiválasztás (a Practice-be húzás, ismétlés nélkül, a szópárosító szóismétlés-szabálya a típus dolga, ha oda illik), a Blockok sorrendje, a lezárás és pontozás meghívása, a továbblépés. Az idő, a hang és a mentés továbbra is a Practice modulé.
- **Block alakja:** discriminated union `type` szerint. Minden típus Blockja és kérdés-bejegyzése csak a saját mezőit hordozza (pl. betűzés: betűgombok, lerakott betűk; sorrendező: kevert sorrend, kiválasztottak). A közös mezők (kérdések, lezárva, helyesség) mindenkié.
- **Közös segédfájl:** a Többválasztásos és a Sorrendező közös részei egy, csak e két típusmodul által használt, belső fájlba kerülnek: a kijelölés ki-be kapcsolása (`chosen`), a Blockonként egy kérdés, a kérdés felolvasása megjelenéskor és a felolvashatóság. A pontozás, a keverés és a nézet típusonként külön marad.
- **Practice interface:** az igék megmaradnak:
  - `answer`: igaz–hamis;
  - `tap`: szópárosítás;
  - `toggle`: többválasztásos és sorrendező;
  - `place`, `takeBack`, `takeBackLast`: betűzés;
  - `close`: „Kész”;
  - `readAloud`, `next`, `retrySave`, `dispose`, `subscribe`, `getSnapshot`.

  Mindegyik a típusmodulhoz fut. Ha egy művelet nem illik a Block típusához, hatástalan.
- **Pillanatkép:** a futó pillanatkép a mai `spelling?`, `multipleChoice?` és `ordered?` mező helyett egyetlen `view` mezőt ad, `type` szerinti unionként, mind az öt típusra. Az igaz–hamis és a szópárosító is kap nézetet: az állítások jelölése (válasz, helyes válasz kiértékelés után), illetve a párok (sorszám, szín, kiértékelés). A nyers `block` kikerül a pillanatképből, a lábléc adatai (Block helyessége, kérdések száma, lezárható-e kézzel) a pillanatkép saját mezői lesznek. A színek és feliratok a képernyőben maradnak.
- **Képernyő:** `screens/practice/` alatt egy fájl van típusonként (`Statement`, `WordMatching`, `Spelling`, `MultipleChoice`, `Ordered`), plusz a közös `Tile` és `QuestionHeader`. A `Practice.tsx` a keretet tartja: fejléc, visszaszámlálás, lábléc, mentés és eredmény. A típus nézetét `switch (view.type)` választja ki. A típusonkénti címek és tippek a típus képernyőfájljába kerülnek, vagy egy, a `view.type`-ra kulcsolt táblába.
- **Működés:** nem változik semmi, amit a Participant lát vagy hall. A mentett adat és a véletlenforrás használata sem változik: azonos véletlenszámokkal ugyanaz a Practice jön ki.
- **Ami nem változik:** a backend, a szerkesztő (`rows`, `clipboard`, `QuizEditor`), az `api.ts`, és az, hogy a PracticeStart és a Results ma közvetlenül az engine-ből importál.

## Testing Decisions

- Jó teszt a Practice modul (`createPractice`) nyilvános interface-én keresztül hajtja a rendszert, és azt ellenőrzi, amit a Participant észrevenne: a pillanatkép nézetét, a pontszámot, a hangok és felolvasások sorrendjét, a mentett Resultot. Belső függvényt nem hív.
- A meglévő `practice.test.ts` tesztek tartalma nem változik, csak az új pillanatkép-alakhoz igazodnak (`snapshot.view` a típusonkénti mezők helyett). A tesztek változatlan átmenése a fő bizonyíték, hogy a működés nem változott.
- Az `engine.test.ts` tesztjei közül, amelyek belső függvényt hívnak és az átrendezés miatt eltörnének, mind átkerülnek a Practice modulon keresztüli tesztekbe, ugyanazzal az ellenőrzött viselkedéssel. Ez főleg az igaz–hamis és a szópárosító játékát és pontozását, valamint a Block-képzést érinti. Ami az engine közös menetében marad és nem törik (kiválasztás, `usableTypes`), az maradhat. Egyetlen viselkedés-ellenőrzés sem veszhet el.
- Az igaz–hamis és a szópárosító új nézetét Practice-tesztek fedik le.
- Kézi ellenőrzés: egy teljes gyakorlás mind az öt típussal böngészőben, hogy a képernyő ugyanúgy néz ki.

## Out of Scope

- A képernyők közvetlen engine-importjai (PracticeStart, Results).
- Az `api.ts` szétválasztása.
- A QuizEditor állapotai, valamint a szerkesztő típusonkénti részei.
- A backend.
- Bármilyen viselkedésváltozás.

## Further Notes

- A két ticket egymás után jön. Az 1. után a pillanatkép alakja és a képernyő még a régi, így minden zöld, és külön átnézhető.
