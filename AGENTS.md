# AXO – pravidla spolupráce

Před prací čti PROJECT_STATE.md na main, AGENTS.md a příslušné živé GitHub Issue. PRODUCT_VISION.md, DECISIONS.md, ROADMAP.md a ARCHITECTURE_DECISION.md načítej cíleně podle úkolu. Novější schválená rozhodnutí mají přednost. Pracovní postup a handoff: docs/WORKFLOW.md. Práce se řídí stavem úkolů, nikoli časem dne.

- Pracuj v rámci schváleného balíku s jasnými kritérii. Nezávislé úkoly mohou běžet paralelně; koordinuj sdílené kontrakty a soubory předem.
- Zachovej stabilní AXO 0.1 a existující funkční logiku. Nový vývoj paralelně; žádný nevyžádaný redesign ani plošný přepis.
- Finální cílové prostředí je nativní Chrome extension, GitHub Pages je preview.
- Použij stávající ověřovací infrastrukturu. Nedoplňuj nové CI nebo testovací frameworky bez schválení.
- Neimplementuj neobjednané moduly nebo fiktivní data. Žádný vizuální editor webu.
- Po práci aktualizuj issue: změny, commit/PR, výsledky ověření, omezení, zbývající úkoly. Uzavři až při doloženém splnění.
- Produktová rozhodnutí patří do DECISIONS.md, plán do ROADMAP.md, skutečně dokončené změny do CHANGELOG.md.
- Nevkládej neveřejná data, přístupové údaje nebo interní obsah do veřejného repozitáře.
- Claude a Codex nepřebírají práci druhého bez koordinace. Nezačínej další etapu automaticky.

- U obrazovek AXO zachovej společné vnější okraje, zarovnání nadpisu a prostor pro dock podle WebP Konvertoru a Screenshot Toolu. Ověř při stejné šířce okna i u návrhů ze Stitch. Viz DECISIONS.md, 17. 12. 2026.

## Kompetence a předávání zadání (schváleno Iris 16. 12. 2026)

- Iris je Product Owner. ChatGPT jako Product Manager rozvíjí a formuluje její produktové a UX požadavky, očekávané chování, kritéria převzetí a hranice rozsahu; eviduje je v existujících GitHub Issues. Nepředepisuje vývojářům soubory, komponenty, architekturu, datové kontrakty, algoritmy ani technický postup. Vlastní návrhy nových funkcí odlišuje od schválených požadavků Iris.
- Claude a Codex jsou samostatní vývojáři a vlastní technické řešení, implementaci a její ověření. Mají prostor pro vlastní úsudek a kreativitu v rámci schváleného cíle. Technické návrhy vývojářů nejsou příkazy PM. Při rozporu s dřívějším zadáním má toto pravidlo přednost; bezpečnost, oprávnění, funkční parita, QA a schvalování rozsahu, merge a publikace zůstávají beze změny.
- GitHub zůstává jediným centrálním zdrojem pravdy. Předávací prompt má být krátký, s odkazem na aktuální issue, bez opakování jeho obsahu nebo nové duplicitní dokumentace. Úspěch se posuzuje podle skutečného uživatelského výsledku, nikoli jen podle splnění technického checklistu nebo zeleného CI.

## Úsporné pracovní postupy
Použij odpovídající sdílený skill v `.agents/skills/axo-*/SKILL.md` (Claude může soubor načíst přímo, pokud jej jeho prostředí automaticky nerozpozná). Na začátku ověř živý stav issue, na konci ulož stručný handoff do issue. Nevytvářej duplicity. V rámci schváleného balíku prováděj potřebné dílčí kroky, testy a drobné opravy bez dalších souhlasů, pokud nepřekračují rozsah, riziko či oprávnění.

## Jednoduchost a kvalita (schváleno Iris 8. 12. 2026)

- Preferuj nejjednodušší spolehlivé řešení, které splňuje požadavky. Jednoduchost není omluvou pro nekvalitní nebo nebezpečné chování.
- Kvalita před množstvím funkcí; využívej existující logiku, komponenty, sdílené služby a testovací infrastrukturu před vytvářením nových.
- Vyhýbej se overengineeringu, předčasným abstrakcím, zbytečným závislostem a refactoringu bez konkrétního přínosu.
- QA zaměřuj na reálné scénáře, významná rizika a cílené regrese změněných částí. Neopakuj plošné audity ani již doložené kontroly nezměněných oblastí bez důvodu.
- Nezanedbávej bezpečnost, souhlas uživatele, integritu dat ani funkční paritu. Skutečné závažné chyby blokují převzetí; drobné neblokující nedostatky eviduj jako technický dluh a pokračuj v rámci schváleného balíku; Iris informuj souhrnně. Nezaměňuj neověřenou závažnou chybu za drobný dluh.
- Vol nejmenší účelný rozsah změn, šetři čas a AI limity. Rozšiřuj architekturu až při doložené potřebě.

## QA a role týmu (aktualizace schválena Iris 10. 12. 2026)

- Iris schvaluje ucelený produktový rozsah, zásadní rozhodnutí, skutečné blokace, převzetí výsledku a merge/publikaci podle výslovného souhlasu. ChatGPT koordinuje a eviduje. Codex i Claude jsou plnohodnotní vývojáři a mohou vzájemně provádět cílené nezávislé review. Preferuj Codex pro UI, interakce, rutinní opravy a Claude pro architekturu, Collector, identitu assetů a datovou logiku; rozdělení je flexibilní podle rizika, složitosti a dostupné kapacity. Zbývající limity nejsou automaticky známé.
- Dot je pouze volitelný asistent pro research nebo doplňkové QA. Jeho report ani automatické spuštění nejsou podmínkou převzetí, vydání nebo další etapy. Nečekej na Dot a nezadávej mu duplicitní kontroly.
- Zachovej potřebné ověření nativních funkcí, integrity dat, bezpečnosti a rollbacku; zrušení povinného Dot QA neznamená jejich vynechání.

## Efektivní vývoj (schváleno Iris 10. 12. 2026; doplněno níže 14. 12. 2026)

- Měř pokrok prakticky použitelným výsledkem, nikoli počtem PR, zelených kontrol nebo dokumentů. Jeden schválený balík má jasný uživatelský výsledek, vlastníky, kritéria a hranice; jeden souhrnný handoff a převzetí, pokud nejsou zásadní blokace.
- V rámci autorizace balíku není nutné žádat Iris o každý commit, rutinní test, lokální opravu či technickou volbu splňující kritéria. Nový rozsah, významné riziko, bezpečnostní oprávnění, destruktivní změna, merge bez předem udělené výslovné autorizace, publikace a další etapa vyžadují souhlas. Schválení procesu samo o sobě neautorizuje merge, publikaci ani zahájení balíku.
- P0 řeš urgentně a izoluj dopad; P1 blokuje vydání; P2 posuzuj podle dopadu na funkčnost a integritu (blokující řeš před vydáním, ostatní transparentně eviduj); P3 řeš v balíku, P4 v backlogu. P0/P1 nezakládají oprávnění k neautorizovaným zásahům.
- Review podle rizika: nezávislé cílené review u změn oprávnění, ochrany dat, migrace, release gates, sdílených datových kontraktů a závažných regresí; u drobných nízkorizikových změn stačí doložené relevantní testy a PM kontrola. Žádné oslabení existujících CI či release kontrol. Cílené testy během práce, kompletní relevantní CI při integraci/vydání; stejný výsledek znovu neověřuj bez změny nebo důvodu. Opakované FAIL vyšetři, nečekej na náhodný PASS.
- ChatGPT rozlišuje připravené zadání, předání a potvrzené převzetí agentem. Komentář na GitHubu sám o sobě agenta nespouští. Šetři Claudeovy limity krátkými úkoly s vysokým přínosem a bez duplicitních kontrol.

## Oddělení vývoje a uživatelských nálezů (schváleno Iris 10. 12. 2026)
- Pevný rozsah balíku #37; nové neblokující UX připomínky eviduj v následném User Experience Polish, nikoli jako automatické rozšíření. P0/P1 a skutečně blokující P2 eskaluj. Další UX balík ohraničit a samostatně schválit před 0.4.
- Po spuštění CI agent předá SHA, odkazy, aktuální stav a ukončí relaci. PM kontroluje výsledky, agent nečeká uvnitř relace. Povinné kontroly zůstávají. Jeden integrovaný praktický test na balík.

## Zrychlený režim (schváleno Iris 14. 12. 2026)

- Na začátku jeden souhlas s jasně ohraničeným balíkem: Issues, vlastníci, kritéria, integrační větev a výslovná podmíněná autorizace integrace jmenovaných task PR. Po splnění podmínek agent pokračuje bez dalších mikro-souhlasů; pokud integrace nebyla výslovně autorizována, vyžádat ji společně za balík.
- Vývojář samostatně implementuje, ověřuje a opravuje nálezy v rozsahu. Nezávislé review jen při významném riziku podle pravidel výše; kontrola souvisejících regresí najednou, nikoli řetězení dílčích review. Povinné testy a release gates zůstávají.
- Jedno společné praktické převzetí balíku. Poté jeden výslovný souhlas Iris s vydáním přesně identifikované verze a SHA-256, včetně přípravy pinu, merge do main a publikace při splnění všech release kontrol. Nevyžadovat druhé schválení téhož hashe a vydání, pokud se schválený artefakt, rozsah ani riziko nezmění. Nezávislou kontrolu pinu, shodu výsledného stromu, integritu ZIPu, update/rollback a ověření publikace zachovat.
- Další již schválený balík smí běžet paralelně s přípravou vydání předchozího, na oddělené větvi či worktree; koordinovat závislosti a nezahrnout neodsouhlasený kód do vydávaného ZIPu.
- Jeden souhrnný handoff na balík nebo skutečnou blokaci. Živé Issues jsou průběžná evidence; PROJECT_STATE.md a další dokumentaci aktualizovat souhrnně na hranicích balíků, při zásadní změně stavu, schválení nebo blokaci, nikoli po každém rutinním commitu/CI. PM má přednostně předávat jen potřebnou akci a výsledek.
- Nový rozsah, významné riziko, bezpečnostní oprávnění, destruktivní změna a neautorizované merge/publikace stále vyžadují výslovný souhlas. Schválení tohoto procesu samo neautorizuje konkrétní release ani nový balík.
