---
status: done
blocked_by: [1]
---

# 02: Nézet minden Blocknak, a képernyő típusonként

Forrás: [spec](../spec.md), „Pillanatkép”, „Képernyő”, „Testing Decisions”.

**What to build:** A futó pillanatkép egyetlen `view` mezőt ad, `type` szerinti unionként, mind az öt Question type-ra. Az igaz–hamis és a szópárosító is kap nézetet. A nyers `block` kikerül a pillanatképből, a lábléc adatai a pillanatkép saját mezői lesznek. A nézetet a típusmodul adja.

A képernyő `screens/practice/` alatt típusonként külön fájlba bomlik (`Statement`, `WordMatching`, `Spelling`, `MultipleChoice`, `Ordered`, plusz a közös `Tile` és `QuestionHeader`). A `Practice.tsx` a keretet tartja, és `switch (view.type)` szerint választ. A képernyő semmit nem számol a Blockból. A Participant számára semmi nem változik.

**Blocked by:** 01

**Status:** done

- [x] `PracticeSnapshot.running`: egy `view` union mind az öt típusra, `block` nélkül. A lábléc adatai (helyesség, kérdések száma, kézi lezárás) saját mezők.
- [x] Az igaz–hamis nézet (állítások, válasz, kiértékelés utáni jelölés) és a szópárosító nézet (oszlopok, párok sorszáma, kiértékelés) Practice-tesztekkel.
- [x] A meglévő Practice-tesztek a `view` alakra igazítva, tartalmuk változatlan.
- [x] `screens/practice/` típusonkénti fájlokkal. A `Practice.tsx` csak keret és `switch`. Egyik képernyőfájl sem olvas nyers Block-mezőt.
- [x] A docs/practice-modul.md „Megjelenítési tények” része: a képernyő csak a `view`-t olvassa. A „Kérdéstípus modul” rész kiegészítve a képernyőfájllal.
- [x] `npm test`, `npm run typecheck`, `npm run lint` és `dotnet test` zöld.
- [ ] Kézi ellenőrzés böngészőben: egy gyakorlás mind az öt típussal ugyanúgy néz ki, mint előtte.

## Comments

- 2026-11-24: Elkészült. A `QuestionTypeRules` kapott egy `view`-t és egy `closesByHand`-et; az igaz–hamis (`TrueFalseView`: állítások `hearable`, `given`, `pressed`, `mark`) és a szópárosító (`WordMatchingView`: `words`, `meanings`, elemenként `index`, `pair`, `selected`, `mark`) is kapott nézetet, a nézetek uniója a `BlockView` (`types/index.ts`). A futó pillanatkép a `block`, `selection`, `spelling`, `multipleChoice`, `ordered` helyett egyetlen `view`-t ad, a lábléchez pedig `closed`, `allCorrect`, `correctInBlock`, `questionCount` és `closesByHand` mezőt. Új Practice-tesztek: az igaz–hamis nézet, a szópárosító nézet (párok, kijelölés, kiértékelés időlejáratkor) és a lábléc adatai mind az öt típusra; a meglévők mechanikusan igazítva (a szópárosító `selection`-je és párjai a nézetből olvasva, a betűzés típusvegyes tesztje a szót a jelentéséből keresi ki). A képernyő a `screens/practice/` alá bomlott (`Statement`, `WordMatching`, `Spelling`, `MultipleChoice`, `Ordered`, `Tile`, `QuestionHeader`, plusz a közös `tone.ts`), a `Practice.tsx` a keret és a `BlockOnScreen` `switch (view.type)`-ja; a címek és tippek tábla a `Practice.tsx`-ben, `view.type`-ra kulcsolva. Az oxlint engine-tiltása a `screens/practice/`-re is kiterjed. A betűzés „Helyesen:” sora továbbra is `correctWord && !allCorrect` alapján jelenik meg (az `allCorrect` most a pillanatképből jön). Böngészőben még nincs kipróbálva (kézi ellenőrzés hátravan).
