---
status: done
blocked_by: []
---

# 01: A Sorrendező mentési szabályai és a szerkesztő tippje

Forrás: [spec](../spec.md), „Mentési szabályok (backend)”, „Szerkesztő”, „Quiz-összesítők”, 34–45. user story.

**What to build:** A szülő mentéskor a soron, magyarul látja, ha egy Sorrendező Question hibás. Ilyen hiba:
- 2-nél kevesebb nem üres válaszlehetőség;
- 2-nél kevesebb helyes válasz;
- ismétlődő válaszlehetőség;
- ismétlődő helyes válasz;
- olyan helyes válasz, amely nincs a válaszlehetőségek között.

A Sorrendező eddig a Többválasztásossal közös szabályt használta, most saját szabályt kap. A Többválasztásos szabálya nem változik, egy egyelemű `answer`-ű Többválasztásos továbbra is mentődik. A szerkesztőben a Sorrendező sor helyes válaszok mezőjénél egy tipp jelzi, hogy a válaszokat helyes sorrendben kell beírni. A Quiz-összesítők típusonkénti darabszámai az `ordered`-et is mutatják.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] Egy érvényes, zavaró elemet is tartalmazó Sorrendező Quiz mentődik.
- [x] A Sorrendezőnél a következő elutasítások mind a saját mezőjükön (`options` / `answer`) jelennek meg, magyar üzenettel: 2-nél kevesebb opció, 2-nél kevesebb helyes válasz, ismétlődő opció, ismétlődő helyes válasz, opciók között nem szereplő helyes válasz.
- [x] Egy egyelemű `answer`-ű Többválasztásos továbbra is mentődik.
- [x] A Quiz-összesítők számolják az `ordered`-et.
- [x] A seed „history” 3. szintjének Sorrendező kérdése megfelel a szabályoknak.
- [ ] A szerkesztőben a Sorrendező sor helyes válaszok mezőjénél megjelenik a „helyes sorrendben” tipp (kézi ellenőrzés).
- [x] Backend HTTP API tesztek a meglévő Quiz API tesztek mintájára.

## Comments

### 2026-11-24

Elkészült. A Sorrendező saját mentési szabályt kapott (`QuizRules.ItemsInOrder`): legalább 2 nem üres, nem ismétlődő válaszlehetőség, legalább 2 nem ismétlődő helyes válasz, és minden helyes válasz szerepeljen a válaszlehetőségek között. Az első hiba a saját mezőjén (`options` / `answer`) jelenik meg, magyar üzenettel. A Többválasztásos szabálya nem változott. A szerkesztőben a Sorrendező sor helyes válaszok cellájában egy „helyes sorrendben” felirat és egy súgó (tooltip) jelzi, hogy a sorrend számít.

Tesztek (`QuizApiTests`): mind az öt elutasítás mezővel és pontos üzenettel; zavaró elemes Sorrendező és egyelemű `answer`-ű Többválasztásos mentése; az `ordered` a Quiz-összesítőben; a seed „history” 3. szintje menthető.

Kézi ellenőrzés hiányzik: a szerkesztőbeli tippet böngészőben nem néztem meg.
