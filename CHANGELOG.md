# AXO Changelog

## 0.3 (ve vývoji)
- #14 Collector Foundation (čeká na review a převzetí): sdílený AXO Collector (`src/core/collector`) zaznamenává vykreslený DOM i stažené HTML jako jednu normalizovanou evidenci stránky v Dexie (schéma 3, tabulka `collections`) se zdrojem, časem, rozsahem a spolehlivostí. Assety a výskyty se zapisují ve stejné transakci. Neúplný nebo neúspěšný sběr nepřepíše platná data a neoznačí je za aktuální. Hledání po neúspěšném stažení zachová dříve načtený obsah a ukládá stejný obsah, jaký převezme evidence. Přenos dat používá formát `axo-transfer-2` včetně evidence Collectoru; archivy `axo-transfer-1` z AXO 0.2 lze dál importovat.

## 0.2 – 8. 12. 2026 (nativní rozšíření 0.6.0)
- 7. 12. 2026: Schválena vize Web Editor OS a strategie Clean Core + Migration.
- Založena projektová evidence v GitHub Issues (#1–#6).
- #2 Application Foundation: shell, routing, navigace a oddělení Core/Tools; CI ověřeno, schváleno Iris (e3bb40a).
- #3 Dashboard Foundation: AXO Office, Global Search nad existujícím indexem, Web Brain se stavem indexu, přizpůsobitelné widgety a Quick Tools; budoucí moduly označeny V přípravě. CI a nezávislé preview QA PASS; schváleno a integrováno do axo-0.2 (PR #7, fbc33be). Není vydáno do stabilní verze.

- #4 Data Foundation: společná lokální IndexedDB přes Dexie 4, bezpečný jednorázový import indexu 0.1, doménově unikátní assety a oddělená evidence výskytů, Hledání nad novou DB. CI, nezávislé review a preview QA PASS; schváleno a integrováno do axo-0.2 (PR #8, 879c60b). Finální cutover a přesná O2 identita zůstávají v #5/#6. Nevydáno do stabilní verze.

- #5 Extension Foundation: nativní MV3 aplikace, typovaný Bridge, O2 Domain Adapter a přístup k webům na vyžádání s bezpečným ukončením relacových oprávnění. CI a cílené nezávislé review PASS (065acf6); schváleno Iris 8. 12. 2026 a integrováno do axo-0.2 ([PR #9](https://github.com/irisKaX/AXO-App/pull/9), 2c1a876). Omezení ověření v #5.
- #6 Core Integration: přenos a rollback dat mezi originy, funkční parita nativních nástrojů, akce ikony a ověřené balení/aktualizace ZIP. CI a nezávislé review PASS (2b10e00), schváleno Iris 8. 12. 2026, integrováno do axo-0.2 ([PR #10](https://github.com/irisKaX/AXO-App/pull/10), 34f1a1b). Souhrn dopadu před exportem (2093136, [PR #11](https://github.com/irisKaX/AXO-App/pull/11), 50d65ea) převzat; preview nasazeno, CI a uživatelský funkční test PASS. Iris následně zvolila čistou instalaci bez migrace; původní profil a data zachovány jako možnost návratu. Volitelné Dot QA preview PASS. Viz #6.
- 8. 12. 2026: Nativní AXO 0.2 (rozšíření 0.6.0): schválený [PR #12](https://github.com/irisKaX/AXO-App/pull/12) sloučen do main (a88b11d). [Pages a ověření obou verzí PASS po opakování](https://github.com/irisKaX/AXO-App/actions/runs/48040783020). [Ruční release workflow 48044557024](https://github.com/irisKaX/AXO-App/actions/runs/48044557024) PASS včetně nativních testů, kontroly ZIPu a publikace [v0.6.0](https://github.com/irisKaX/AXO-App/releases/tag/v0.6.0) (AXO-Extension-v0.6.0.zip). Vydáno; Iris 8. 12. 2026 potvrdila instalaci, nativní spuštění a funkční zkoušku PASS. AXO 0.2 dokončeno a převzato, #6 a #1 uzavřeny. AXO 0.1 zachováno pro návrat.

## 0.1
Stávající výchozí verze. Technický audit a opravy jsou popsány v ARCHITECTURE_DECISION.md; detaily vydání viz historie Git a Releases.
