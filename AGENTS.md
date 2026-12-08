# AXO – pravidla spolupráce

Před prací čti PROJECT_STATE.md na main, AGENTS.md a příslušné živé GitHub Issue. PRODUCT_VISION.md, DECISIONS.md, ROADMAP.md a ARCHITECTURE_DECISION.md načítej cíleně podle úkolu. Novější schválená rozhodnutí mají přednost. Pracovní postup a handoff: docs/WORKFLOW.md. Práce se řídí stavem úkolů, nikoli časem dne.

- Pracuj jen na konkrétním úkolu, nekoordinované paralelní zásahy do stejných souborů nejsou žádoucí.
- Zachovej stabilní AXO 0.1 a existující funkční logiku. Nový vývoj paralelně; žádný nevyžádaný redesign ani plošný přepis.
- Finální cílové prostředí je nativní Chrome extension, GitHub Pages je preview.
- Použij stávající ověřovací infrastrukturu. Nedoplňuj nové CI nebo testovací frameworky bez schválení.
- Neimplementuj neobjednané moduly nebo fiktivní data. Žádný vizuální editor webu.
- Po práci aktualizuj issue: změny, commit/PR, výsledky ověření, omezení, zbývající úkoly. Uzavři až při doloženém splnění.
- Produktová rozhodnutí patří do DECISIONS.md, plán do ROADMAP.md, skutečně dokončené změny do CHANGELOG.md.
- Nevkládej neveřejná data, přístupové údaje nebo interní obsah do veřejného repozitáře.
- Claude a Codex nepřebírají práci druhého bez koordinace. Nezačínej další etapu automaticky.

## Úsporné pracovní postupy
Použij odpovídající sdílený skill v `.agents/skills/axo-*/SKILL.md` (Claude může soubor načíst přímo, pokud jej jeho prostředí automaticky nerozpozná). Na začátku ověř živý stav issue, na konci ulož stručný handoff do issue. Nevytvářej duplicity a neprováděj další úkol bez schválení.

## Jednoduchost a kvalita (schváleno Iris 8. 12. 2026)

- Preferuj nejjednodušší spolehlivé řešení, které splňuje požadavky. Jednoduchost není omluvou pro nekvalitní nebo nebezpečné chování.
- Kvalita před množstvím funkcí; využívej existující logiku, komponenty, sdílené služby a testovací infrastrukturu před vytvářením nových.
- Vyhýbej se overengineeringu, předčasným abstrakcím, zbytečným závislostem a refactoringu bez konkrétního přínosu.
- QA zaměřuj na reálné scénáře, významná rizika a cílené regrese změněných částí. Neopakuj plošné audity ani již doložené kontroly nezměněných oblastí bez důvodu.
- Nezanedbávej bezpečnost, souhlas uživatele, integritu dat ani funkční paritu. Skutečné závažné chyby blokují převzetí; drobné neblokující nedostatky eviduj jako technický dluh a pokračuj po schválení Iris.
- Vol nejmenší účelný rozsah změn, šetři čas a AI limity. Rozšiřuj architekturu až při doložené potřebě.

## QA a role týmu (schváleno Iris 8. 12. 2026)

- Povinný workflow: Iris (produktové rozhodnutí a uživatelské převzetí), ChatGPT (koordinace, monitoring a evidence), Codex (implementace, relevantní automatické testy a opravy), Claude (architektura a cílené nezávislé review podle rizika).
- Dot je pouze volitelný asistent pro research nebo doplňkové QA. Jeho report ani automatické spuštění nejsou podmínkou převzetí, vydání nebo další etapy. Nečekej na Dot a nezadávej mu duplicitní kontroly.
- Zachovej potřebné ověření nativních funkcí, integrity dat, bezpečnosti a rollbacku; zrušení povinného Dot QA neznamená jejich vynechání.
