# AXO – Start here

Audit 18. 12. 2026 · [Pravidla](AGENTS.md) · [Rozhodnutí](DECISIONS.md) · [Plán](ROADMAP.md) · [Živé úkoly](https://github.com/irisKaX/AXO-App/issues) · [PR](https://github.com/irisKaX/AXO-App/pulls)

## Current

**Vydáno [v0.6.35](https://github.com/irisKaX/AXO-App/releases/tag/v0.6.35) · Rozpracováno [v0.7.0 Visual Identity #128](https://github.com/irisKaX/AXO-App/issues/128) · Web Brain pozastaven.** AXO dnes pokrývá práci s jednou stránkou od sběru přes kontrolu po zpracování podkladů. Celowebový přehled, projekty, historie změn a automatický dohled zůstávají před námi. Číslo ZIPu nevyjadřuje dokončení stejnojmenného produktového milníku.

### Nejbližší výsledek

[Claude převzala #128](https://github.com/irisKaX/AXO-App/issues/128#issuecomment-7849951929). Na větvi `claude/visual-identity-128` je [společný základ f274863](https://github.com/irisKaX/AXO-App/commit/f274863645493fa8545082311380858bb0c9eede) z `axo-0.3-polish` (47a14ef), #124 a #127. Společný manifest uvádí 0.7.0. V této revizi má aplikace stále původní základní téma. Dokončení vizuální změny, PR a předání výsledného ZIPu čekají na Claude.

Schválená je implementace a jeden společný test. Zachovat funkce, data, oprávnění a vlastní rozložení. Bez změny sdílených větví vývojářem, merge PR, release pinu či publikace. Vydání vyžaduje samostatný souhlas Iris ke konkrétní verzi a SHA-256 podle [AGENTS.md](AGENTS.md).

## Co je dostupné

| Oblast | Ve stabilní v0.6.35 | Co zbývá nebo je mimo stabilní vydání |
| --- | --- | --- |
| Jádro a data | Nativní MV3, Collector, Bridge, lokální IndexedDB/Dexie, předvolby, přenos dat, přístup k webům na vyžádání | Rozlišovat živý DOM, uložený sběr, náhled CMS a skutečně ověřený zdroj. Identita CMS a hranice hlavního obsahu mají známé limity [#32](https://github.com/irisKaX/AXO-App/issues/32). |
| Dashboard | Volba stránky, upravitelná mřížka a stavy widgetů, rychlé akce, propojení s kontrolami | Přenést vzhled a pohyb na reálné prvky ve všech variantách. [Živá kancelář](https://github.com/irisKaX/AXO-App/issues/105#issuecomment-7849796023) s pracujícím AXO a světlem podle času je samostatný budoucí záměr. Současné denní a noční ilustrace jsou provizorní. |
| Page Inspector | 10 sekcí včetně metadat, nadpisů, odkazů, obrázků, nabídek, strukturovaných dat a Assetů | #124 sjednocuje výšku panelů, upravuje texty, galerii, práci s ALT a překryv při scrollování. U uloženého sběru může náhled z URL ukázat dnešní soubor. |
| Preflight | Volitelný rozsah, verdikt, nálezy, důkazy a responzivní náhledy | #124 přidává priority a první doporučený krok. Odborné UX posouzení obou modulů zůstává v #94. Neověřený údaj nesmí působit jako úspěšná kontrola. |
| X-Ray a Side Panel | Vrstvy nad stránkou, detail vybraného prvku a přechod do Inspectoru | Při integraci hlídat konkrétní opakovaný výskyt včetně menu a patičky. Další úpravy Side Panelu odloženy. |
| Quick Tools | WebP, Screenshot, Editor, QR a PDF v docku. Předání do Editoru, exporty, práce s obrázky | Rozšířené QR je v #127. Nativní pipeta v záhlaví zůstává na macOS vypnutá [#44](https://github.com/irisKaX/AXO-App/issues/44). |
| Nastavení | Správa přístupů a lokálních dat, výchozí výběr pouze mezipaměti, zvlášť soubory a předvolby | Zachovat při aktualizaci. První veřejná verze má fungovat [bez účtu](https://github.com/irisKaX/AXO-App/issues/103#issuecomment-7840450442). |
| Hledání a Workspace | Stávající Hledání, lokální data a navigace do [prázdného Workspace](https://github.com/irisKaX/AXO-App/blob/ef81c51/src/modules/workspace/Workspace.tsx) | Chybí spolehlivý celowebový index, společné vyhledávání podle ID assetu, projekty, úkoly a aktivní oznámení. |

## Otevřená práce a rozhodnutí

Při auditu zůstává otevřeno sedm issues a pět PR. Stav PR sám o sobě neurčuje, co už uživatel má.

- **[#94](https://github.com/irisKaX/AXO-App/issues/94) / [#124](https://github.com/irisKaX/AXO-App/pull/124)** · 890839c, testovací v0.6.36. [Ověřeno](https://github.com/irisKaX/AXO-App/issues/94#issuecomment-7849074934), [Iris převzala s výhradami](https://github.com/irisKaX/AXO-App/issues/94#issuecomment-7849214981). V #128 zachovat výsledky, další velké UX kolo odloženo.
- **[#126](https://github.com/irisKaX/AXO-App/issues/126) / [#127](https://github.com/irisKaX/AXO-App/pull/127)** · 538a378, testovací v0.6.37. [Codex předal](https://github.com/irisKaX/AXO-App/issues/126#issuecomment-7849972044) 20 stylů, 20 vzorů, 16 palet, úpravu rohů, log a lokální kontrolu exportu. [PR CI](https://github.com/irisKaX/AXO-App/actions/runs/50361875004) a [push CI](https://github.com/irisKaX/AXO-App/actions/runs/50361865682) prošly. U vlastní kombinace Sloupky / Polštář / Čtverec při 450 px jednou selhalo čtení jsQR. Průhlednost testována na bílé. Telefon, tisk a praktické převzetí QR zůstávají otevřené.
- **[#125](https://github.com/irisKaX/AXO-App/issues/125)** · [Galerie 265a376](https://github.com/irisKaX/AXO-App/tree/265a376/tools/widget-gallery) je samostatná [ověřená reference](https://github.com/irisKaX/AXO-App/issues/125#issuecomment-7849720951) pro 11 widgetů, 29 velikostních variant a 55 stavů. Do aplikace nepatří ukázková data ani simulované akce.
- **[#128](https://github.com/irisKaX/AXO-App/issues/128)** · AXO Light v celé hlavní aplikaci. Bílé karty na bílé ploše, měkké stíny, vlastní identita AXO, [14 textových stylů](https://github.com/irisKaX/AXO-App/issues/103#issuecomment-7844101220), [Lucide](https://github.com/irisKaX/AXO-App/issues/103#issuecomment-7848053730) v ovládání, [Glossy](https://github.com/irisKaX/AXO-App/issues/103#issuecomment-7846365623) v docku bez opakování na widgetech. [Pravidla ovládání](https://github.com/irisKaX/AXO-App/issues/103#issuecomment-7843966031). Dark Mode odložený, preferovaný směr Orbit Graphite s fialovou.
- **[#122](https://github.com/irisKaX/AXO-App/issues/122)** · Body 1–2 jsou přes #123 na vývojové větvi, [integrace prošla](https://github.com/irisKaX/AXO-App/actions/runs/50357216181). [Měření](https://github.com/irisKaX/AXO-App/issues/122#issuecomment-7848706401) ukázalo zkrácení plného PR z 6:59 na 5:22 za cenu 100 sekund práce runnerů navíc. Zrychlená cesta platí pouze pro PROJECT_STATE a DECISIONS. Při dalším schváleném vydání ověřit dopad na main, Pages a celý release. Bod 3 odložen. [#107](https://github.com/irisKaX/AXO-App/pull/107#issuecomment-7848148724) opravilo test WebP na vývojové větvi, funkce aplikace se nezměnily.
- **[#47](https://github.com/irisKaX/AXO-App/issues/47) / [#77](https://github.com/irisKaX/AXO-App/issues/77)** · [Pozastaveno Iris](https://github.com/irisKaX/AXO-App/issues/47#issuecomment-7737439133). Diagnostický draft [#80](https://github.com/irisKaX/AXO-App/pull/80) má syntetické ověření 40/40. [Reálný pokus](https://github.com/irisKaX/AXO-App/issues/77#issuecomment-7735911827) načetl 0/40 za 30 s. [Přesměrování na CAS](https://github.com/irisKaX/AXO-App/issues/47#issuecomment-7737030399) je doloženo, příčina nevyjasněná. Sitemap dokládá adresy, dostupnost anonymního obsahu zůstává neověřená. Bez dalšího výzkumu nebo implementace do rozhodnutí Iris.
- **Historické PR** · [#90](https://github.com/irisKaX/AXO-App/pull/90) má pokračování ve [vydané v0.6.9](https://github.com/irisKaX/AXO-App/issues/89#issuecomment-7773344489), [#113](https://github.com/irisKaX/AXO-App/pull/113) bylo funkčně převzato společnou [integrací #120](https://github.com/irisKaX/AXO-App/pull/120). Nezařazovat znovu do balíku. Před případným administrativním uzavřením ověřit zbývající rozdíly.

## Podmínky jednoho společného převzetí

1. Claude doloží výslednou revizi, PR, jeden instalační ZIP, jeho SHA-256, snímky a neověřené scénáře. Ověřit společný výsledek v reálném rozšíření.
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
