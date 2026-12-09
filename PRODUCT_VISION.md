# AXO – Web Editor Operating System

Aktualizovaná produktová vize, 8. 12. 2026. Finální produkt je plnohodnotná Chrome extension; GitHub Pages je pouze dočasné vývojové preview.

## 1. Vize
AXO je jednotné pracovní prostředí pro webové editory a SEO specialisty. Prozkoumávat, porozumět, naplánovat, zkontrolovat a vyhodnotit web. Není CMS ani vizuální editor webu. Úpravy obsahu probíhají v CMS.

## 2. Pracovní prostředí
- AXO App: celá karta, Dashboard, Tools, Workspace, Settings.
- Side Panel: kompaktní kontext aktuální stránky (Overview, Assets, SEO, Links, Images; Analytics a History až s dostupnými daty).
- Page Inspector: plnohodnotný detail jedné URL v AXO App, sjednocení dosavadních analytických Tools; sdílí Collector, data a vhodné komponenty se Side Panelem.
- Overlay: vizuální inspekce, zvýrazňování a identifikace prvků, bez editace webu.

## 3. Core a Tools
Core sdílí společná data: Page Inspector, Web Brain, X-Ray, Impact, Content Radar, Preflight, SEO Intelligence, Time Machine, Ask AXO.
Tools zachovávají existující funkce: QR, konverze obrázků, stahování obrázků, screenshoty, editor obrázků, pipeta, další utility. Hledání frází se postupně integruje do Web Brain. Metadata, strukturovaná data, nadpisy, odkazy, Open Graph a analytické informace o obrázcích se sjednotí do Page Inspectoru; stahování obrázků zůstává utilitou. Dosavadní samostatné vstupy zachovat do ověřené funkční parity a schválení přechodu.

## 4. Dashboard
Řídicí centrum, ne katalog utilit. Global Search, AXO Office s maskotem, Web Brain (stav indexu), X-Ray (rychlá inspekce), Content Radar (problémy), Impact (projekty), SEO Intelligence (výkon), Preflight (kontrola), kompaktní Quick Tools. Přizpůsobitelné widgety, bez vertikálního scrollu na referenčních desktopových viewports 1366×768, 1366×657, 1280×800 a 1920×1080. Widget informuje, nabízí rychlou akci a navigaci. Žádné fiktivní statistiky ani zavádějící ovládání.

## 5. Moduly
### Page Inspector
Jedna URL, jeden společný sběr, více pohledů: Overview, SEO (metadata, canonical, robots), Headings, Structured Data, Links, Images, Assets, Components a Social (Open Graph), podle dostupnosti dat. Side Panel je kompaktní pohled, Page Inspector detailní pohled v hlavní aplikaci. Sdílet extrakci a vhodné zobrazovací komponenty, nikoli budovat druhý analytický systém. X-Ray vizualizuje tatáž data na stránce, Preflight je vyhodnocuje podle pravidel, Web Brain je využívá napříč webem. Zachovat funkční paritu a nezobrazovat nepodporované údaje jako nulu. Zařazení do AXO 0.3 po Side Panelu a před X-Ray schváleno Iris 9. 12. 2026. Detailní rozsah a implementace podléhají samostatnému schválení.
### Web Brain
Společný index webu: URL, texty, nadpisy, metadata, strukturovaná data, canonical, robots, HTTP stav, assety, komponenty, obrázky, odkazy a historie. Fulltext, přesné fráze, asset ID, obrázky a příchozí/odchozí odkazy, duplicity, detail stránky a assetu. Rozsah a aktuálnost výsledků musí být viditelné. Rozlišovat skutečné CMS ID, odvozené identifikátory a neznámé údaje; více výskytů jednoho assetu na jedné stránce.
### X-Ray
Interaktivní informační vrstvy nad stránkou. Pro AXO 0.3 schváleno Iris 9. 12. 2026: Assets, Components, Headings, Links, Images; plovoucí toolbar, hover a uzamčení výběru klikem, detail v Side Panelu a přechod do Page Inspectoru. Cílené doplnění živé DOM identity komponent do společného Collectoru, bezpečný životní cyklus overlay bez editace webu. CMS deep link jen při ověřené vazbě. Další výskyty napříč webem ve Web Brain, SEO kontroly v Preflight, accessibility/responsive později, analytics v SEO Intelligence. Podrobnosti #20. Zahájení implementace schváleno Iris 9. 12. 2026; Preflight nezahajovat.
### Impact
Analýza dopadů změn cen, názvů, kampaní, URL a sdílených assetů. Potvrzené a potenciální výskyty odděleně. Checklisty, stav úprav a opakovaná kontrola.
### Content Radar
Prošlé kampaně, nekonzistentní ceny, terminologie, nefunkční odkazy, duplicity, metadata, obrázky, indexovatelnost, pokles výkonu a obsahové příležitosti. Vlastní firemní pravidla, závažnost a konkrétní důkazy.
### Preflight
Předpublikační kontrola metadat, nadpisů, strukturovaných dat, canonical, robots, odkazů, obrázků, přístupnosti, mobilního zobrazení a dostupných firemních pravidel. Report s chybami, varováními, úspěšnými i neproveditelnými kontrolami a doporučeními. Není zárukou bezchybnosti.
Pro AXO 0.3 schváleno Iris 9. 12. 2026: samostatný Core modul, vstupy z Dashboardu, Side Panelu a Inspectoru, filtrování čtyř stavů kontrol s důkazy a doporučeními, CMS Preview/Live Web a volitelná O2 Rules, sdílený Collector a znovupoužitelná pravidla. Propojení s Inspectorem a X-Ray, explicitní opakovaná kontrola. Rozsah a omezení viz [#22](https://github.com/irisKaX/AXO-App/issues/22). Zahájení implementace schváleno Iris 9. 12. 2026 (Codex).
### SEO Intelligence
GSC, Adobe Analytics a Web Brain: content gap, cannibalization, interní odkazy, quick wins, content decay, FAQ, entity mapping, GEO/AEO, výkon před a po úpravách. Bez nepodložených skóre; dostupnost dat závisí na integracích.
### Time Machine
Snapshoty, časová osa, textové a vizuální porovnání, metadata, obrázky, odkazy, komponenty, strukturovaná data, výkon. Historie jen od zahájení sběru.
### Ask AXO
AI nad vlastními ověřenými daty webu. Odpovědi s URL, zdroji a důkazy; až po vybudování datového základu a schválení zpracování dat.

## 6. Workspace
Projekty, úkoly, checklisty, poznámky, uložené stránky, rozpracované analýzy a historie. Tok: Impact → checklist → X-Ray → úprava v CMS → Preflight → opakovaná kontrola → uzavření.

## 7. Design
Nyní zachovat současný basic černobílý vzhled. Pozdější redesign: vybraný shadcn/ui preset b6nBthJajI (https://ui.shadcn.com/create?preset=b6nBthJajI&pointer=true). Neimplementovat nový designový systém nyní.

## 8. Architektura
Clean Core + Migration ve stávajícím repozitáři. Stabilní 0.1 do funkční parity. React, TypeScript, Vite, Tailwind, Manifest V3. Společná verzovaná lokální datová vrstva (IndexedDB/Dexie jako kandidát), typovaný Bridge, oddělené služby, Domain Adapters (O2 jako první). Cílová nativní extension; hostované UI jen dočasné. Detailní technické volby podle ověření, nikoli domněnek. Základní entity Domain, Page, Asset, Component, Occurrence, Image, Link, Snapshot, Issue, Project, Task, Scan, Rule. Evidovat zdroj, čas, spolehlivost a doménu. Crawler s omezením rozsahu, rychlosti a možností zastavení. Minimální oprávnění, žádná automatická publikace ani neoprávněné odesílání dat.

## 9. Roadmapa
Viz ROADMAP.md a GitHub Issues. 0.2 Foundation; 0.3 Vision; 0.4 Web Brain; 0.5 Workflow; 0.6 History; 0.7 Intelligence; 0.8 Autonomous; 1.0 Web Editor OS. Každou etapu ověřit, zachovat existující funkce, nepředstírat hotové moduly.

## 10. Dlouhodobý cíl
Jedno pracovní prostředí, jeden propojený datový základ, celý web pod kontrolou. Kvalita a vzájemná spolupráce modulů mají přednost před jejich množstvím.
