# AXO – Start here

Stav 20. 12. 2026 · [Pravidla](AGENTS.md) · [Rozhodnutí](DECISIONS.md) · [Plán](ROADMAP.md) · [Živé úkoly](https://github.com/irisKaX/AXO-App/issues) · [PR](https://github.com/irisKaX/AXO-App/pulls)

## Current

**Vydáno [v0.6.35](https://github.com/irisKaX/AXO-App/releases/tag/v0.6.35) · Rozpracováno [v0.7.0 Visual Identity #128](https://github.com/irisKaX/AXO-App/issues/128) · Web Brain pozastaven.** AXO dnes pokrývá práci s jednou stránkou od sběru přes kontrolu po zpracování podkladů. Celowebový přehled, projekty, historie změn a automatický dohled zůstávají před námi. Číslo ZIPu nevyjadřuje dokončení stejnojmenného produktového milníku.

### UX/UI revize · analytické výstupy předány 20. 12. 2026

- **#130 Codex:** [funkční mapa](https://github.com/irisKaX/AXO-App/issues/130#issuecomment-7885687657) předána pro `5aa300a`; 11 widgetů, 29 velikostních variant, 10 kritických regresních přechodů. Rozlišuje přímé ověření, CI, kód a neověřené chování. Čeká na vyhodnocení, nikoli implementaci.
- **#131 Claude:** [nezávislý UX audit](https://github.com/irisKaX/AXO-App/issues/131#issuecomment-7885713575) předán pro stejnou revizi. Dva hlášené P1: nesourodé hodnocení nabídek a počtů mezi moduly; widget Preflight může po navigaci ukazovat výsledek jiné URL bez výstrahy. P2/P3: nejasný rozsah Hledání, jazyk a oprávnění, dílčí verdikt, přístupnost a navigace. Nálezy podle reportu, nikoli nezávislé technické potvrzení PM; příčiny a rozsah oprav otevřené. Hlášené P1 jsou blokací vydání do vyřešení. Ověření skutečného Side Panelu, macOS/Windows a dialogu Chrome zůstává otevřené.
- **Schválené navazující úkoly** · [Claude #132](https://github.com/irisKaX/AXO-App/issues/132) připraví tři klikací varianty navigace. [Codex #133](https://github.com/irisKaX/AXO-App/issues/133) nezávisle prověří kontext, hodnocení nabídek, jednotky počtů a dílčí verdikt. Obě zadání jsou připravená na společném základu `5aa300a`. Převzetí ověř v příslušném issue. Volba navigace, opravy a vydání zůstávají otevřené.
- **Web Brain #77:** [upřesnění Iris](https://github.com/irisKaX/AXO-App/issues/77#issuecomment-7885572857): první fáze přesná souvislá fráze a přesné CMS ID assetu; výstup seznam různých URL s transparentním pokrytím a aktuálností. Před Workspace, technické práce stále pozastavené; bezpečný zdroj veřejného obsahu nedoložen.

### Testovací základ

[PR #129](https://github.com/irisKaX/AXO-App/pull/129) na `5aa300a` zahrnuje #124, #127, statický AXO Office a tři upravené widgety. [PR CI](https://github.com/irisKaX/AXO-App/actions/runs/50615269030) a [push CI](https://github.com/irisKaX/AXO-App/actions/runs/50615264291) prošly. [Společný ZIP v0.7.0](https://github.com/irisKaX/AXO-App/actions/runs/50615269030/artifacts/17362245817) má ověřený SHA-256 `aab9251cb732774f53460bda805babe65a565d24aafadc45c61656757d08389a`. Iris [přijímá vzhled Dashboardu jako základ](https://github.com/irisKaX/AXO-App/issues/128#issuecomment-7885389436). Převzetí celého balíku zůstává otevřené.

Revize zatím zahrnuje pouze analýzu a návrh struktury. Bez implementace, merge, pinu nebo vydání.

## Co je dostupné

| Oblast | Ve stabilní v0.6.35 | Co zbývá nebo je mimo stabilní vydání |
| --- | --- | --- |
| Jádro a data | Nativní MV3, Collector, Bridge, lokální IndexedDB/Dexie, předvolby, přenos dat, přístup k webům na vyžádání | Rozlišovat živý DOM, uložený sběr, náhled CMS a skutečně ověřený zdroj. Identita CMS a hranice hlavního obsahu mají známé limity [#32](https://github.com/irisKaX/AXO-App/issues/32). |
| Dashboard | Volba stránky, upravitelná mřížka a stavy widgetů, rychlé akce, propojení s kontrolami | Přenést vzhled a pohyb na reálné prvky ve všech variantách. [Živá kancelář](https://github.com/irisKaX/AXO-App/issues/105#issuecomment-7849796023) s pracujícím AXO a světlem podle času je samostatný budoucí záměr. V #129 je dočasně stejný obrázek Brumlovky pro den i noc. |
| Page Inspector | 10 sekcí včetně metadat, nadpisů, odkazů, obrázků, nabídek, strukturovaných dat a Assetů | #124 sjednocuje výšku panelů, upravuje texty, galerii, práci s ALT a překryv při scrollování. U uloženého sběru může náhled z URL ukázat dnešní soubor. |
| Preflight | Volitelný rozsah, verdikt, nálezy, důkazy a responzivní náhledy | #124 přidává priority a první doporučený krok. Odborné UX posouzení obou modulů zůstává v #94. Neověřený údaj nesmí působit jako úspěšná kontrola. |
| X-Ray a Side Panel | Vrstvy nad stránkou, detail vybraného prvku a přechod do Inspectoru | Při integraci hlídat konkrétní opakovaný výskyt včetně menu a patičky. Další úpravy Side Panelu odloženy. |
| Quick Tools | WebP, Screenshot, Editor, QR a PDF v docku. Předání do Editoru, exporty, práce s obrázky | Rozšířené QR je v #127. Nativní pipeta v záhlaví zůstává na macOS vypnutá [#44](https://github.com/irisKaX/AXO-App/issues/44). |
| Nastavení | Správa přístupů a lokálních dat, výchozí výběr pouze mezipaměti, zvlášť soubory a předvolby | Zachovat při aktualizaci. První veřejná verze má fungovat [bez účtu](https://github.com/irisKaX/AXO-App/issues/103#issuecomment-7840450442). |
| Hledání a Workspace | Stávající Hledání, lokální data a navigace do [prázdného Workspace](https://github.com/irisKaX/AXO-App/blob/ef81c51/src/modules/workspace/Workspace.tsx) | Chybí spolehlivý celowebový index, společné vyhledávání podle ID assetu, projekty, úkoly a aktivní oznámení. |

## Otevřená práce a rozhodnutí

Stav PR sám o sobě neurčuje, co už uživatel má.

- **[#94](https://github.com/irisKaX/AXO-App/issues/94) / [#124](https://github.com/irisKaX/AXO-App/pull/124)** · 890839c, testovací v0.6.36. [Ověřeno](https://github.com/irisKaX/AXO-App/issues/94#issuecomment-7849074934), [Iris převzala s výhradami](https://github.com/irisKaX/AXO-App/issues/94#issuecomment-7849214981). V #128 zachovat výsledky, další velké UX kolo odloženo.
- **[#126](https://github.com/irisKaX/AXO-App/issues/126) / [#127](https://github.com/irisKaX/AXO-App/pull/127)** · 538a378, testovací v0.6.37. [Codex předal](https://github.com/irisKaX/AXO-App/issues/126#issuecomment-7849972044) 20 stylů, 20 vzorů, 16 palet, úpravu rohů, log a lokální kontrolu exportu. [PR CI](https://github.com/irisKaX/AXO-App/actions/runs/50361875004) a [push CI](https://github.com/irisKaX/AXO-App/actions/runs/50361865682) prošly. U vlastní kombinace Sloupky / Polštář / Čtverec při 450 px jednou selhalo čtení jsQR. Průhlednost testována na bílé. Telefon, tisk a praktické převzetí QR zůstávají otevřené.
- **[#125](https://github.com/irisKaX/AXO-App/issues/125)** · [Galerie 265a376](https://github.com/irisKaX/AXO-App/tree/265a376/tools/widget-gallery) je samostatná [ověřená reference](https://github.com/irisKaX/AXO-App/issues/125#issuecomment-7849720951) pro 11 widgetů, 29 velikostních variant a 55 stavů. Do aplikace nepatří ukázková data ani simulované akce.
- **[#128](https://github.com/irisKaX/AXO-App/issues/128)** · AXO Light v celé hlavní aplikaci. Bílé karty na bílé ploše, měkké stíny, vlastní identita AXO, [14 textových stylů](https://github.com/irisKaX/AXO-App/issues/103#issuecomment-7844101220), [Lucide](https://github.com/irisKaX/AXO-App/issues/103#issuecomment-7848053730) v ovládání, [Glossy](https://github.com/irisKaX/AXO-App/issues/103#issuecomment-7846365623) v docku bez opakování na widgetech. [Pravidla ovládání](https://github.com/irisKaX/AXO-App/issues/103#issuecomment-7843966031). Dark Mode odložený, preferovaný směr Orbit Graphite s fialovou.
- **[#122](https://github.com/irisKaX/AXO-App/issues/122)** · Body 1–2 jsou přes #123 na vývojové větvi, [integrace prošla](https://github.com/irisKaX/AXO-App/actions/runs/50357216181). [Měření](https://github.com/irisKaX/AXO-App/issues/122#issuecomment-7848706401) ukázalo zkrácení plného PR z 6:59 na 5:22 za cenu 100 sekund práce runnerů navíc. Zrychlená cesta platí pouze pro PROJECT_STATE a DECISIONS. Při dalším schváleném vydání ověřit dopad na main, Pages a celý release. Bod 3 odložen. [#107](https://github.com/irisKaX/AXO-App/pull/107#issuecomment-7848148724) opravilo test WebP na vývojové větvi, funkce aplikace se nezměnily.
- **[#47](https://github.com/irisKaX/AXO-App/issues/47) / [#77](https://github.com/irisKaX/AXO-App/issues/77)** · [Pozastaveno Iris](https://github.com/irisKaX/AXO-App/issues/47#issuecomment-7737439133). Diagnostický draft [#80](https://github.com/irisKaX/AXO-App/pull/80) má syntetické ověření 40/40. [Reálný pokus](https://github.com/irisKaX/AXO-App/issues/77#issuecomment-7735911827) načetl 0/40 za 30 s. [Přesměrování na CAS](https://github.com/irisKaX/AXO-App/issues/47#issuecomment-7737030399) je doloženo, příčina nevyjasněná. Sitemap dokládá adresy, dostupnost anonymního obsahu zůstává neověřená. Bez dalšího výzkumu nebo implementace do rozhodnutí Iris.
- **Historické PR** · [#90](https://github.com/irisKaX/AXO-App/pull/90) má pokračování ve [vydané v0.6.9](https://github.com/irisKaX/AXO-App/issues/89#issuecomment-7773344489), [#113](https://github.com/irisKaX/AXO-App/pull/113) bylo funkčně převzato společnou [integrací #120](https://github.com/irisKaX/AXO-App/pull/120). Nezařazovat znovu do balíku. Před případným administrativním uzavřením ověřit zbývající rozdíly.

## Podmínky jednoho společného převzetí

1. CI blokace #129 odstraněna a přesný ZIP s SHA-256 doložen. Praktické převzetí celého balíku nepotvrzeno; nejprve vyhodnotit a vyřešit dva P1 hlášené v #131. Žádné vydání před splněním podmínek.
2. Dashboard při 1366 × 768 bez scrollu, zachované uživatelské rozložení a stavy. Screenshot má obě volby, WebP funkční přetažení. Zkontrolovat fokus, omezený pohyb a dlouhé české texty.
3. Zkontrolovat návaznosti po spojení větví. Jedna žádost o přístup, správný výskyt z X-Ray, galerie bez překryvu, stejný rozsah a verdikt Preflightu po návratu z Dashboardu.
4. U QR zkontrolovat předání z Dashboardu, čitelnost skutečného exportu telefonem v cílové velikosti a známou kombinaci při 450 px. Tisk evidovat samostatně podle skutečného ověření. Nepovažovat CI za praktické převzetí.
5. U kandidáta pro vydání zachovat kontrolu dat, oprávnění, instalace, aktualizace, návratu na předchozí verzi a shody balíčku. Zohlednit riziko změn workflow z #123 podle [postupu](docs/WORKFLOW.md).

## Ověření a historie

- [Vydání v0.6.35](https://github.com/irisKaX/AXO-App/issues/118#issuecomment-7847280790) přes #120 a [#121](https://github.com/irisKaX/AXO-App/pull/121) na `ef81c51`. [Publikace](https://github.com/irisKaX/AXO-App/actions/runs/50341554067) a [Pages](https://github.com/irisKaX/AXO-App/actions/runs/50341553776) prošly. #105, #114, #116 a #118 jsou uzavřené.
- Audit porovnal strom tagu s `main` na `a34f225`. Lišily se pouze tři dokumenty. Lokální sestavení tagu je bajtově shodné s vydaným ZIPem (408 610 B). SHA-256 `2ffa40b2174f29d34bf85ebfdaad923484c736791785e552d9e5182bdda5255f`.
- Na `ef81c51` a `f274863` prošla instalace závislostí, kontrola typů, sestavení, integrita ZIPu a vykreslení 13 cest v izolovaném prohlížeči Chromium při 1366 × 768 bez chyb JavaScriptu a přetečení dokumentu. Test se týkal lokálního rozhraní bez nativního spojení. Nepokrývá živé O₂, macOS, interakce se všemi stavy ani budoucí finální vzhled.
- [Úplná předchozí evidence](https://github.com/irisKaX/AXO-App/blob/a34f225594e1f28c964f459f06f6f1f641985c08/PROJECT_STATE.md) obsahuje historická vydání, dřívější limity a předávací protokoly. [Produktové milníky](ROADMAP.md) a [vize](PRODUCT_VISION.md) vedou dlouhodobý plán.

## Start a session
Read AGENTS.md, this file on main and the assigned issue including recent comments and recorded Iris acceptance. Reconcile live PR/CI and user confirmations with this summary before assigning work; newer verified evidence supersedes stale descriptions. PM owns keeping this summary current after material status changes, approvals and handoffs, with links to evidence; do not request duplicate tests without a relevant change or reason. Confirm explicitly approved package, live branch/PR and owner before acting. No new package, merge or publication without authorization. Use isolated synthetic test data; never put private data in this repository.
