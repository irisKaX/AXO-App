# AXO – Web Editor Operating System

Produktová vize z 10. 12. 2026, aktualizována 18. 12. 2026. Cílové scénáře přesahují aktuální funkce. [Stav implementace a vydání](PROJECT_STATE.md) je veden samostatně.

## 1. Vize
AXO je jednotné pracovní prostředí pro webové editory a SEO specialisty. Prozkoumávat, porozumět, naplánovat, zkontrolovat a vyhodnotit web. Není CMS ani vizuální editor webu. Úpravy obsahu probíhají v CMS.

**Hlavní produktová priorita (schváleno Iris 10. 12. 2026): Web Brain + X-Ray + Impact.** Web Brain vyhledá známé výskyty napříč webem, X-Ray ukáže konkrétní prvek a jeho identitu, Impact vyhodnotí dopady plánované změny a připraví pracovní checklist. Preflight ověřuje upravenou stránku před publikací; opakovaná kontrola Impact/Web Brain ověřuje provedení změn. Milník 0.5 je cílovým prvním uceleným pracovním tokem tohoto komba, nikoli příslibem úplnosti indexu nebo analytických integrací. Níže uvedené cílové schopnosti jsou referenční požadavky z původních poznámek Iris, nikoli tvrzení, že již fungují.

## 2. Pracovní prostředí
- AXO App má v horní navigaci Dashboard, Inspector, Preflight, X-Ray a Workspace. [Schválená úprava](https://github.com/irisKaX/AXO-App/issues/132#issuecomment-7892239001) zachová pořadí a přímý přístup. Textové popisky v liště nahradí ikony Lucide s názvem modulu v tooltipu při najetí i zaměření klávesnicí. Vznikne tak místo pro Web Brain. [Schválené záhlaví](https://github.com/irisKaX/AXO-App/issues/132#issuecomment-7892598749) spojuje název stránky a URL do jednoho výběru s kartami podle oken. Stav připojení a přístupu s další akcí je oddělený od indexovatelnosti. Spodní dock sdružuje WebP, Screenshot, Editor, QR a PDF. Nastavení a kapátko jsou v záhlaví.
- Side Panel: kompaktní kontext aktuální stránky (Overview, Assets, SEO, Links, Images; Analytics a History až s dostupnými daty).
- Page Inspector: plnohodnotný detail jedné URL v AXO App, sjednocení dosavadních analytických Tools; sdílí Collector, data a vhodné komponenty se Side Panelem.
- Overlay: vizuální inspekce, zvýrazňování a identifikace prvků, bez editace webu.
- Cílový UX směr: centrální výběr stránky v headeru hlavní aplikace, analytické moduly přebírají jednoznačný kontext URL/karty/dokumentu bez opakovaného výběru. Side Panel má respektovat kontext konkrétní karty; navržené skrývání/obnovení při přepnutí podléhá ověření Chrome API a detailnímu schválení (#29). Historická evidence nesmí být vydávána za aktuální živá data.

**První balík Visual Foundation (schváleno Iris 14. 12. 2026, [#68](https://github.com/irisKaX/AXO-App/issues/68)):** cílový App Shell má centrální upravitelné shadcn komponenty a tokeny (preset `b6o7yBN3Ro`), horní navigaci Dashboard/Workspace, levý prostor pro budoucí Workspace/Notebook a jediný spodní ikonový Quick Tools Dock s přístupným tooltipem a magnifikací. Dock zahrne WebP, Screenshot, Edit, QR, kapátko a [PDF #42](https://github.com/irisKaX/AXO-App/issues/42). Stávající vyhledávání a funkce zachovat. První kandidát nebyl převzat. [Rozšíření schválené Iris 14. 12.](https://github.com/irisKaX/AXO-App/issues/68#issuecomment-7701485655): Claude vede kreativní UX/UI napříč existujícími obrazovkami, včetně layoutu, hierarchie, navigace, komponent a mikrointerakcí. Shadcn/Finexy jsou referenční směr, nikoli pixelový předpis. Loading odpovídá skutečnému stavu, bez umělého čekání, respektuje přístupnost a reduced motion. Zachovat funkčnost, data, bezpečnost a oprávnění. Nové analytické schopnosti, nové moduly a Web Brain nejsou autorizovány.

**Předchozí rozhodnutí 15. 12. 2026:** předchozí plošné vizuální návrhy nebyly převzaty. [Basic UI bylo převzato](https://github.com/irisKaX/AXO-App/issues/68#issuecomment-7732918442) a vydáno jako [v0.6.6](https://github.com/irisKaX/AXO-App/releases/tag/v0.6.6), včetně PDF. [Schválený směr](https://github.com/irisKaX/AXO-App/issues/68#issuecomment-7731769879) je nejprve promyšlené UX, poté postupné UI jednotlivých částí; starší reference nejsou aktuálním zadáním k plošnému redesignu. Výslovně schválený následující funkční balík [#74 Preflight 2.0 / URL Profile + Collector](https://github.com/irisKaX/AXO-App/issues/74) zahrnuje osm UX sekcí podle ROADMAP.md, nikoli Web Brain nebo nové oprávnění.


**Účty a soukromí (schváleno Iris 18. 12. 2026, [#103](https://github.com/irisKaX/AXO-App/issues/103#issuecomment-7840450442)):** první veřejná verze AXO má fungovat bez registrace a vlastního účtu; pracovní data zůstávají lokálně. Profilovou ikonu skrýt do konkrétního využití. Volitelné cloudové/týmové funkce s účtem jsou budoucí možnost mimo současný rozsah. Nastavení umožní transparentní správu povolení a selektivní mazání dat s výchozím výběrem pouze cache analýz a náhledů; soubory a nastavení samostatně na výslovnou volbu, povolení webů zachovat. Jde o schválený produktový směr, nikoli tvrzení o hotové funkci nebo autorizaci implementace.

## 3. Core a Tools
Core sdílí společná data: Page Inspector, Web Brain, X-Ray, Impact, Content Radar, Preflight, SEO Intelligence, Time Machine, Ask AXO.
Tools jako samostatné utility zachovávají existující funkce: QR, konverze obrázků, screenshoty, editor obrázků, pipeta (s ochranou macOS #44) a další utility. Hledání frází zůstává dostupné do řešení #47 a postupně se integruje do Web Brain. Metadata, strukturovaná data, nadpisy, odkazy, Open Graph a Obrázky z webu včetně zachovaných akcí se sjednotí do Page Inspectoru. [Schválené upřesnění Iris 14. 12. 2026](https://github.com/irisKaX/AXO-App/issues/46#issuecomment-7696111230): jediný seznam obrázků se zachovaným zdrojem a přenosem, původní přímé odkazy kompatibilní, Workspace zatím bez nové funkcionality. Tento rozsah byl vydán ve [v0.6.5](https://github.com/irisKaX/AXO-App/releases/tag/v0.6.5); budoucí App Shell a dock viz schválení #68 výše. Zachovat funkční paritu a oprávnění.

## 4. Dashboard
Řídicí centrum, ne katalog utilit. Global Search, AXO Office s maskotem, Web Brain (stav indexu), X-Ray (rychlá inspekce), Content Radar (problémy), Impact (projekty), SEO Intelligence (výkon), Preflight (kontrola), kompaktní Quick Tools. Přizpůsobitelné widgety, bez vertikálního scrollu na referenčních desktopových viewports 1366×768, 1366×657, 1280×800 a 1920×1080. Widget informuje, nabízí rychlou akci a navigaci. Žádné fiktivní statistiky ani zavádějící ovládání.

**Produktová priorita Iris (11. 12. 2026):** Dashboard musí být rychlé, promyšlené hlavní pracovní středisko AXO, nikoli dekorativní přehled. Samostatně navrhnout jeho informační architekturu, prioritizaci akcí a praktické pracovní scénáře před finálním vizuálním zpracováním. Návrhová kritéria k budoucímu schválení: minimum kroků k častým akcím, okamžitý přehled relevantních stavů, kontext stránky, pokračování rozpracované práce, užitečné prázdné stavy bez fiktivních dat a rychlé načtení. Každý widget musí mít doložitelnou užitnou hodnotu; přesný obsah, hierarchie, layout a interakce zatím nejsou schváleny. Zachovat stávající funkční základ; nezahajovat redesign bez samostatného schválení.

**Quick Tools (rozhodnutí Iris 11. 12. 2026):** zachovat stávající sekci rychlých nástrojů ve spodní části Dashboardu i při budoucím redesignu. Uživatelka ji považuje za užitečnou. Budoucí vylepšení navrhnout s důrazem na okamžitý přístup, kompaktnost a zachování funkční parity; konkrétní možnosti personalizace a interakce jsou zatím návrhy k pozdějšímu schválení.

## 5. Moduly
### Page Inspector
Jedna URL, jeden společný sběr, více pohledů: Overview, SEO (metadata, canonical, robots), Headings, Structured Data, Links, Images, Assets, Components a Social (Open Graph), podle dostupnosti dat. Side Panel je kompaktní pohled, Page Inspector detailní pohled v hlavní aplikaci. Sdílet extrakci a vhodné zobrazovací komponenty, nikoli budovat druhý analytický systém. X-Ray vizualizuje tatáž data na stránce, Preflight je vyhodnocuje podle pravidel, Web Brain je využívá napříč webem. Zachovat funkční paritu a nezobrazovat nepodporované údaje jako nulu. Zařazení do AXO 0.3 po Side Panelu a před X-Ray schváleno Iris 9. 12. 2026. Detailní rozsah a implementace podléhají samostatnému schválení.
### Web Brain

**První fáze Web Brainu (Iris 20. 12. 2026):** [přesná souvislá fráze a přesné CMS ID assetu](https://github.com/irisKaX/AXO-App/issues/77#issuecomment-7885572857), výsledkem seznam různých URL s výskytem včetně jediného použití, s uvedením pokrytí a aktuálnosti indexu. Volné hledání, jiné typy dotazů a procházení databáze nejsou součástí tohoto prvního rozsahu. Širší schopnosti níže zůstávají dlouhodobou vizí. Technické práce jsou pozastavené; nejprve UX/UI revize.
**Prioritní produkční pokrytí (rozhodnutí Iris 11. 12. 2026):** Oneplay, mobilní tarify a internet v `o2.cz/osobni`. Kvalita a spolehlivost těchto oblastí před úplností celého webu. Ostatní osobní stránky následně, podpora, podnikatelé a další sekce v aktualizacích; e-shop/Shopify nejnižší priorita. Nevyžadovat pokrytí těchto odložených sekcí pro první vydání Web Brainu. Dlouhodobá vize celého webu zůstává zachována.
Společný index webu: URL, texty, nadpisy, metadata, strukturovaná data, canonical, robots, HTTP stav, assety, komponenty, obrázky, odkazy a historie. Fulltext, přesné fráze, asset ID, obrázky a příchozí/odchozí odkazy, duplicity, detail stránky a assetu. Rozsah a aktuálnost výsledků musí být viditelné. Rozlišovat skutečné CMS ID, odvozené identifikátory a neznámé údaje; více výskytů jednoho assetu na jedné stránce.
Cílové otázky z původní vize: kde se používá konkrétní CMS asset, kde je stará cena produktu, které stránky obsahují stejný obrázek, které odkazují na rušený produkt, kde jsou obsahově duplicitní stránky, kde zůstala ukončená kampaň nebo zastaralá terminologie a které stránky nemají příchozí interní odkaz. Základní hledání a vztahy v 0.4, vyhodnocení změn a pravidel v Impact/Content Radar (0.5). Tvrzení o absenci výskytu či příchozího odkazu vždy omezit na skutečně pokrytý index. Automatické rozpoznání kampaní, cen a obsahových duplicit vyžaduje doložitelnou evidenci a vhodná pravidla.
### X-Ray
Interaktivní informační vrstvy nad stránkou. Pro AXO 0.3 schváleno Iris 9. 12. 2026: Assets, Components, Headings, Links, Images; plovoucí toolbar, hover a uzamčení výběru klikem, detail v Side Panelu a přechod do Page Inspectoru. Cílené doplnění živé DOM identity komponent do společného Collectoru, bezpečný životní cyklus overlay bez editace webu. CMS deep link jen při ověřené vazbě. Další výskyty napříč webem ve Web Brain, SEO kontroly v Preflight, accessibility/responsive později, analytics v SEO Intelligence. Podrobnosti #20; základní verze převzata v doloženém rozsahu, nikoli celé cílové schopnosti.

**Cílové vrstvy a návaznosti z původních poznámek:**
- Assets: skutečné dostupné CMS asset ID každé komponenty a prvku, včetně sekcí, tarifních karet, tlačítek, obrázků, vnořených prvků a identity stránky, pokud je doložitelná. Výskyty napříč webem z Web Brainu (0.4), nikoli z paralelního sběru. Components je strukturální pohled (typ, hierarchie), Images pohled na obrazové vlastnosti; vrstvy se mohou překrývat. Aktuální Assets je omezeno převážně na obrázkové identity; #30 má před Web Brainem ověřit a zpřesnit pokrytí CMS identit. Skutečná dostupnost ID v DOM/HTML/CMS není garantována; odvozenou identitu nezaměňovat za CMS ID.
- Headings H1–H6, interní odkazy a vizualizace SEO chyb z pravidel Preflightu, je-li nález spolehlivě vázán na prvek.
- Obrázky: rozměry, velikost souboru, formát a další doložitelné vlastnosti. Skryté komponenty a prvky rozlišit od viditelných, lazy a nedostupných; žádné falešné závěry o absenci.
- Proklikovost konkrétních tlačítek a komponent až s doloženým mapováním analytických dat (0.7 Intelligence); bez fiktivních statistik.
- Chyby přístupnosti a rozdíly desktop/mobil jako pozdější rozšíření; termín a metoda samostatně schváleny, bez předstírání úplného auditu.
- Kliknutí na prvek otevře detail v Side Panelu; propojení na Inspector, později výskyty ve Web Brainu a úkoly Impactu. Zachovat bezpečný režim bez editace stránky.
### Impact

Impact pomáhá řídit změny cen, názvů, kampaní, URL a sdílených assetů. Referenční scénář potvrzený Iris 20. 12. 2026 je změna ceny tarifu Oneplay Komfort ze 199 Kč na 249 Kč.

1. Editorka zadá produkt, původní hodnotu a novou hodnotu.
2. Impact využije Web Brain k vyhledání dotčených URL a ukáže konkrétní výskyty v textech, cenovkách a strukturovaných datech. Podle typu změny dohledá i související komponenty a sdílené assety.
3. Z nálezů sestaví seznam potřebných úprav. Editorka upravuje obsah v CMS a eviduje dokončené položky. Propojení checklistu s Workspace patří do pozdější fáze.
4. Při opakované kontrole Impact znovu prověří dotčené stránky a ukáže, kde původní údaj přetrvává. Ruční označení úkolu jako hotového a ověření výsledku jsou samostatné stavy.

Potvrzené výskyty, možné shody a nepokryté stránky se zobrazují odděleně. Samotný výskyt částky 199 Kč u jiného produktu není důkazem nutnosti změny.

### Content Radar
**Odloženo 20. 12. 2026 bez termínu.** Původní náměty pro případné pozdější posouzení zahrnují prošlé kampaně, nekonzistentní ceny, terminologie, nefunkční odkazy, duplicity, metadata, obrázky, indexovatelnost, pokles výkonu a obsahové příležitosti. Vlastní firemní pravidla, závažnost a konkrétní důkazy.
### Preflight
Předpublikační kontrola metadat, nadpisů, strukturovaných dat, canonical, robots, odkazů, obrázků, přístupnosti, mobilního zobrazení a dostupných firemních pravidel. Report s chybami, varováními, úspěšnými i neproveditelnými kontrolami a doporučeními. Není zárukou bezchybnosti. Cílem je jediná komplexní kontrola před publikací s transparentními hranicemi důkazu: postupně rozšiřovat pokrytí obsahu, dostupnosti odkazů, přístupnosti a mobilního zobrazení, nikoli vykazovat neprovedené kontroly jako PASS. Lokalizace nálezů přes X-Ray jen při doložené živé vazbě.
Pro AXO 0.3 schváleno Iris 9. 12. 2026: samostatný Core modul, vstupy z Dashboardu, Side Panelu a Inspectoru, filtrování čtyř stavů kontrol s důkazy a doporučeními, CMS Preview/Live Web a volitelná O2 Rules, sdílený Collector a znovupoužitelná pravidla. Propojení s Inspectorem a X-Ray, explicitní opakovaná kontrola. Rozsah a omezení viz [#22](https://github.com/irisKaX/AXO-App/issues/22). Zahájení implementace schváleno Iris 9. 12. 2026 (Codex).
### SEO Intelligence
**Odloženo bez termínu.**

GSC, Adobe Analytics a Web Brain: content gap, cannibalization, interní odkazy, quick wins, content decay, FAQ, entity mapping, GEO/AEO, výkon před a po úpravách. Bez nepodložených skóre; dostupnost dat závisí na integracích.
### Time Machine
**Odloženo bez termínu.**

Snapshoty, časová osa, textové a vizuální porovnání, metadata, obrázky, odkazy, komponenty, strukturovaná data, výkon. Historie jen od zahájení sběru.
### Ask AXO
**Odloženo bez termínu.**

AI nad vlastními ověřenými daty webu. Odpovědi s URL, zdroji a důkazy; až po vybudování datového základu a schválení zpracování dat.

## 6. Workspace
**První verze** má editorce umožnit vést přímo v AXO každodenní evidenci, kterou si dnes ukládá do Excelu. Na jedné stránce lze libovolně kombinovat poznámky, tabulky a obrázky. Ve Workspace může zůstat otevřeno více stránek v samostatných záložkách. Editorka mezi nimi přepíná podobně jako mezi listy v Excelu. Příkladem je seznam URL, přehled tarifů s odkazy do příslušných nákupních cest nebo evidence assetů s doplňujícími informacemi. Editorka si může záznamy průběžně doplňovat a rychle dohledat správný odkaz či údaj.

**Pozdější možnosti** zahrnují projekty, úkoly, checklisty, rozpracované analýzy a historii. Dlouhodobý pracovní postup zůstává Impact → checklist → X-Ray → úprava v CMS → Preflight → opakovaná kontrola → uzavření.

## 7. Design
[Schválený směr AXO Light pro plnou aplikaci](https://github.com/irisKaX/AXO-App/issues/128) nahrazuje dočasné Basic UI. Z O₂ Light přebíráme bílé karty na bílé ploše, měkké stíny a modré primární akce. Identita zůstává AXO. Používáme Outfit a Source Code Pro, Big Shoulders pro značku. Ovládání používá Lucide, dock produktové ikony AXO Glossy. Pohyb reaguje na skutečné prvky widgetů a respektuje omezení pohybu. Dark Mode a živá kancelář mají vlastní budoucí rozsah.

## 8. Architektura
Clean Core + Migration ve stávajícím repozitáři. React, TypeScript, Vite, Tailwind, Manifest V3. Společná verzovaná lokální datová vrstva (IndexedDB/Dexie), typovaný Bridge, oddělené služby, Domain Adapters (O2 jako první). Hlavní aplikace už běží v rozšíření. Pages slouží pro původní verzi a preview. Detailní technické volby podle ověření, nikoli domněnek. Základní entity Domain, Page, Asset, Component, Occurrence, Image, Link, Snapshot, Issue, Project, Task, Scan, Rule. Evidovat zdroj, čas, spolehlivost a doménu. Crawler s omezením rozsahu, rychlosti a možností zastavení. Minimální oprávnění, žádná automatická publikace ani neoprávněné odesílání dat.

## 9. Roadmapa
Viz ROADMAP.md a GitHub Issues. 0.2 Foundation; 0.3 Vision; po vydání 0.3 Polish & Fixes; 0.4 Web Brain; 0.5 Workflow; 0.6 History; 0.7 Intelligence; 0.8 Autonomous; 1.0 Web Editor OS. Každou etapu ověřit, zachovat existující funkce, nepředstírat hotové moduly.

## 10. Dlouhodobý cíl
Jedno pracovní prostředí, jeden propojený datový základ, celý web pod kontrolou. Kvalita a vzájemná spolupráce modulů mají přednost před jejich množstvím.
