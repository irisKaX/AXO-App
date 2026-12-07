# AXO 0.2 – Architecture Decision

**Stav:** návrh ke schválení
**Datum:** 7. 12. 2026
**Výchozí verze:** `main` @ `fd8b448` (po auditu a opravách), Data Bridge 0.5.0, záloha `backup/pre-audit-2026-12-07`
**Podklad:** `PRODUCT_VISION.md` (AXO – Web Editor Operating System)

Dokument je výsledkem analýzy. V aplikaci jsem nic nepřepsala, nesmazala ani nemigrovala a nepřidala žádné závislosti.

---

## 1. Executive Summary

**Doporučení: Varianta C – Clean Core + Migration**, provedená **ve stávajícím repozitáři**, postupně a se zachováním současné verze v provozu, dokud ji nová verze plně nenahradí.

Současná aplikace je malá, čitelná a dobře otestovaná:
- zhruba 4 900 řádků webu a 1 600 řádků rozšíření;
- 1 800 řádků testů ve skutečném Chromu.

**Funkční logika je kvalitní a z velké části přenositelná beze změny.** Jde o QR, WebP, editor, strukturovaná data, hledání, čtení DOM, screenshoty, pipetu a crawler. Nevyhovují *základy*:
- aplikační jádro (navigace bez routeru, stav v `App.tsx`);
- datová vrstva (tři různá úložiště, žádné společné schéma);
- komunikace s rozšířením (jeden velký handler, 24 typů zpráv bez sdílené definice);
- designový systém (opakované řetězce tříd, smíšená čeština a angličtina);
- chybějící prostor pro Side Panel, Overlay a doménové adaptéry.

Tyto základy je potřeba postavit znovu. Kvalitní logika se do nich přenese.

**Klíčové architektonické rozhodnutí – „hostované UI, tenké rozšíření“:**

| Část | Kde běží | Proč |
|---|---|---|
| AXO App | GitHub Pages (jako dnes) | Aktualizuje se samo, bez reinstalace rozšíření. |
| AXO Side Panel | Stránka rozšíření s iframe, který načítá hostovanou část „panel“ z GitHub Pages | Side Panel musí být stránka v balíčku rozšíření. Obsah ale zůstává hostovaný, takže se aktualizuje sám. |
| Společná databáze | IndexedDB na doméně `iriskax.github.io` | Je sdílená mezi App a Side Panelem. **Ověřeno pokusem** v Chrome 158: iframe ve stránce rozšíření s oprávněním k webu čte stejnou IndexedDB jako běžná karta. |
| AXO Overlay a čtení stránek | Rozšíření (content script) | Kód musí běžet uvnitř stránky. Manifest V3 nedovoluje stahovat kód z webu, proto se overlay řídí daty (selektory, pravidla), ne kódem. |
| Doménová pravidla (O2 Adapter) | Hostovaný web + deklarativní konfigurace předaná rozšíření | Změna pravidel nevyžaduje nové rozšíření. |

Výsledek: většina budoucího vývoje (Core moduly, Dashboard, Workspace, pravidla O2) se nasadí automaticky na GitHub Pages. Rozšíření se mění jen při nové *schopnosti prohlížeče*, například prvním zavedení Side Panelu nebo Overlay. To odpovídá požadavku nespravovat ručně vydání a instalace.

**Proč ne ostatní varianty:**
- **A (refactoring na místě)** by musel při každém kroku udržet funkční staré UI. Přitom téměř všechny obrazovky projdou redesignem (shadcn/ui, tmavý režim, fialový akcent, nová navigace). Vznikal by dlouhý přechodný stav, kdy je aplikace napůl stará a napůl nová.
- **B (kompletní přepis)** by zahodil otestovanou logiku a testovací infrastrukturu v reálném Chromu. Bez přínosu by zopakoval chyby, které už jsou opravené.

---

## 2. Current Architecture Audit

### 2.1 Struktura repozitáře

```
src/
  App.tsx, main.tsx, styles.css (312 ř.)
  layout/AppShell.tsx                hlavička, navigace
  components/ (9 souborů, 494 ř.)    UrlNavigation, ColorPicker, CategoryTabs, PageCapture, Widget…
  screens/ (16 souborů, 2 364 ř.)    Dashboard, SEO taby, ImageWorkspace, Converter, Editor, Qr, Search…
  lib/ (11 souborů, 1 938 ř.)        bridge, useBridge, qr, webp, imageEdits, structuredData, siteSearch…
extension/ (8 souborů JS, 1 638 ř.)  background, collect, screenshots, screenshotPage, colorPicker, webImages, sitePages
scripts/ (1 814 ř.)                  check-bridge.mjs (e2e v Chromu), check-qr.mjs, package.mjs
.github/workflows/                   build.yml (build, testy, Pages), extension.yml (automatické vydání)
docs/image-workspace.md              historický plán etap obrázkové sekce
vercel.json                          pozůstatek vypnutého nasazení na Vercel
```

Hodnocení: struktura je přehledná a odpovídá velikosti projektu. Chybí ale vrstvy, které nová vize potřebuje: jádro (`core`), data, moduly, doménové adaptéry a designový systém.

### 2.2 Kvalita a čitelnost kódu

**Silné stránky:**
- TypeScript v režimu `strict`. `checkJs` typově kontroluje i rozšíření přes `extension/background.js` a jeho importy (`tsconfig.json`).
- Čistá logika je oddělená od UI:
  - `lib/qr.ts` (kódování a vykreslení QR);
  - `lib/webp.ts` (dekódování, převod, ZIP);
  - `lib/imageEdits.ts` (deterministické přehrání úprav);
  - `lib/structuredData.ts` (porovnání JSON-LD s viditelnými kartami);
  - `lib/siteSearch.ts` (parsování HTML, hledání, CSV).
- Konzistentní práce s rušením: `AbortController` ve screenshotu, obrázcích, crawleru i analýze.
- Žádný mrtvý kód větších rozměrů. Funkce jsou krátké a pojmenované srozumitelně.

**Slabé stránky:**
- Obrazovky mixují logiku a UI. Například `screens/Images.tsx` (276 ř.) obsahuje dávkové zpracování, export i vykreslení. `screens/Search.tsx` (373 ř.) obsahuje crawler-orchestraci i formulář.
- UI míchá angličtinu a češtinu:
  - `UrlNavigation.tsx`: „Choose URL“, „Use URL“, „No browser tabs available“;
  - `PageCapture.tsx`: „Reading page metadata…“, „Captured“;
  - `Headings.tsx`, `Links.tsx`: „Headings“, „Internal links“.

### 2.3 Modularita a provázanost

- **Výměna dat mezi nástroji** probíhá přes callbacky přes `App.tsx` a `ImageWorkspace.tsx` a přes imperativní handle `ImageWorkspaceHandle.openEditor`, který používá QR (`App.tsx`). Funguje to, ale každé nové propojení znamená další callback přes několik úrovní.
- **Sdílený model obrázku** `WorkspaceImage` (`lib/imageWorkspace.ts`) je dobrý základ. Konvertor, editor, screenshot, QR i obrázky z webu ho používají jednotně.
- **O2 specifika jsou v obecném kódu:**
  - `extension/collect.js`: selektory `.d3-tariff`, `.d3-show--number`;
  - `extension/sitePages.js:4`: `allowedHost = 'www.o2.cz'`;
  - regulární výraz neveřejných cest je zkopírovaný dvakrát (`sitePages.js:8` a `siteSearch.ts:158`).

  Vize požaduje Domain Adapters. Dnes neexistuje místo, kam tato pravidla dát.

### 2.4 Správa aplikačního stavu

- **Globální stav** drží `App.tsx` přes `useState`: obrazovka, aktivní taby, výběr stránky. Stav mostu drží `useBridge`, pipetu `useColorBridge`.
- **Nástroje zůstávají připojené** se stavem: SEO, Obrázky, QR a Hledání se jen skrývají atributem `hidden`. Dashboard a Settings se odpojují.
- **Neuložené úpravy rozložení Dashboardu se při odchodu ztratí.** Je to zdokumentované omezení z auditu.
- Chybí společné úložiště stavu a událostí. Pro Side Panel a Overlay, které musí reagovat na stejný výběr stránky, to bude nutné.

### 2.5 Datová architektura

| Data | Úložiště | Soubor |
|---|---|---|
| Rozložení Dashboardu | `localStorage` `axo.dashboard.layout.v1` | `screens/Dashboard.tsx` |
| Historie barev | `localStorage` `axo.color-picker.history` **a zároveň** `chrome.storage.local` `colorHistory` (slučuje se) | `components/ColorPicker.tsx`, `extension/colorPicker.js` |
| Stránky pro Hledání | IndexedDB `axo-site-search` v1, store `pages`, `state`, přímé API | `lib/siteSearch.ts:174–` |
| Analýza stránky, obrázky, výsledky konverze | Jen paměť | `useBridge.ts`, `ImageWorkspace.tsx` |

Chybí:
- společné schéma a verzování napříč moduly;
- entity Domain, Asset, Link, Image, Snapshot, Issue, Project;
- identifikace zdroje a aktuálnosti dat (kromě `fetchedAt` v Hledání).

Data o jedné stránce už dnes vznikají na dvou místech, která spolu nesouvisí. Jedno je živá analýza DOM (`PageMetadata`), druhé uložené HTML v Hledání (`StoredPage`). Přesně tomu chce vize zabránit („Jeden společný datový základ“).

### 2.6 Routing a navigace

Router neexistuje. Obrazovky jsou typ `Screen` (`App.tsx:13`) a přepínají se stavem. Nejsou hluboké odkazy: obnovení stránky vrátí Dashboard a nelze sdílet odkaz na nástroj ani na detail stránky. Vize potřebuje navigaci Dashboard, Tools, Workspace, Settings a detaily (stránka, asset, projekt), takže router je nutný.

### 2.7 Architektura rozšíření

- **Manifest V3, service worker jako ES modul.** Nemá žádné deklarované content scripts: veškerý kód do stránek se vkládá přes `chrome.scripting.executeScript({ func })`. To je dobré pro bezpečnost i výkon, protože kód neběží na stránkách, které uživatel nevybral.
- **Komunikace:** web na `https://iriskax.github.io/AXO-App/` se připojuje přes `externally_connectable` (`AXO_HELLO` přes `sendMessage`, pak port `AXO_DATA_V2`).
  - Je to **24 typů zpráv**, například `AXO_METADATA`, `AXO_IMAGE`, `AXO_SCREENSHOT*`, `AXO_COLOR_*`, `AXO_SITE_*` a `AXO_SYNC`.
  - Ověřování tvaru zpráv je ruční a je přímo v `onConnectExternal` v `background.js` (cca 200 řádků v jednom handleru).
  - Typy zpráv jsou zvlášť v TS na webu (`lib/bridge.ts`, `lib/screenshot.ts`, `lib/colorBridge.ts`) a zvlášť v JS rozšíření. Neexistuje sdílená definice protokolu.
- **Moduly rozšíření mají dobré hranice:**
  - `screenshots.js` + `screenshotPage.js`;
  - `colorPicker.js`;
  - `webImages.js` (stahování obrázků s limity);
  - `sitePages.js` (crawler s robots.txt, limitem rychlosti a souběhu);
  - `collect.js` (čtení DOM).
- **Kompatibilita verzí** se řeší porovnáváním řetězců na více místech:
  - `ImageWorkspace.tsx` („0.4.3“, „0.4.4“);
  - `Search.tsx` (`requiredBridge` 0.5.0);
  - `bridge.ts` (číslo protokolu 2).

### 2.8 Oprávnění

`tabs`, `scripting`, `activeTab`, `clipboardWrite`, `storage` a `host_permissions` pro všechny `http://*/*` a `https://*/*`.

Široká oprávnění k webům jsou dnes potřeba, protože obrázky, screenshoty a analýza fungují na libovolném webu. Vize požaduje „minimální potřebná oprávnění“. Doporučení (kap. 8.6): ponechat povinná oprávnění pro domény z doménových adapterů a ostatní weby žádat volitelně přes `optional_host_permissions`.

Pozor: široká `host_permissions` jsou zároveň podmínkou sdílené IndexedDB v Side Panelu (kap. 8.4). Stačí ale oprávnění pro `https://iriskax.github.io/*`.

### 2.9 Designový systém

- Tailwind CSS v4 a vlastní `styles.css` se čtyřmi CSS proměnnými (`--gutter`, `--gap`, `--border`, `--radius`). Barvy jsou natvrdo ve třídách (`neutral-*`).
- **Duplicitní stylové konstanty** v sedmi souborech, navíc s odlišnými hodnotami:
  - `action` v `Converter.tsx:6`, `Images.tsx:6`, `Screenshot.tsx:7`, `Editor.tsx:6`, `Search.tsx:8`, `StructuredData.tsx:13`;
  - `field` v pěti souborech;
  - `button` v `Qr.tsx:10`.
- Komponenty UI (tlačítko, pole, dialog, karta) neexistují jako sdílené komponenty.
- Chybí tmavý režim a fialový akcent, které vize požaduje.

### 2.10 Závislosti

**Runtime** – jen 4 závislosti: `react`, `react-dom`, `fflate` (ZIP), `uqr` (QR).
**Vývoj:** Vite 8, TypeScript 5.9, Tailwind 4, `@types/chrome` a `jsqr` (jen pro testy QR).

Hodnocení: minimální a aktuální, bez rizikových balíčků. Je to výborný výchozí stav.

### 2.11 Výkon

Naměřeno v auditu:
- JS bundle 370 kB (119 kB gzip);
- první vykreslení 148 ms;
- 3 MB JS heap;
- po 500 přepnutích obrazovek žádný růst paměti;
- crawler cca 1,6 stránky/s (záměrně omezený);
- 1 938 URL ze sitemap za 7 s.

Rizika pro budoucnost:
- Hledání prochází všechny uložené stránky lineárně v hlavním vlákně (`lib/siteSearch.ts`, funkce `search`). Pro stovky stránek to stačí. Pro celý web s historií snapshotů bude potřeba index nebo Web Worker.
- Pole `sections` s plným textem je uložené přímo v záznamu stránky, takže načtení seznamu stránek čte i veškerý obsah.

### 2.12 Bezpečnost

**Dobře:**
- **Rozšíření komunikuje jen s produkční aplikací:** kontroluje hlavní rámec, origin i cestu a zamítá anonymní karty (`isAppSender`, `background.js`).
- **Stahování probíhá bez přihlašovacích údajů:** obrázky i crawler používají `credentials: 'omit'`.
- **Crawler respektuje pravidla webu:** robots.txt, Retry-After, vynechává neveřejné cesty a omezuje velikost a čas.
- **JSON-LD se čistí:** odstraňují se parametry, jejichž názvy vypadají jako tajné údaje (`collect.js`).
- **Data zůstávají lokálně** a nic se neposílá na server.

**Pozor:**
- `collect.js` dělá kvůli animovaným číslům `fetch(location.href, { credentials: 'same-origin' })`. Na přihlášené stránce by tak stáhl HTML s osobními údaji. Používají se z něj jen čísla z karet tarifů, ale v nové architektuře je lepší čtení HTML soustředit do jednoho auditovaného místa.
- Chybí CSP v `index.html`. GitHub Pages hlavičky nastavit nedovolí, ale jde použít meta CSP.

### 2.13 Testy a udržovatelnost

- `scripts/check-bridge.mjs` (1 580 ř.) a `check-qr.mjs` testují aplikaci i rozšíření ve skutečném Chromu přes CDP: stahování, schránku, nativní screenshoty a pipetu pod Xvfb. Jsou cenné a jinde vzácné.
- Je to ale jeden monolitický skript bez struktury. Má 11 testovacích funkcí a historii nestabilních čekání (drag, dekódování screenshotu).
- Chybí rychlé jednotkové testy čisté logiky (`structuredData`, `siteSearch.search`, `qr`).
- CI: `build.yml` (build, oba e2e běhy, nasazení) a `extension.yml` (automatické vydání rozšíření jen při změně `extension/`). Obojí funguje a lze zachovat.

### 2.14 Shrnutí technického dluhu

| # | Dluh | Doklad | Dopad na vizi |
|---|---|---|---|
| D1 | Chybí router a hluboké odkazy | `App.tsx:13` | Vysoký |
| D2 | Žádná společná datová vrstva, tři úložiště, duplicitní historie barev | kap. 2.5 | Vysoký |
| D3 | Protokol s rozšířením bez sdílené definice, monolitický handler | `background.js` `onConnectExternal` | Vysoký (Side Panel a Overlay ho rozšíří) |
| D4 | O2 pravidla rozptýlená v obecném kódu | `collect.js`, `sitePages.js:4,8`, `siteSearch.ts:158` | Vysoký (Domain Adapters) |
| D5 | Chybí designový systém, duplicitní třídy, smíšený jazyk | kap. 2.9, 2.2 | Střední |
| D6 | Logika orchestrace v obrazovkách | `Search.tsx`, `Images.tsx` | Střední |
| D7 | Porovnávání verzí mostu na více místech | kap. 2.7 | Nízký |
| D8 | Pozůstatky: `vercel.json`, zastaralý `docs/image-workspace.md`, `package.json` verze 0.4.1 neodpovídá ničemu | | Nízký |
| D9 | Monolitický e2e skript, chybí jednotkové testy | kap. 2.13 | Střední |

---

## 3. Product Vision Compatibility

| Část vize | Současný stav | Kompatibilita | Překážka |
|---|---|---|---|
| AXO App | Existuje (GitHub Pages) | Dobrá | Router, nová informační architektura, designový systém |
| AXO Side Panel | Neexistuje | Částečná | Musí být stránka rozšíření. Hostovaný obsah v iframe je ověřený (kap. 8.4). Chybí kanál App ↔ Panel a povolení iframe v `isAppSender` (dnes jen `frameId === 0`). |
| AXO Overlay | Neexistuje. Existuje vkládání kódu do stránky (screenshot výběr prvku, pipeta) | Částečná | Generický overlay engine v rozšíření řízený daty |
| Web Brain | Zárodek: crawler a lokální hledání (`sitePages.js`, `siteSearch.ts`) | Dobrá logika, nevhodný datový model | Entity Page, Asset, Occurrence, Link, Image; verzované schéma; index |
| X-Ray | Zárodek: výběr prvku ve screenshotu, `collect.js` | Částečná | Overlay, O2 adapter (asset ID, komponenty) |
| Impact | Nic | Nízká | Závisí na Web Brain a Workspace |
| Content Radar | Zárodek: kontrola strukturovaných dat | Částečná | Pravidla (Rule), Issue, pravidelné skeny |
| Preflight | Zárodek: SEO/GEO taby, indikátor, strukturovaná data | Dobrá logika | Sjednocení kontrol do modelu „check → result → issue“, export |
| SEO Intelligence | Nic | Nízká | Externí API (GSC, Adobe) vyžadují OAuth a schválení. Nelze bez rozhodnutí o datech. |
| Time Machine | Nic | Nízká | Snapshoty v DB, diff, objem dat |
| Ask AXO | Nic | Mimo 0.2 | Vize sama odkládá až po datovém základu |
| Workspace | Nic | Nízká | Entity Project, Task |
| Společná lokální DB | Ne | Nízká | Kap. 2.5 |
| Domain Adapters | Ne | Nízká | Kap. 2.3 |
| Indexace webu | Ano, s omezeními | Dobrá | Běží jen při otevřeném AXO (kap. 10) |
| Externí integrace | Ne | Nízká | Hostovaná aplikace bez backendu nemůže bezpečně držet tajné klíče. OAuth s PKCE je možný, s omezeními. |

**Technické ověření O2 asset ID (částečné):** v živém auditu měly obrázky na www.o2.cz adresy jako `https://www.o2.cz/osobni/-a395069?field=data&_linka=a1581865`. Asset ID ve tvaru `a` + číslice je tedy dostupné aspoň v URL obrázků. Zatím jsem neověřila, zda jsou identifikátory komponent dostupné v DOM. Je to první úkol fáze 0.

---

## 4. Architecture Gap Analysis

Velikost práce je odhad pro jednoho vývojáře s AI asistencí. S = 1–3 dny, M = 4–8 dní, L = 2–4 týdny.

| Mezera | Co chybí | Náročnost | Poznámka |
|---|---|---|---|
| G1 Router a informační architektura | Hash router, nová navigace, layouty | S | Bez knihovny stačí cca 60 řádků. Hash kvůli GitHub Pages. |
| G2 Designový systém | Tokeny (světlý/tmavý, akcent `#8C00FF`), 8–10 základních komponent | M | shadcn/ui znamená nové závislosti (Radix, `class-variance-authority`, `clsx`, `tailwind-merge`) ke schválení. |
| G3 Datová vrstva | Verzované IndexedDB schéma, repozitáře, migrace `axo-site-search` | M | Dexie.js doporučeno (jediná nová runtime závislost pro data). |
| G4 Bridge v2 | Typovaný protokol, router zpráv v SW, schopnosti jako moduly | M | Zachovat kompatibilitu s 0.5.0 po přechodnou dobu |
| G5 Side Panel | Stránka v rozšíření + hostovaná část `panel` + synchronizace výběru | M | Ověřená sdílená IndexedDB; BroadcastChannel mezi App a Panel |
| G6 Overlay engine | Content script se Shadow DOM, zvýraznění podle selektorů a obdélníků, hover inspektor | L | Klíčová a nejnáročnější změna rozšíření |
| G7 Domain Adapters | Rozhraní adaptéru, O2 adapter (hosty, neveřejné cesty, asset ID, komponenty, ceny) | M | Deklarativní část se předává rozšíření jako data |
| G8 Web Brain index | Entity, ukládání odkazů a obrázků, detail stránky a assetu, hledání assetů | L | Logika crawleru a parsování se přenese |
| G9 Preflight | Sjednocené kontroly a export reportu | M | Využije SEO taby, strukturovaná data a indikátor |
| G10 Workspace, Impact, Radar, Time Machine | Projekty, úkoly, pravidla, snapshoty, diff | L každý | Až po G3 a G8 |
| G11 Externí integrace | OAuth (GSC, Adobe), ukládání tokenů | L + schválení | Mimo 0.2 |

---

## 5. Strategy Comparison

Hodnocení 1–5 (5 = nejlepší pro daný ukazatel).

| Kritérium | A – Refactoring | B – Complete Rebuild | C – Clean Core + Migration |
|---|---|---|---|
| Náročnost implementace | 3 | 1 | 4 |
| Odhadovaný rozsah práce (foundation 0.2) | 6–9 týdnů | 10–14 týdnů | 5–8 týdnů |
| Výsledný technický dluh | 2 (staré vzory přežívají) | 5 | 4 |
| Riziko regresí | 2 (mění se živý kód krok za krokem) | 1 (všechno nové) | 4 (stará verze běží, migruje se otestovaná logika) |
| Dlouhodobá udržovatelnost | 3 | 5 | 5 |
| Rozšiřitelnost | 3 | 5 | 5 |
| Výkon | 4 | 4 | 4 |
| Bezpečnost | 4 | 3 (nové chyby v nové logice) | 5 (zachová ověřené bezpečnostní kontroly) |
| Kompatibilita s vizí | 3 | 5 | 5 |
| Znovu využitý kód | ~70 % | ~10 % | ~55 % (téměř všechna logika, málo UI) |
| Riziko budoucího přepisování | 3 | 5 | 5 |
| Složitost dalšího vývoje | 3 | 4 | 5 |
| **Celkem** | **35** | **48** | **56** |

Komentář:
- **A** je lákavá, protože aplikace je malá. Vize ale mění všechno, co je na kódu nejvíc „rozprostřené“: navigaci, vzhled všech obrazovek, datový model a protokol. Refactoring na místě by vyžadoval stálou kompatibilitu se starým UI, které stejně zanikne.
- **B** by dávala smysl u nekvalitního kódu. Tady by zahodila nejcennější aktiva projektu (QR, WebP, editor, kontrola strukturovaných dat, crawler, čtení DOM, screenshoty a e2e testy v Chromu) a opakovala by už opravené chyby.
- **C** staví znovu jen to, co se musí změnit: jádro, data, protokol a UI. Logiku přenáší s jejími testy.

---

## 6. Code Reusability Matrix

KEEP = beze změny · MIGRATE = přesunout do nové struktury s minimální úpravou rozhraní · REFACTOR = upravit a zachovat · REBUILD = vytvořit znovu · REMOVE = odstranit

### 6.1 Funkční logika

| Část | Soubor | Kategorie | Zdůvodnění |
|---|---|---|---|
| QR kódování, vykreslení, export, logo | `lib/qr.ts` | **KEEP** | Čistá, otestovaná (25 kombinací přečtených zpět) |
| Dekódování (vč. SVG), WebP, ZIP, názvy souborů | `lib/webp.ts` | **KEEP** | Čistá, otestovaná |
| Úpravy obrázků (přehrání historie) | `lib/imageEdits.ts` | **KEEP** | Deterministická, nezávislá na UI |
| Model pracovního obrázku | `lib/imageWorkspace.ts` | **MIGRATE** | Základ entity Image v nástrojích |
| Analýza strukturovaných dat | `lib/structuredData.ts` | **REFACTOR** | Obecná část zůstane. O2 karty (`offerCards`) přejdou do O2 adaptéru. Výsledky se mapují na Issue pro Preflight a Radar. |
| Parsování HTML, hledání, CSV | `lib/siteSearch.ts` (funkce `parsePage`, `search`, `resultsCsv`, `parseSitemap`) | **MIGRATE** | Jádro Web Brain. IndexedDB část (`loadPages`…) se nahradí datovou vrstvou. |
| Pravidla URL O2 (`eligibleUrl`) | `lib/siteSearch.ts:154` | **REFACTOR** → O2 adapter | Odstraní se duplicita se `sitePages.js` |
| Klient screenshotu (skládání výřezů) | `lib/screenshot.ts` | **MIGRATE** | Funkční, otestovaný. Přejde na Bridge v2. |
| Klient obrázků z webu (fronta) | `lib/webImageTransfer.ts` | **MIGRATE** | Přejde na Bridge v2 |
| Klient pipety | `lib/colorBridge.ts` | **MIGRATE** | Přejde na Bridge v2 |
| Připojení k mostu, výběr stránky | `lib/useBridge.ts`, `lib/bridge.ts` | **REBUILD** | Nahradí ho typovaný Bridge v2 klient a služba „aktuální stránka“ sdílená s Panelem |
| Indikátor robots | `App.tsx` (výpočet direktiv) | **MIGRATE** | Přesune se do Preflight a služby stránky |

### 6.2 Uživatelské rozhraní

| Část | Soubor | Kategorie | Zdůvodnění |
|---|---|---|---|
| Aplikační shell, navigace | `App.tsx`, `layout/AppShell.tsx` | **REBUILD** | Nová informační architektura (Dashboard, Tools, Workspace, Settings), router |
| Dashboard | `screens/Dashboard.tsx` | **REBUILD** | Nové widgety podle vize. Drag & drop a uložení rozložení (logika `swap`, `positionAt`) se přenese jako **MIGRATE**. |
| Settings | `screens/Settings.tsx` | **REBUILD** | Dnes prázdná sekce |
| SEO/GEO taby | `screens/Metadata`, `OpenGraph`, `Headings`, `Links`, `PageDataView` | **REBUILD** (UI) | Malé komponenty, nahradí je Preflight a Side Panel. Logika je v datech. |
| Strukturovaná data | `screens/StructuredData.tsx` | **REFACTOR** | Kvalitní UI reportu, převést na komponenty designového systému |
| QR generátor | `screens/Qr.tsx` | **REFACTOR** | Funkční. Jen styly na designový systém, chování beze změny. |
| Konvertor, Obrázky z webu, Screenshot, Editor | `screens/Converter`, `Images`, `Screenshot`, `Editor`, `ImageWorkspace` | **REFACTOR** | Funkční a otestované. Převést styly, orchestraci z `Images.tsx` vytáhnout do služby. |
| Hledání | `screens/Search.tsx` | **REFACTOR** | Stane se součástí Web Brain / Global Search. Orchestraci crawleru přesunout do služby. |
| Výběr URL | `components/UrlNavigation.tsx` | **REFACTOR** | Kontext „aktuální stránka“ sdílený App a Panelem, čeština |
| Pipeta | `components/ColorPicker.tsx` | **REFACTOR** | Sjednotit historii do jednoho úložiště |
| Hodiny | `components/HeaderClock.tsx` | **MIGRATE** | Použije AXO Office |

### 6.3 Sdílené komponenty

| Část | Kategorie | Zdůvodnění |
|---|---|---|
| `CategoryTabs.tsx` (přístupné taby s klávesnicí) | **REFACTOR** → `ui/Tabs` | Dobrá přístupnost, převést do designového systému |
| `Widget.tsx`, `WidgetToolButton.tsx` | **REBUILD** | Widget podle vize: informace, akce, odkaz na modul |
| `ImagePreview.tsx` | **KEEP** | Správná práce s object URL |
| `MetadataList.tsx`, `PageCapture.tsx` | **REBUILD** | Nahradí je komponenty Preflight a Side Panelu |

### 6.4 Datová vrstva

| Část | Kategorie | Zdůvodnění |
|---|---|---|
| IndexedDB `axo-site-search` | **MIGRATE** (data) / **REBUILD** (kód) | Uložené stránky převést do nového schématu jednorázovou migrací |
| `localStorage` rozložení Dashboardu | **REBUILD** | Nové widgety, starý klíč se ignoruje |
| Historie barev ve dvou úložištích | **REFACTOR** | Jediný zdroj: `chrome.storage.local` v rozšíření, web jen zobrazuje |

### 6.5 Extension infrastruktura

| Část | Soubor | Kategorie | Zdůvodnění |
|---|---|---|---|
| Čtení DOM stránky | `extension/collect.js` | **REFACTOR** | Obecná část zůstane. O2 karty se řídí konfigurací adaptéru, ne natvrdo. |
| Screenshot (orchestrace, stránka) | `extension/screenshots.js`, `screenshotPage.js` | **KEEP** | Otestované nativně, včetně oprávnění `activeTab` |
| Pipeta | `extension/colorPicker.js` | **KEEP** | Otestovaná nativně |
| Stahování obrázků | `extension/webImages.js` | **KEEP** | Limity, timeouty, bez cookies |
| Crawler | `extension/sitePages.js` | **REFACTOR** | Host a neveřejné cesty z konfigurace adaptéru místo konstant |
| Service worker, port handler | `extension/background.js` | **REFACTOR** | Rozdělit na router zpráv a moduly schopností. Zachovat kontroly odesílatele. |
| Manifest | `extension/manifest.json` | **REFACTOR** | Přidat `side_panel`, oprávnění `sidePanel`, optional hosts. Zachovat `key`, tedy stejné ID rozšíření. |
| Ikony | `extension/icons/` | **KEEP** | |

### 6.6 Designový systém a konfigurace projektu

| Část | Kategorie | Zdůvodnění |
|---|---|---|
| `styles.css` | **REBUILD** | Tokeny, světlý a tmavý režim, akcent. Pravidla hlavičky a gridu se přenesou podle potřeby. |
| Stylové konstanty v obrazovkách | **REMOVE** | Nahradí je komponenty `ui/*` |
| Vite, TypeScript, Tailwind konfigurace | **KEEP** | Přidat jen druhý vstup (`panel.html`) |
| `.github/workflows/build.yml`, `extension.yml` | **KEEP** | Fungují. Doplní se jen cesty nových souborů. |
| `scripts/check-bridge.mjs`, `check-qr.mjs` | **REFACTOR** | Rozdělit na sdílený harness a soubory podle oblastí. Testované chování zachovat. |
| `scripts/package.mjs` | **KEEP** | |
| `vercel.json` | **REMOVE** | Nasazení na Vercel je vypnuté, soubor nic nedělá |
| `docs/image-workspace.md` | **REMOVE** (archivovat v historii git) | Historický plán, neodpovídá stavu |
| `README.md` | **REFACTOR** | Aktualizovat podle nové architektury |

---

## 7. Recommended Strategy

### Varianta C – Clean Core + Migration ve stávajícím repozitáři

**Proč je nejvhodnější:**
1. **Nové věci, které vize vyžaduje, jsou základy:** router, datová vrstva, protokol, designový systém a nové plochy (Panel, Overlay). Postavit je čistě je levnější než je vplétat do živého kódu.
2. **Hodnotná logika (cca 55 % kódu) se přenese beze změny** nebo s malou úpravou rozhraní (kap. 6.1, 6.5) a s ní i její testy.
3. **Současná verze běží až do dosažení parity.** Uživatel nepřijde o žádný funkční nástroj.
4. **Stejný repozitář, CI, GitHub Pages i ID rozšíření:** žádná nová infrastruktura a žádná ruční instalace navíc.

**Proč ne A:** stálá kompatibilita se starým UI, které celé projde redesignem. Dlouhý přechodný stav a více regresí v živé verzi.
**Proč ne B:** zahodila by ověřenou logiku a testy v reálném prohlížeči. Nejdelší a nejrizikovější cesta.

**Co zachovat:** viz kap. 6. Všechny čisté knihovny, extension moduly pro screenshot, pipetu, obrázky a crawler, model obrázku, CI a e2e harness.
**Co vytvořit znovu:**
- shell a navigaci;
- Dashboard a Settings;
- datovou vrstvu;
- Bridge v2 klient a router zpráv;
- designový systém;
- Side Panel, Overlay a doménové adaptéry (nové).

---

## 8. Target Architecture

Princip: **nejjednodušší řešení, které pokryje vizi**. Žádný backend, žádný monorepo nástroj a žádné frameworky navíc kromě designového systému a databázové knihovny.

### 8.1 Struktura projektu

```
src/
  app/                    shell, router (hash), navigace, layouty, vstupy
    main.tsx              AXO App (index.html)
    panel.tsx             obsah Side Panelu (panel.html, hostovaný)
  ui/                     designový systém: tokeny + komponenty (Button, Input, Tabs, Dialog, Card, Badge…)
  core/
    bridge/               typovaný klient Bridge v2, protokol (sdílené typy), kompatibilita verzí
    data/                 Dexie schéma, migrace, repozitáře (pages, assets, links, images, scans…)
    page/                 služba „aktuální stránka“ (výběr, analýza, synchronizace App ↔ Panel)
    services/             crawler-orchestrace, indexer, hledání, preflight engine
    domains/
      types.ts            rozhraní DomainAdapter
      o2/                 O2 adapter (hosty, neveřejné cesty, asset ID, komponenty, ceny, CMS odkazy)
  modules/                AXO Core: dashboard, brain, xray, preflight, workspace, settings (+ později impact, radar, seo, history)
  tools/                  AXO Tools: qr, images (web, converter, screenshot, editor), color, …
extension/
  manifest.json
  background/             router zpráv + moduly schopností (tabs, page, fetch, images, screenshots, color, overlay, panel)
  content/                collect.js, screenshotPage.js, overlay.js (generický engine)
  panel.html              hostitel Side Panelu (iframe na hostovaný panel)
scripts/                  e2e harness + testy podle oblastí
```

### 8.2 Odpovědnosti vrstev

| Vrstva | Odpovídá za | Nesmí |
|---|---|---|
| `ui` | Vzhled, přístupnost, tokeny | Znát data nebo most |
| `modules`, `tools` | Obrazovky a interakce | Přímo volat IndexedDB nebo `chrome.runtime` |
| `core/services` | Pracovní procesy (sken, index, preflight) | Vykreslovat UI |
| `core/data` | Schéma, verze, dotazy, migrace | Obsahovat doménová pravidla |
| `core/domains` | Specifika webu (O2) | Obsahovat obecnou logiku |
| `core/bridge` | Jediný kanál k rozšíření | Obsahovat logiku modulů |
| `extension` | Schopnosti prohlížeče: karty, DOM, fetch, snímky, overlay, panel | Obsahovat produktovou logiku nebo pravidla webu natvrdo |

### 8.3 AXO Core a AXO Tools

- **Core** (`modules/`) sdílí datovou vrstvu a službu aktuální stránky. Pořadí: Web Brain → Preflight → X-Ray → Workspace → Impact, Radar → Time Machine → SEO Intelligence → Ask AXO.
- **Tools** (`tools/`) jsou samostatné utility. Mezi sebou si předávají `WorkspaceImage` přes jednoduchou službu „předat do nástroje“ místo dnešních callbacků přes `App.tsx`. V navigaci jsou pod **Tools**, na Dashboardu jako **Quick Tools**.

### 8.4 Společná datová vrstva

- **Úložiště:** IndexedDB na originu `https://iriskax.github.io`, přístup přes Dexie.js (verzované schéma, migrace, indexy).
- **Sdílení s Side Panelem:** Panel načítá hostovanou stránku `panel.html` v iframe ve stránce rozšíření.
  - **Ověřeno pokusem** (Chrome for Testing 158, izolované dočasné rozšíření mimo repozitář): iframe uvnitř `chrome-extension://` stránky, k jejímuž webu má rozšíření `host_permissions`, četl hodnotu, kterou do IndexedDB zapsala běžná karta téhož webu.
  - Odpovídá to dokumentaci Chrome k úložišti rozšíření.
  - Side Panel samotný jsem neotevírala (headless Chrome ho nemá). Je to ale stejný typ stránky rozšíření. Ověření ve skutečném panelu je první krok fáze 0.
- **Overlay nemá přímý přístup k DB.** Dostává data přes rozšíření od App nebo Panelu (kap. 8.5).
- **Hledání:** zpočátku zachovat současný lineární algoritmus, změřený na ~2 000 stránkách. Až měření prokáže potřebu, přidat MiniSearch ve Web Workeru.

**Schéma v1 (AXO 0.2):**

| Tabulka | Klíč / indexy | Obsah |
|---|---|---|
| `domains` | `id` | host, adapter, nastavení skenu |
| `pages` | `url`, `domainId`, `status`, `fetchedAt` | stav, HTTP status, title, canonical, robots, hash obsahu, zdroj dat (HTML/DOM), čas |
| `pageContent` | `url` | sekce textu, metadata, nadpisy, ALT, strukturovaná data (oddělené kvůli výkonu výpisů) |
| `links` | `[from+to]`, `to` | odkazy mezi stránkami (příchozí i odchozí) |
| `images` | `url`, `assetId` | URL, formát, rozměry, výskyty |
| `assets` | `id`, `domainId` | asset ID (např. `a395069`), typ, poslední výskyt |
| `occurrences` | `[assetId+pageUrl]`, `pageUrl` | výskyt assetu nebo komponenty na stránce, selektor, zdroj |
| `scans` | `id`, `startedAt` | záznam skenu: rozsah, počty, chyby, verze adaptéru |
| `settings` | `key` | uživatelské preference, rozložení Dashboardu |

Další verze schématu (mimo 0.2): `snapshots`, `issues`, `rules`, `projects`, `tasks`.

Každý záznam nese **zdroj a čas** (`source`, `fetchedAt`). Vize to požaduje pro transparentnost aktuálnosti indexu.

### 8.5 Komunikace App ↔ Side Panel ↔ Overlay

```
 AXO App (karta, github.io) ─┐   stejný origin: IndexedDB + BroadcastChannel('axo')
 Side Panel (iframe, github.io) ─┘
        │  chrome.runtime port (externally_connectable, Bridge v2)
        ▼
 Service worker (router zpráv, schopnosti)
        │  chrome.scripting / chrome.tabs.sendMessage
        ▼
 Overlay + collect (content scripts v analyzované stránce)
```

- **App ↔ Panel:** BroadcastChannel pro události (vybraná stránka, dokončený sken, otevřít detail). Data čtou oba z IndexedDB.
- **Web ↔ rozšíření:** jeden port. Zprávy mají společný formát `{ v: 2, id, type, payload }` a sdílenou definici typů a validace v jednom souboru, generovaném nebo kopírovaném do rozšíření při buildu.
  - Kontrola odesílatele se rozšíří o iframe panelu: origin a cesta `panel.html`, rámec uvnitř stránky rozšíření.
- **Overlay:** content script s uzavřeným Shadow DOM. Přijímá **data**: seznam prvků (selektor nebo obdélník, popisek, závažnost) a režim vrstvy. Neobsahuje doménovou logiku, takže nové vrstvy a pravidla nevyžadují nové rozšíření.

### 8.6 Extension infrastruktura

- **Service worker:**
  - `background/router.js` validuje odesílatele a zprávu a předá ji modulu;
  - moduly v `background/*.js` mají každý jednu schopnost;
  - stav, který musí přežít uspání workeru, ukládá do `chrome.storage.session`.
- **Content scripts** zůstávají vkládané na vyžádání (`executeScript`). Pro Overlay se přidá jen soubor `content/overlay.js`. Nejsou žádné stálé content scripts na všech stránkách.
- **Oprávnění:**
  - stávající zůstávají;
  - přibude `sidePanel`;
  - povinné hosty: `https://iriskax.github.io/*` a domény adapterů (O2);
  - ostatní weby přes `optional_host_permissions` s žádostí v UI při prvním použití nástroje na cizím webu. Tím se splní požadavek na minimální oprávnění.
- **Kompatibilita:** web zjistí verzi a seznam schopností (`capabilities`) z `AXO_HELLO` místo porovnávání čísel verzí na více místech.
- **Aktualizace:** rozšíření se mění jen při nové schopnosti. Vydání zůstává automatické (`extension.yml`). Uživatel jednou rozbalí nový ZIP a klikne „Načíst znovu“.

### 8.7 Domain Adapters

```ts
interface DomainAdapter {
  id: string                      // 'o2'
  hosts: string[]                 // ['www.o2.cz']
  isPublicPath(url: URL): boolean // neveřejné a objednávkové části
  sitemaps(): string[]
  assetIds(source: { url?: string; html?: string }): string[]  // např. /-a(\d+)/
  components?: ComponentRule[]    // deklarativní selektory komponent (předávají se Overlay a collect)
  offerCards?: OfferCardRule      // dnešní .d3-tariff pravidla
  cmsLink?(assetId: string): string | undefined
  rules?: ContentRule[]           // firemní pravidla pro Radar a Preflight
}
```

- Adapter žije v hostované aplikaci (`core/domains/o2`). Rozšíření dostává jen jeho **deklarativní část** (hosty, cesty, selektory) jako data.
- **Obecné jádro nezná O2.** Další web je nový soubor v `core/domains/`.

### 8.8 Designový systém

- Tokeny v CSS proměnných (Tailwind v4 `@theme`):
  - neutrální škála;
  - akcent `#8C00FF`;
  - stavové barvy (OK, varování, chyba, neověřeno);
  - radius, mezery;
  - světlý a tmavý režim přes `data-theme`.
- Komponenty v `src/ui/` podle vzoru shadcn/ui (kód v repozitáři, ne knihovna): Button, IconButton, Input, Select, Checkbox, Tabs, Dialog, Card, Badge, Tooltip, Toast, EmptyState.
  - Závislosti Radix ke schválení; alternativa bez Radix = nativní `<dialog>` a vlastní taby (už existují).
- Jeden jazyk UI: čeština.
- Ověření kontrastu a ovládání klávesnicí jako součást Definition of Done.

### 8.9 Budoucí rozšiřování

| Přidávám | Kde | Mění se rozšíření? |
|---|---|---|
| Nový Core modul | `modules/<název>` + tabulky ve schématu (nová verze) | Ne |
| Nový nástroj | `tools/<název>` | Jen pokud potřebuje novou schopnost prohlížeče |
| Nový web | `core/domains/<web>` | Ne (jen host ve volitelných oprávněních) |
| Nová vrstva X-Ray | Data pro overlay engine | Ne |
| Externí integrace | `core/integrations/<služba>` + OAuth PKCE | Ne. Tajné klíče vyžadují backend (fáze 7). |

---

## 9. Migration or Implementation Plan

Každá fáze končí ověřením v reálném Chromu a samostatným nasazením. Současná verze zůstává dostupná, dokud ji nová nenahradí.

**Fáze 0 – Ověření (cca 1 týden)**
1. Side Panel: stránka rozšíření s iframe na hostovanou stránku. Ověřit sdílenou IndexedDB, BroadcastChannel a port do rozšíření z iframe přímo v Side Panelu (rozšíření pro test, nenasazované).
2. O2 asset ID: zmapovat, kde jsou v DOM a v HTML (URL obrázků jsou ověřené, komponenty zatím ne). Zjistit, zda existují stabilní identifikátory komponent.
3. Overlay: prototyp Shadow DOM zvýraznění na 3 typech stránek O2 (výkon, rolování, sticky prvky).
4. Rozhodnutí o závislostech: Dexie.js, shadcn/Radix (seznam balíčků a velikost).
5. Vytvořit značku `axo-0.1-stable` na současném `main`.

**Fáze 1 – Core Foundation (2–3 týdny)**
- Nové vstupy webu vedle současné aplikace. Nová verze na `…/AXO-App/next/`, stará na `…/AXO-App/`.
- Router, navigace (Dashboard, Tools, Workspace, Settings), designový systém, tmavý režim.
- Datová vrstva v1 a migrace `axo-site-search`.
- Bridge v2 v rozšíření s kompatibilitou protokolu 2, takže stará aplikace dál funguje.
- Přenos Tools (QR, obrázky, konvertor, screenshot, editor, pipeta) na nové UI komponenty. Logika beze změny, stávající e2e testy přepojené na nové selektory.

**Fáze 2 – Vision MVP (3–4 týdny)**
- Side Panel (Overview, SEO, Links, Images), služba aktuální stránky, O2 adapter.
- Základní X-Ray (nadpisy, odkazy, obrázky, assety), základní Preflight s exportem.

**Fáze 3 – Web Brain (2–3 týdny)**
- Indexace stránek, odkazů, obrázků a assetů, Global Search, detail stránky a assetu.

**Přepnutí:** když `next/` pokryje všechny současné nástroje (kontrolní seznam v kap. 11) a projde e2e testy, přesune se na `/AXO-App/` a stará verze se odstraní. Data Hledání se zmigrují automaticky při prvním spuštění.

**Zachování funkčnosti současných nástrojů:**
- logika nástrojů se jen přesouvá;
- stávající e2e testy každého nástroje musí projít i v nové verzi;
- staré UI zůstává nasazené až do přepnutí.

**Obnovení původní stabilní verze:**
- Větev `backup/pre-audit-2026-12-07` a značka `axo-0.1-stable` (vznikne ve fázi 0).
- Web: revert na `main` nebo nasazení značky. Pages se nasadí automaticky.
- Rozšíření: release v0.5.0 zůstává stažitelný a Bridge v2 je zpětně kompatibilní s protokolem 2.

---

## 10. Risks and Mitigation

| Riziko | Pravděpodobnost | Dopad | Opatření |
|---|---|---|---|
| Chrome změní chování úložiště pro iframe ve stránkách rozšíření | Nízká | Vysoký | Je to zdokumentované chování. Záložní plán: přesun databáze do originu rozšíření a App jako stránka rozšíření (vyžaduje aktualizace rozšíření při změnách UI). |
| Side Panel v iframe nebude mít v panelu stejné chování jako ověřená stránka | Nízká | Střední | Fáze 0, bod 1 |
| Asset ID a komponenty O2 nejsou spolehlivě v DOM | Střední | Vysoký (X-Ray, Impact) | Fáze 0, bod 2. Případně jen URL obrázků a HTML atributy. Vize připouští „dostupné identifikátory“. |
| Indexace běží jen při otevřeném AXO | Jistá | Střední | Transparentně zobrazit rozsah a čas indexu. Automatický monitoring je ve vizi až s backendem (fáze 7). |
| Objem dat (snapshoty, celé texty) | Střední | Střední | Oddělit `pageContent`, sledovat kvótu (`navigator.storage.estimate`), mazání po doménách |
| Regrese nástrojů při přenosu | Střední | Střední | E2e testy v Chromu jako brána nasazení, stará verze běží do přepnutí |
| Rozšíření potřebuje ruční aktualizaci | Jistá (občas) | Nízký | Tenké rozšíření řízené daty. Změny jen při nové schopnosti. Automatické vydání. Aplikace upozorní na novou verzi. |
| Externí integrace (GSC, Adobe) bez backendu | Vysoká | Střední | Mimo 0.2, vyžaduje rozhodnutí o zpracování firemních dat |
| Rozsah vize překročí kapacitu | Vysoká | Vysoký | Pravidlo vize č. 9: fázi dokončit a ověřit před další |

---

## 11. Definition of Done

**Pro schválení tohoto rozhodnutí:**
- [ ] Schválena strategie C.
- [ ] Schválen princip „hostované UI, tenké rozšíření“ a umístění databáze.
- [ ] Rozhodnuto o závislostech (Dexie.js, shadcn/Radix).
- [ ] Schválen rozsah AXO 0.2 (fáze 0–3).

**Pro AXO 0.2 Foundation (fáze 1):**
- [ ] Router s hlubokými odkazy, navigace podle vize, obnovení stránky zachová obrazovku.
- [ ] Designový systém: tokeny, světlý a tmavý režim, akcent `#8C00FF`, sdílené komponenty. V obrazovkách nezůstanou stylové konstanty.
- [ ] UI jednotně v češtině.
- [ ] Datová vrstva v1 s migrací uložených dat Hledání bez ztráty.
- [ ] Bridge v2 s jednou definicí protokolu, zpětně kompatibilní s protokolem 2.
- [ ] Všechny současné nástroje fungují v nové verzi:
  - Metadata, OG, nadpisy, odkazy, strukturovaná data;
  - indikátor indexovatelnosti, výběr URL;
  - obrázky z webu, konvertor, screenshot, editor;
  - QR, pipeta, hledání frází.
- [ ] Všechny stávající e2e testy prošly (přepojené na nové UI) a přibyly jednotkové testy čisté logiky.
- [ ] Ověřeno na skutečných veřejných stránkách O2.cz. Co ověřit nelze, je výslovně uvedeno.
- [ ] Výkon nejméně na úrovni současné verze (první vykreslení < 300 ms, žádný růst paměti při přepínání).
- [ ] Dashboard bez vertikálního scrollu v rozlišeních 1366 × 768, 1366 × 657, 1280 × 800 a 1920 × 1080.
- [ ] README a tento dokument aktualizované. Značka `axo-0.1-stable` existuje a postup obnovení je ověřený.
