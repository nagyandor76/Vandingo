---
status: done
blocked_by: []
---

# 01: Kérdéstípus-modulok az engine-ben

Forrás: [spec](../spec.md), „Típusmodulok”, „Közös lista”, „Engine”, „Block alakja”, „Közös segédfájl”, „Practice interface”, „Testing Decisions”.

**What to build:** A Practice engine minden Question type tudását a saját típusmoduljából veszi:
- a Block-méretet és a Block előkészítését;
- a megjelenéskori felolvasást, és hogy a felolvasás vár-e a kiértékelésig;
- a lezárhatóságot és a pontozást;
- a típus saját nézetét, ahol ma van ilyen;
- a műveletek hatását.

Típusmodul van az igaz–hamishoz, a szópárosítóhoz, a betűzéshez, a többválasztásoshoz és a sorrendezőhöz, egy közös `QuestionTypeRules` interface mögött. A közös lista adja a játszható típusokat. A `Block` discriminated union. A Többválasztásos és a Sorrendező közös része egy belső segédfájlban van.

A pillanatkép alakja és a képernyő ebben a ticketben még NEM változik: a mai `spelling`, `multipleChoice` és `ordered` nézet és a `block` továbbra is ott van. A Participant számára semmi nem változik.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] `practice/types/` alatt egy fájl van típusonként, közös interface-szel és közös listával. A játszható típusok és a Block-méretek ebből adódnak.
- [x] Az engine-ben nincs típusnév szerinti elágazás (a közös listán kívül).
- [x] A `Block` és a kérdés-bejegyzés `type` szerinti union. A `!` kényszerítések a típusmezőkre eltűntek.
- [x] A Többválasztásos és a Sorrendező közös része egy belső segédfájlban van.
- [x] A Practice interface igéi változatlanok. A nem illő művelet hatástalan.
- [x] Az `engine.test.ts` eltörő tesztjei a Practice modulon keresztül újraírva, viselkedés-veszteség nélkül. A meglévő `practice.test.ts` változatlanul zöld.
- [x] `npm test`, `npm run typecheck`, `npm run lint` és `dotnet test` zöld.
- [x] A docs/practice-modul.md „Kérdéstípus modul” része: mi van egy típusmodulban, és hogyan kell új típust felvenni (a képernyő része a 02-es ticketben bővül).

## Comments

- 2026-11-24: Elkészült. A típusmodulok a `web/src/practice/types/` alatt vannak (`trueFalse`, `wordMatching`, `spelling`, `multipleChoice`, `ordered`), a közös `QuestionTypeRules` interface a `types/rules.ts`-ben, a lista és a `Block` union a `types/index.ts`-ben, a Többválasztásos és a Sorrendező közös része a `types/options.ts`-ben, a keverés a `practice/shuffle.ts`-ben. Az engine a műveleteket egyetlen `act(state, action)`-nel futtatja a típusmodulhoz; a Practice interface igéi nem változtak. A szópárosító kijelölése (`selection`) a szópárosító Blockjába került, a pillanatkép `selection` mezője onnan jön. Az `engine.test.ts` 21 tesztje a `practice.test.ts`-be került a `createPractice`-en át (egy, a „reads nothing when a word is tapped in a scored Block”, ott már megvolt). Egy eldobott összevető teszt 3000 bemenetre igazolta, hogy azonos véletlenszámokkal a régi és az új engine ugyanazt a Practice-t adja. A nézet még nem része az interface-nek: a pillanatkép `view` mezőjével a 02-es ticket veszi fel. A képernyőn csak fordítási javítás volt (`TrueFalseEntry`, `WordMatchingBlock`). Böngészőben még nincs kipróbálva.
