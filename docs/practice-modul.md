# A Practice felépítése

Egy Practice három rétegből áll a `web/src/practice/` és a `web/src/screens/` alatt. A döntések eredete: [.scratch/practice-module/issues/01-practice-modul.md](../.scratch/practice-module/issues/01-practice-modul.md) és [.scratch/spelling/spec.md](../.scratch/spelling/spec.md).

## Rétegek

- **Engine** (`practice/engine.ts`): a Practice szabályai, tiszta függvények, felület, időzítő és hang nélkül. A közös menetet viszi: kiválasztás, Blockképzés, a Blockok sorrendje, lezárás és pontozás, időlejárat, továbblépés. Ami egy Question type-tól függ, azt a típusmodultól kérdezi (lásd lent). Minden művelet a teljes új `PracticeState`-et adja vissza.
- **Practice modul** (`practice/practice.ts`): egy futó Practice a betöltéstől a mentésig. Az engine köré épül, és birtokolja a visszaszámlálást, a hangot, az `auto_advance`-ot és a Result egyszeri mentését. Interfésze: `subscribe`, `getSnapshot`, valamint a műveletek (`answer`, `tap`, `toggle`, `place`, `takeBack`, `takeBackLast`, `readAloud`, `close`, `next`, `retrySave`, `dispose`). A `close` a „Kész”: az igaz–hamis, a többválasztásos és a sorrendező Blockot zárja le. A `toggle` egy többválasztásos opciót jelöl ki vagy old fel, illetve egy sorrendező elemet választ ki (a kiválasztottak sorának végére) vagy vesz vissza (az eredeti helyére, a mögötte levők felzárkóznak). Mindkettő a megjelenített sorrend szerinti indexet kapja.
- **Képernyő** (`screens/Practice.tsx` és `screens/practice/`): csak a pillanatképet rajzolja ki (`useSyncExternalStore`), és továbbítja a koppintásokat. A `Practice.tsx` a keret (fejléc, visszaszámlálás, lábléc, összegzés), a Block nézetét `switch (view.type)` szerint a típus képernyőfájlja rajzolja ki (`TrueFalse`, `WordMatching`, `Spelling`, `MultipleChoice`, `Ordered`; közös: `Tile`, `QuestionHeader`). A keret típusnevet csak ebben a `switch`-ben említ: a címet, a tippet és a lábléc típusfüggő gombját (a betűzés ⌫ „Utolsó betű vissza” gombja) is a típus képernyőfájlja adja. Csak a Practice modult importálja, az engine-t nem (ezt az oxlint ellenőrzi); a Practice modul a típusok minden típusát egyszer, a `types/index.ts`-en át exportálja.

## Portok

- **Adat:** `fetchSubjects`, `fetchQuestions`, `fetchQuizzes`, `saveResult`; az `api.ts` az adapter.
- **Hang:** `speak`, `stop`, `playBlockSound`. A `speak` és a `playBlockSound` Promise-t ad vissza, amely a hang vagy felolvasás végén teljesül (vége, megszakítás, hiba, mentőidőzítő), és sosem utasít el. Az `audio.ts` a böngészős adapter. Ez tartja tiszteletben a Beállítások „Felolvasás ezen az eszközön” kapcsolóját (`readings.ts`, a böngésző tárolja): kikapcsolva a `speak` nem szól, és azonnal teljesül, a `playBlockSound` viszont szól. Az engine és a modul a kapcsolóról nem tud.
- **Véletlen:** opcionális bemenet, alapértéke `Math.random`. Időnek nincs portja; a tesztek hamis időzítőt használnak.

## Szabályok, amelyekre a rétegek épülnek

- **Egyetlen felolvasási csatorna:** minden felolvasásról az engine dönt (`speech` az állapotban, minden új kérés új objektum). A modul a régi és az új állapotot összevetve hívja a hang-portot.
- **Mikor szól felolvasás:** igaz–hamisnál a legfelső megválaszolatlan állítás. Többválasztásosnál és sorrendezőnél a kérdés egyszer, a Block megjelenésekor (`speak_text`), és egy opció vagy elem a kiválasztásakor (`speak_answer` nyelvén, feloldáskor és visszavételkor nem). Szópárosítónál az angol szó koppintáskor. Kérésre (`readAloud`) bármikor, kivéve a betűzést, amely csak a kiértékelése után olvasható fel.
- **Block-hang:** pontozott Blockonként egyszer, előtte `stop`. Betűzős Blocknál (kiértékelés előtt semmi nem olvassa fel) a felolvasás a hang után jön, és az `auto_advance` 2 s-a a legutóbbi felolvasás végétől indul. A többi típusnál a hang elvágja a felolvasást, utána nem jön felolvasás, és a 2 s a pontozástól számít. Result után nincs automatikus továbblépés.
- **Megjelenítési tények a pillanatképből:** a képernyő csak a `running` pillanatképet olvassa, nyers Blockot nem kap. A keret adatai: `progress`, `timedOut`, `resultReady`, és a lábléchez a képernyőn levő Block `closed`, `allCorrect` (kiértékelés után), `correctInBlock`, `questionCount` és `closesByHand` (a „Kész” zárja-e le, vagy magától zárul) értéke. A Block maga a `view`, a `type` szerinti union, amelyet a típusmodul `view`-ja ad:
  - igaz–hamis: `statements` (szöveg, `hearable`, a `given` válasz, a lenyomva mutatott `pressed`: a megadott válasz, kiértékelés után rossz vagy hiányzó válasznál a helyes; kiértékelés után `mark`: `right`/`wrong`);
  - szópárosító: `words` a Block sorrendjében és `meanings` a kevert sorrendben, mindegyik elem szövege, `index`-e (a kérdés Blockbeli indexe, ezzel kell koppintani), `pair` (a pár sorszáma 1-től, a szavak sorrendjében, mindkét oldalon ugyanaz), `selected` (az elsőként koppintott), kiértékelés után `mark` (`right` a jó páron, `wrong` a rossz páron és a pár nélkülin);
  - betűzés: helyek, gombok, `correctWord`, `hearable`;
  - többválasztásos: kérdésszöveg, opciók a kevert sorrendben: szöveg, `chosen`, kiértékelés után `mark`: `right`/`wrong` — időlejáratkor minden helyes opció `wrong` —, és `faded`: kiértékelés után a pontozásból kimaradt opció;
  - sorrendező: kérdésszöveg, `items`: előbb a kiválasztottak a kiválasztás sorrendjében, `position` sorszámmal 1-től, utána a többi a kezdő kevert sorrendben; kiértékelés után `mark`: `right` a jó helyen levő helyes elemen, `wrong` a kiválasztott zavarón és a rossz helyen levő vagy kimaradt helyes elemen, ez utóbbiakon `rightPosition` a helyes sorszámmal — időlejáratkor minden helyes elem `wrong` —, és `faded` a ki nem választott zavaró elemen.

  A sorrendező kezdő sorrendjében a helyes elemek sosem követik egymást a helyes sorrendben. A színek, a feliratok, a címek és a tippek a képernyőben maradnak.

## Kérdéstípus modul

Minden Question type egy fájl a `practice/types/` alatt (`trueFalse`, `wordMatching`, `spelling`, `multipleChoice`, `ordered`), a közös `QuestionTypeRules` interface-szel (`types/rules.ts`). Egy típusmodulban van:

- **Block-méret:** `blockSize` (egy teljes Block kérdésszáma; ebből adódik, hogy a típus játszható-e egy tartományban), és ha kell, `minBlockSize` (a szópárosító legalább 2 párja: az utolsó Block a megelőzőtől vesz el, a magányos párt a kiválasztás lecseréli).
- **Szóismétlés:** `uniqueKeys` (a szópárosító angol és magyar szava egy Practice-ben csak egyszer).
- **Block előkészítése:** `form` (keverés, betűgombok, kevert opciók), a véletlenforrásból ugyanabban a sorrendben húzva, mint eddig.
- **Felolvasás:** `announce` (amit a Block magától felolvas, megjelenéskor vagy egy művelet után), `readOnceScored` (csak annál a típusnál van, amely csak a kiértékelés után szól, mint a betűzés: amit akkor felolvas; előtte kérésre sem szól semmi).
- **Műveletek:** `act` a Participant műveleteire (`answer`, `tap`, `toggle`, `place`, `takeBack`, `takeBackLast`). Egy nem illő műveletre `undefined`-ot ad, és az engine hatástalannak veszi. A `close: true` kimenet kéri, hogy az engine zárja le a Blockot, ha már lezárható (az utolsó pár, az utolsó betű).
- **Lezárhatóság és pontozás:** `closesByHand` (a „Kész” zárja-e le), `closable`, `score` (minden kérdés `correct` értéke, `submitted` szerint: időlejáratkor a többválasztásos és a sorrendező rossz).
- **Saját Block és nézet:** a típus Blockja és kérdés-bejegyzése, amely csak a saját mezőit hordozza (a `Block` a `type` szerinti union, `types/index.ts`), valamint a `view`: a Block, ahogy a Participant látja (a nézetek uniója a `BlockView`, `types/index.ts`).
- **Képernyőfájl:** a `screens/practice/` alatt (`TrueFalse`, `WordMatching`, `Spelling`, `MultipleChoice`, `Ordered`), amely csak a típus nézetét kapja meg és a Practice modul igéit. Ez exportálja a címét (`…Title`), és ha a Block magától zárul, a tippjét (`…Hint`) és ha kell, a lábléc gombját (a betűzésé a `TakeBackLast`).

A `types/index.ts` sorolja fel a típusokat (`questionTypes`); ebből adódnak a játszható típusok és a Blockképzés sorrendje. Az engine csak ezen keresztül fordul a típushoz (`rulesOf`), típusnév szerint nem ágazik el. A Többválasztásos és a Sorrendező közös része (Blockonként egy kérdés, a kérdés felolvasása megjelenéskor, a kijelölés ki-be kapcsolása, a felolvashatóság) a `types/options.ts`-ben van, csak ez a két modul használja.

**Új típus felvétele** (egy meglévő típus nevére, pl. `ordered`, a `web/src` és az `src` alatt keresve ennyi a találat):

- `practice/types/rules.ts`: új név a `QuestionType` unionban.
- `practice/types/<típus>.ts`: az új típusmodul, a `QuestionTypeRules` megvalósításával, a saját Blockjával és nézetével.
- `practice/types/index.ts`: az import, egy `export type *` sor, a Blockja a `Block`, a nézete a `BlockView` unionban, és egy sor a `questionTypes` listában. Az engine és a Practice modul nem változik.
- `screens/practice/<Típus>.tsx`: az új képernyőfájl a címével (és ha kell, a tippjével és a lábléc gombjával).
- `screens/Practice.tsx`: az import és egy ág a `switch (view.type)`-ban.
- `editor/rows.ts`: a típus magyar neve a szerkesztő típuslistájában.
- `screens/QuizEditor.tsx`: csak ha a típusnak saját kitöltési tippje vagy megjelenítése kell a szerkesztőben (mint a sorrendezőé vagy az igaz–hamisé).
- Backend, `src/Vandingo.Api/Quizzes/QuizRules.cs`: a típus mezőinek ellenőrzése a `TypeRules`-ban; enélkül a típusú kérdés nem menthető.

A Practice modul igéi nem változnak; ha az új típusnak új művelet kell, az új `Action` (`rules.ts`) és új ige a Practice modulban.

## Tesztelés

A tesztelési pont a Practice modul (`practice/practice.test.ts`): memóriabeli adat-port, rögzítő hang-port vezérelt befejezéssel (`endSound`, `endReading`), `vi.useFakeTimers()` és beadott véletlenforrás. Az `engine.test.ts`-ben csak a közös menet régebbi unit tesztjei maradtak (kiválasztás, Blockképzés, `usableTypes`, visszaszámlálás, felolvasás kérésre); a típusok játéka és új viselkedés a modulon át tesztelődik. A képernyő elrendezése kézi ellenőrzés.
