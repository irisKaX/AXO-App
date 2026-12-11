# AXO Roadmap

Stav 10. 12. 2026. Skutečné dokončení pouze podle doložených výsledků.

| Verze | Milník | Rozsah |
|---|---|---|
| 0.1 | Toolbox | Stabilní výchozí verze; [tag axo-0.1-stable](https://github.com/irisKaX/AXO-App/tree/axo-0.1-stable) (9052770) |
| 0.2 | Core Foundation | App shell, routing, Core/Tools, dashboard, data, Bridge, migrace utilit |
| 0.3 | Vision | Collector Foundation, Side Panel, Page Inspector, X-Ray, Preflight |
| 0.3 (stabilizace) | Polish & Fixes | Pevný balík [#37](https://github.com/irisKaX/AXO-App/issues/37): centrální URL kontext, CMS identity a release infrastruktura |
| 0.3 (stabilizace + UX) | Polish & Fixes 2 | Po vydání v0.6.2 Iris projde celou aplikaci, PM konsoliduje funkční a UX nálezy včetně #36; jeden schválený balík oprav před 0.4 |
| 0.4 | Web Brain | Hromadná indexace přes AXO Collector, fráze, assety, vztahy, Global Search |
| 0.5 | Workflow | Workspace, Impact, Content Radar |
| 0.6 | History | Snapshoty, Time Machine, Visual Diff |
| 0.7 | Intelligence | GSC, Adobe, SEO/GEO |
| 0.8 | Autonomous | Pravidelné skeny přes AXO Collector, monitoring, notifikace, Ask AXO |
| 1.0 | Web Editor OS | Integrovaná nativní Chrome extension |

AXO 0.2: #1–#6 uzavřeny. Aktuální AXO 0.3: [#13 hlavní checklist](https://github.com/irisKaX/AXO-App/issues/13), [#14 Collector Foundation](https://github.com/irisKaX/AXO-App/issues/14) dokončeno, [#16 Side Panel](https://github.com/irisKaX/AXO-App/issues/16) převzato Iris 9. 12. 2026, integrováno do axo-0.3; 5/5 etap (100 % převzato); AXO 0.3 vydáno 10. 12. 2026 jako [v0.6.1](https://github.com/irisKaX/AXO-App/releases/tag/v0.6.1), release PR #26 (`ec5dcd7`). Polish & Fixes: plán schválen, zahájení připraveno v #37.
Codex i Claude implementují; preferované rozdělení je UI/interakce/rutinní opravy (Codex) a architektura/Collector/datová logika (Claude), flexibilně dle kapacity a rizika. Podrobnosti AGENTS.md a docs/WORKFLOW.md. Design odložen. Pořadí upravovat podle schválených výsledků. Žádná automatická změna rozsahu.

### Pořadí AXO 0.3 (aktualizace schválena Iris 9. 12. 2026)

1. Collector Foundation – sjednocení existující extrakce, společné rozhraní pro živou stránku při použití AXO a ruční sken URL, využití stávající datové vrstvy.
2. Side Panel – zobrazení společných dat.
3. Page Inspector – detail jedné URL a sjednocení analytických nástrojů.
4. X-Ray – [#20](https://github.com/irisKaX/AXO-App/issues/20), vizualizace společných dat přímo na webu; pět vrstev, toolbar a detail v Side Panelu. UX/rozsah i zahájení schváleny 9. 12. 2026; převzato Iris, PR #21 integrován (`997ed80`), CI a re-review PASS.
5. Preflight – [#22](https://github.com/irisKaX/AXO-App/issues/22), kontrola společných dat podle pravidel. UX, funkční rozsah a zahájení implementace schváleny Iris 9. 12. 2026 (Codex).

AXO 0.4 rozšíří stejnou službu o hromadnou indexaci, nikoli nový nezávislý systém sběru. Podrobnosti viz DECISIONS.md. Etapa 0.2 dokončena a převzata 8. 12. 2026; Iris schválila zahájení 0.3 a Collector Foundation. Další etapy čekají na samostatné schválení.

### Schválený směr: Page Inspector (8. 12. 2026)

Po dokončení #16 Side Panel naplánovat sjednocení samostatných analytických Tools do jednoho detailu stránky (Page Inspector) nad stejným Collectorem a vhodnými sdílenými komponentami. Zachovat funkční paritu, do převzetí neodstraňovat původní vstupy. Iris 9. 12. 2026 schválila zařazení do 0.3 před X-Ray a návrh UX a funkčního rozsahu. Konkrétní rozsah a zahájení implementace schváleny Iris 9. 12. 2026, viz #18. Rozsah #16 se nemění. Podrobnosti viz PRODUCT_VISION.md a DECISIONS.md.

## Priority schválené 10. 12. 2026

1. **Dokončeno 10. 12. 2026:** vydání AXO 0.3 (v0.6.1), včetně schválené blokující opravy [#28](https://github.com/irisKaX/AXO-App/issues/28) fragmentové evidence a opětovného ověření nového kandidáta. #32 bylo výslovně přesunuto před vydání, převzato a vydáno ([schválení](https://github.com/irisKaX/AXO-App/issues/32#issuecomment-7588165592)); v Polish & Fixes posoudit pouze zbývající meze.
2. **0.3 Polish & Fixes:** po vydání vyhodnotit praktické nálezy, zejména správnost a aktuálnost evidence, [#29](https://github.com/irisKaX/AXO-App/issues/29) centrální kontext URL a Side Panel, [#30](https://github.com/irisKaX/AXO-App/issues/30) pokrytí dostupných CMS identit včetně komponent a jednotlivých výskytů, [#32](https://github.com/irisKaX/AXO-App/issues/32) rozlišení hlavního/globálního obsahu a viditelnosti; ověřit technické hranice DOM/HTML/CMS. Doplnit další uživatelské nálezy podle závažnosti a schváleného rozsahu. Před dalšími změnami balíčku odstranit nebo omezit dočasný pin SHA v0.6.1 a zdokumentovat release gates (#24). Bez plošného redesignu. Výstupem má být důvěryhodný základ identit a kontextu pro 0.4; nevyžadovat nedostupná CMS ID jako podmínku úplnosti, ale transparentně označit mezery.
2a. **Polish & Fixes 2 (dříve User Experience Polish):** po vydání v0.6.2 Iris prakticky projde celou aplikaci a sepíše funkční i UX nedostatky. PM konsoliduje nálezy s existujícím backlogem (#36), odstraní duplicity, prioritizuje a připraví jeden balík oprav. Nezasahovat do #37 bez skutečné blokace. Přesný rozsah a zahájení samostatně schválit.
3. **0.4 Web Brain:** hromadná indexace přes společný Collector, rozsah/aktuálnost indexu, fulltext a přesné fráze (včetně cen a terminologie), CMS asset ID, obrázky, příchozí/odchozí odkazy, obsahové duplicity a stránky bez známého příchozího odkazu; Global Search a detail výskytů propojený s X-Ray. Přesná pravidla a rozsah až po samostatném schválení.
4. **0.5 Workflow:** Impact + Workspace + Content Radar. První ucelený pracovní tok Web Brain → Impact/checklist → X-Ray → CMS → Preflight → opakovaná kontrola; zohlednit ukončené kampaně, staré ceny a terminologii.
5. Zachovat 0.6 Time Machine (snapshoty a porovnání), 0.7 Intelligence (včetně dostupných analytik pro komponenty), 0.8 Autonomous (pravidelné kontroly a upozornění) a pozdější rozšíření X-Ray o SEO vizualizaci, skryté prvky, obrazové vlastnosti, přístupnost a desktop/mobil. Konkrétní termíny těchto rozšíření samostatně schválit.

Release #24 dokončen. Iris schválila plán #37 a přípravu zahájení, nikoli automatický start následného UX balíku nebo 0.4. Podle workflow schváleného 10. 12. 2026 připravit Polish & Fixes jako jeden balík s koordinovanými dílčími úkoly, nikoli čtyři samostatné schvalovací cykly. Navržené praktické převzetí: jedna volba URL bez opakovaného dialogu, správný kontext Side Panelu, doložené CMS identity komponent, odlišení hlavního/globálního a skrytého obsahu při zachování úplné evidence. Nepřidávat neblokující vylepšení bez konce; po převzetí připravit a samostatně schválit ohraničený Polish & Fixes 2, poté samostatně 0.4. Další kritéria vychází z PRODUCT_VISION.md; neduplikovat detailní zadání mimo příslušná Issues.

## Stav implementace – 9. 12. 2026

- **#2 Application Foundation:** implementováno ve větvi [axo-0.2](https://github.com/irisKaX/AXO-App/tree/axo-0.2), commit [e3bb40a](https://github.com/irisKaX/AXO-App/commit/e3bb40a636b33adbf972543ef144d56033300847). Shell, hash routing, hlavní navigace, Core/Tools, přenesené nástroje a základ sdílených služeb. Build i [integrační kontroly v Chromu](https://github.com/irisKaX/AXO-App/actions/runs/47805483021) prošly; schváleno Iris. Bez přepnutí produkce.
- **#3 Dashboard Foundation:** d58f417, CI a nezávislé QA preview PASS, schváleno Iris a integrováno [PR #7](https://github.com/irisKaX/AXO-App/pull/7) do axo-0.2 (fbc33be). Budoucí moduly označené V přípravě.
- **#4 Data Foundation:** dac05c5, CI, nezávislé review a preview QA PASS; schváleno Iris, integrováno [PR #8](https://github.com/irisKaX/AXO-App/pull/8) do axo-0.2 (879c60b). Společná Dexie DB, jednorázový import, evidence assetů a výskytů; omezení a finální migrace evidovány v #4/#6.
- **#5 Extension Foundation:** 065acf6, CI a nezávislé review PASS; schváleno Iris 8. 12. 2026, PR #9 integrován do axo-0.2 (2c1a876).
- **#6 Core Integration:** 2b10e00, CI a nezávislé review PASS; schváleno Iris 8. 12. 2026, PR #10 integrován do axo-0.2 (34f1a1b). Všech pět vývojových etap převzato; souhrn před exportem (PR #11, 2093136, merge 50d65ea), nasazení preview a funkční uživatelský test Iris PASS. Dot QA není povinné. Dot QA také PASS. Iris zvolila čistou instalaci bez migrace. [Release PR #12](https://github.com/irisKaX/AXO-App/pull/12) sloučen do main (a88b11d); [Pages CI PASS po opakování](https://github.com/irisKaX/AXO-App/actions/runs/48040783020). Ručně spuštěná [publikace 48044557024](https://github.com/irisKaX/AXO-App/actions/runs/48044557024) PASS; [v0.6.0](https://github.com/irisKaX/AXO-App/releases/tag/v0.6.0) vydáno. Iris potvrdila instalaci, nativní spuštění a funkční zkoušku PASS 8. 12. 2026. Milník AXO 0.2 dokončen, #6 a #1 uzavřeny. AXO 0.1 zachováno pro návrat.
- **#14 Collector Foundation:** ffd78e5, CI a nezávislé cílené review PASS; schváleno Iris 8. 12. 2026, PR #15 integrován do axo-0.3 (286407b), issue uzavřeno. Známá omezení viz #14.
- **#16 Side Panel:** finální revize `dbda3df`, [push CI](https://github.com/irisKaX/AXO-App/actions/runs/48262807435), [PR CI](https://github.com/irisKaX/AXO-App/actions/runs/48262815220) a [cílené review Claude](https://github.com/irisKaX/AXO-App/issues/16#issuecomment-7545649719) PASS. Iris převzala 9. 12. 2026 na základě technického ověření; [PR #17](https://github.com/irisKaX/AXO-App/pull/17) sloučen do axo-0.3 (`89a1671`), [integrační CI](https://github.com/irisKaX/AXO-App/actions/runs/48268672856) PASS včetně nativního panelu a screenshotů. Omezení viz #16; samostatný uživatelský funkční test neproveden. AXO 0.3: Historicky 2/5 etap po Side Panelu; aktuální stav viz #18. Stabilní v0.6.0 beze změny.

- **#18 Page Inspector:** finální revize `fdeddbc`, push/PR CI a finální Claude review PASS, obě P3 opraveny. Iris převzala 9. 12. 2026, PR #19 sloučen do axo-0.3 (`16b8fde`). Integrační CI: [48279824062](https://github.com/irisKaX/AXO-App/actions/runs/48279824062): PASS. AXO 0.3: 3/5 (60 %), X-Ray následně schválen k implementaci; Preflight nezahajovat. Před vydáním prověřit nestabilitu nativního CI. Viz #18.

- **#20 X-Ray:** převzato Iris, PR #21 merge do `axo-0.3` (`997ed80`), head `0286ee9`, push/PR CI a Claude re-review PASS. Integrační CI [48292329324](https://github.com/irisKaX/AXO-App/actions/runs/48292329324) PASS. P3 dialog jako technický dluh. Viz #20. 4/5 etap (80 %).

- **#22 Preflight:** Iris 9. 12. 2026 schválila převzetí Preflightu #22, L1–L4 jako technický dluh a merge PR #23 do axo-0.3 (`1657198`). Head `2ea3f31`, push/PR CI PASS (48300079165 / 48300090435), [Claude re-review PASS](https://github.com/irisKaX/AXO-App/issues/22#issuecomment-7551064722). Integrační CI zatím bez výsledku. Převzetí na základě technického ověření, bez samostatného uživatelského testu. L1 obecné canonical parametry odfiltrovány; L2 lokální ukládání nesenzitivních query, před vydáním ověřit bezpečnost preview parametrů; L3 reset nastavení při změně URL; L4 mobilní kontrola pouze skutečného viewportu. Živý O2/CMS neověřen, HTTP dostupnost odkazů, X-Robots-Tag a ruční kontroly neověřeny. Před vydáním prověřit nestabilitu Chrome CI a lokální selhání QR download testu; příčina nepotvrzena. Všech pět etap převzato, release dosud neautorizován, stabilní v0.6.0 beze změny, 0.4 nezahajovat.

- Iris 9. 12. 2026 schválila zahájení AXO 0.3 Release Preparation [#24](https://github.com/irisKaX/AXO-App/issues/24) prostřednictvím Codexu. Všech 5 etap převzato; integrační CI na merge `1657198` [48304556369](https://github.com/irisKaX/AXO-App/actions/runs/48304556369) FAIL v native screenshots (`checkScreenshots`, null textContent), příčina nepotvrzena. Priorita: cílená triage CI/QR, ochrana preview query, integrační ověření, zachování dat při aktualizaci a rollback, kandidátní ZIP a následný uživatelský test. Čeká na převzetí Codexem. Merge, publikace a AXO 0.4 neautorizovány; stabilní v0.6.0 beze změny.

- Iris 9. 12. 2026 schválila kandidáta v0.6.1 (0a801bb), neblokující P2/P3 jako technický dluh a merge PR #25 do axo-0.3 (`0f1b6e5`). Uživatelský test 8/8 PASS, Codex/Claude a CI PASS na kandidátovi. [Draft release PR #26](https://github.com/irisKaX/AXO-App/pull/26) do main vytvořen; GitHub aktuálně hlásí mergeable=false. Zbývá cílené sjednocení dokumentace a případných konfliktů s main, CI na výsledném stromu, kontrola finálního balíčku včetně Side Panel a update/cold rollback před publikací a ověření hash/původu. Před publikací samostatný souhlas Iris. Merge do main, tag, publikace a AXO 0.4 zakázány; v0.6.0 zůstává stabilní.

- **10. 12. 2026 — AXO 0.3 vydáno:** #28 a #32 převzaty, PR #35 integrován (`94958f66`), [release PR #26](https://github.com/irisKaX/AXO-App/pull/26) sloučen po výslovném souhlasu Iris (`ec5dcd7`). [Publikace](https://github.com/irisKaX/AXO-App/actions/runs/48565000226) a [main/Pages CI](https://github.com/irisKaX/AXO-App/actions/runs/48565000184) PASS. [v0.6.1](https://github.com/irisKaX/AXO-App/releases/tag/v0.6.1) publikováno, digest vydaného ZIP shodný se schváleným kandidátem. Polish & Fixes a 0.4 nezahájeny; další balík vyžaduje samostatný souhlas Iris.
