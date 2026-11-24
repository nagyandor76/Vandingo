---
status: ready-for-agent
blocked_by: []
---

# 02: A Sorrendező Block játszható

Forrás: [spec](../spec.md), „Question type”, „Kezdő sorrend”, „Kiválasztás és visszavétel”, „Practice modul”, „Pontozás”, „Visszajelzés-szabályok”, „Felolvasás”, „Képernyő”, 1–33. user story. Rétegek és szabályok: [docs/practice-modul.md](../../../docs/practice-modul.md). Párhuzam: [multiple-choice 02](../../multiple-choice/issues/02-tobbvalasztasos-block-lejatszhato.md), [05](../../multiple-choice/issues/05-hang-megjeleneskor-es-kijeloleskor.md), [04](../../multiple-choice/issues/04-telefonos-elrendezes.md).

**What to build:** A Practice a Sorrendező Questionöket is kiválasztja, a többi játszható típussal vegyesen, Blockonként egyet. Egy Difficulty-tartomány már egyetlen Sorrendezővel is gyakorolható.

- **Megjelenés:** a Participant a kérdésszöveget és alatta a válaszlehetőségek függőleges gomblistáját látja, a Többválasztásos elrendezésében. A lista a Practice véletlenforrásával kevert, de a helyes elemek sosem követik egymást a helyes sorrendben.
- **Kiválasztás:** koppintásra az elem megkapja a következő sorszámot (jelvényben), és felugrik a lista tetejére, a kiválasztottak sorának végére.
- **Visszavétel:** egy kiválasztott elemre újra koppintva az elem visszakerül az eredeti helyére a nem kiválasztottak közé, a mögötte levők sorszáma pedig eggyel csökken. Bármelyik kiválasztott elem visszavehető.
- **„Kész”:** a láblécben van, és bármikor megnyomható.
- **Pontozás:** 100%, ha a kiválasztottak sora pontosan az `answer`, egyébként 0%.
- **Visszajelzés:**
  - zöld: jó helyen levő helyes elem;
  - piros: kiválasztott zavaró elem;
  - piros, mellette a helyes sorszám: rossz helyen levő vagy kimaradt helyes elem;
  - halvány: ki nem választott zavaró elem.
- **Lejárt idő:** a Block hibás, és minden helyes elem piros a helyes sorszámával.
- **Kiértékelés után:** a koppintás hatástalan.
- **Felolvasás** a Többválasztásos szabálya szerint:
  - megjelenéskor a kérdés szól (`speak_text`);
  - kiválasztáskor az elem szól (`speak_answer`);
  - visszavételkor csend van;
  - a `readAloud` bármikor újraolvassa a kérdést;
  - kiértékeléskor `stop`, utána csak a Block hangja szól, az auto-advance 2 másodperce a pontozástól számít.
- **Telefonon:** a hosszú elemek tördelődnek, a lista görgethető, a „Kész” mindig elérhető.

A Glossary **Playable type** bejegyzésébe bekerül a Sorrendező.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Az `ordered` játszható típus, egy Block egy Question, vegyesen jön a többi típussal; egy Sorrendezővel a tartomány gyakorolható.
- [ ] A kezdő sorrend kevert, a helyes elemek sosem a helyes sorrendjükben követik egymást (determinisztikusan, a Többválasztásos keverésének mintájára).
- [ ] A kiválasztás sorszámot ad, és a kiválasztottak sorába teszi az elemet; a visszavétel középről is működik, felzárkózással, az elem az eredeti helyére kerül.
- [ ] A „Kész” pontozása: jó sorrend = 100%; rossz sorrend, kiválasztott zavaró, kimaradt helyes elem és üres válasz = 0%.
- [ ] A pillanatképben a visszajelzés: jelölés, helyes sorszám, halványítás; lejárt időnél minden helyes elem `wrong`.
- [ ] Kiértékelés után a koppintás hatástalan.
- [ ] Felolvasás: kérdés megjelenéskor, elem kiválasztáskor (`speak_answer`), visszavételkor csend, `readAloud` kiértékelés előtt is, kiértékelés után csak a Block hangja; auto-advance 2 s a pontozástól.
- [ ] Practice-tesztek (`createPractice`) a Többválasztásos tesztek párjaként.
- [ ] Képernyő: sorszám-jelvény, felül a kiválasztottak, tördelés, görgetés, „Kész” a láblécben. Telefonon kézi ellenőrzés, a seed history 3. szintjének „Tedd időrendbe…” kérdésével.
- [ ] A Glossary **Playable type** bejegyzése frissítve.
