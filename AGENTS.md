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
