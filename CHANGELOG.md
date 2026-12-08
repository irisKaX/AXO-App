# AXO Changelog

## Unreleased – 0.2
- 7. 12. 2026: Schválena vize Web Editor OS a strategie Clean Core + Migration.
- Založena projektová evidence v GitHub Issues (#1–#6).
- #2 Application Foundation: shell, routing, navigace a oddělení Core/Tools; CI ověřeno, schváleno Iris (e3bb40a).
- #3 Dashboard Foundation: AXO Office, Global Search nad existujícím indexem, Web Brain se stavem indexu, přizpůsobitelné widgety a Quick Tools; budoucí moduly označeny V přípravě. CI a nezávislé preview QA PASS; schváleno a integrováno do axo-0.2 (PR #7, fbc33be). Není vydáno do stabilní verze.

- #4 Data Foundation: společná lokální IndexedDB přes Dexie 4, bezpečný jednorázový import indexu 0.1, doménově unikátní assety a oddělená evidence výskytů, Hledání nad novou DB. CI, nezávislé review a preview QA PASS; schváleno a integrováno do axo-0.2 (PR #8, 879c60b). Finální cutover a přesná O2 identita zůstávají v #5/#6. Nevydáno do stabilní verze.

- #5 Extension Foundation: nativní MV3 aplikace, typovaný Bridge, O2 Domain Adapter a přístup k webům na vyžádání s bezpečným ukončením relacových oprávnění. CI a cílené nezávislé review PASS (065acf6); schváleno Iris 8. 12. 2026 a integrováno do axo-0.2 ([PR #9](https://github.com/irisKaX/AXO-App/pull/9), 2c1a876). Omezení ověření v #5.
- #6 Core Integration: přenos a rollback dat mezi originy, funkční parita nativních nástrojů, akce ikony a ověřené balení/aktualizace ZIP. CI a nezávislé review PASS (2b10e00), schváleno Iris 8. 12. 2026, integrováno do axo-0.2 ([PR #10](https://github.com/irisKaX/AXO-App/pull/10), 34f1a1b). Souhrn dopadu před exportem (2093136, [PR #11](https://github.com/irisKaX/AXO-App/pull/11), 50d65ea) převzat; preview nasazeno, CI a uživatelský funkční test PASS. Skutečná migrace dat a stabilní vydání dosud neschváleny; ověření exportu na místní kopii profilu zbývá. Viz #6.

## 0.1
Stávající výchozí verze. Technický audit a opravy jsou popsány v ARCHITECTURE_DECISION.md; detaily vydání viz historie Git a Releases.
