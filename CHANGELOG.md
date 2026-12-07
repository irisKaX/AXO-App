# AXO Changelog

## Unreleased – 0.2
- 7. 12. 2026: Schválena vize Web Editor OS a strategie Clean Core + Migration.
- Založena projektová evidence v GitHub Issues (#1–#6).
- #2 Application Foundation: shell, routing, navigace a oddělení Core/Tools; CI ověřeno, schváleno Iris (e3bb40a).
- #3 Dashboard Foundation: AXO Office, Global Search nad existujícím indexem, Web Brain se stavem indexu, přizpůsobitelné widgety a Quick Tools; budoucí moduly označeny V přípravě. CI a nezávislé preview QA PASS; schváleno a integrováno do axo-0.2 (PR #7, fbc33be). Není vydáno do stabilní verze.

- #4 Data Foundation: společná lokální IndexedDB přes Dexie 4, bezpečný jednorázový import indexu 0.1, doménově unikátní assety a oddělená evidence výskytů, Hledání nad novou DB. CI, nezávislé review a preview QA PASS; schváleno a integrováno do axo-0.2 (PR #8, 879c60b). Finální cutover a přesná O2 identita zůstávají v #5/#6. Nevydáno do stabilní verze.

## 0.1
Stávající výchozí verze. Technický audit a opravy jsou popsány v ARCHITECTURE_DECISION.md; detaily vydání viz historie Git a Releases.
