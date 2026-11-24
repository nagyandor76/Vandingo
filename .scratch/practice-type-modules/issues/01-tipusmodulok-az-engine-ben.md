---
status: ready-for-agent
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

**Status:** ready-for-agent

- [ ] `practice/types/` alatt egy fájl van típusonként, közös interface-szel és közös listával. A játszható típusok és a Block-méretek ebből adódnak.
- [ ] Az engine-ben nincs típusnév szerinti elágazás (a közös listán kívül).
- [ ] A `Block` és a kérdés-bejegyzés `type` szerinti union. A `!` kényszerítések a típusmezőkre eltűntek.
- [ ] A Többválasztásos és a Sorrendező közös része egy belső segédfájlban van.
- [ ] A Practice interface igéi változatlanok. A nem illő művelet hatástalan.
- [ ] Az `engine.test.ts` eltörő tesztjei a Practice modulon keresztül újraírva, viselkedés-veszteség nélkül. A meglévő `practice.test.ts` változatlanul zöld.
- [ ] `npm test`, `npm run typecheck`, `npm run lint` és `dotnet test` zöld.
- [ ] A docs/practice-modul.md „Kérdéstípus modul” része: mi van egy típusmodulban, és hogyan kell új típust felvenni (a képernyő része a 02-es ticketben bővül).
