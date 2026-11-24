---
status: ready-for-agent
blocked_by: [1]
---

# 02: Nézet minden Blocknak, a képernyő típusonként

Forrás: [spec](../spec.md), „Pillanatkép”, „Képernyő”, „Testing Decisions”.

**What to build:** A futó pillanatkép egyetlen `view` mezőt ad, `type` szerinti unionként, mind az öt Question type-ra. Az igaz–hamis és a szópárosító is kap nézetet. A nyers `block` kikerül a pillanatképből, a lábléc adatai a pillanatkép saját mezői lesznek. A nézetet a típusmodul adja.

A képernyő `screens/practice/` alatt típusonként külön fájlba bomlik (`Statement`, `WordMatching`, `Spelling`, `MultipleChoice`, `Ordered`, plusz a közös `Tile` és `QuestionHeader`). A `Practice.tsx` a keretet tartja, és `switch (view.type)` szerint választ. A képernyő semmit nem számol a Blockból. A Participant számára semmi nem változik.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] `PracticeSnapshot.running`: egy `view` union mind az öt típusra, `block` nélkül. A lábléc adatai (helyesség, kérdések száma, kézi lezárás) saját mezők.
- [ ] Az igaz–hamis nézet (állítások, válasz, kiértékelés utáni jelölés) és a szópárosító nézet (oszlopok, párok sorszáma, kiértékelés) Practice-tesztekkel.
- [ ] A meglévő Practice-tesztek a `view` alakra igazítva, tartalmuk változatlan.
- [ ] `screens/practice/` típusonkénti fájlokkal. A `Practice.tsx` csak keret és `switch`. Egyik képernyőfájl sem olvas nyers Block-mezőt.
- [ ] A docs/practice-modul.md „Megjelenítési tények” része: a képernyő csak a `view`-t olvassa. A „Kérdéstípus modul” rész kiegészítve a képernyőfájllal.
- [ ] `npm test`, `npm run typecheck`, `npm run lint` és `dotnet test` zöld.
- [ ] Kézi ellenőrzés böngészőben: egy gyakorlás mind az öt típussal ugyanúgy néz ki, mint előtte.
