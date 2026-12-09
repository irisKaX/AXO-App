# AXO Changelog

## 0.3 – ve vývoji (nevydáno)
- #22 Preflight: pravidla předpublikační kontroly nad společným Collectorem, profily CMS Preview/Live Web, O2 Rules, důkazy a čtyři stavy výsledků. Sedm nálezů opraveno, CI a Claude re-review PASS (`2ea3f31`); převzato Iris 9. 12. 2026, PR #23 merge do axo-0.3 (`1657198`). L1–L4 a omezení viz #22. Nevydáno.
- #20 X-Ray: nativní inspekce živého DOM, pět vrstev a detail v Side Panelu nad společným Collectorem. Všech pět původních nálezů opraveno, CI a [Claude re-review PASS](https://github.com/irisKaX/AXO-App/issues/20#issuecomment-7549538728) (`0286ee9`); Iris převzala 9. 12. 2026, PR #21 sloučen do axo-0.3 (`997ed80`), integrační CI PASS (48292329324). Schválený P3: nově otevřený dialog vyžaduje restart X-Ray. Nevydáno; omezení viz #20.
- #18 Page Inspector: detail URL s devíti sekcemi, sdílený explicitní sběr a evidence, vstup z Dashboardu/Side Panelu, původní Tools zachovány. Obě P3 opraveny, CI a Claude review PASS (`fdeddbc`); Iris převzala 9. 12. 2026, PR #19 sloučen do axo-0.3 (`16b8fde`). Nevydáno; omezení viz #18.
- #16 Side Panel: nativní panel Chrome nad sdíleným Collectorem/Bridge/Dexie, explicitní obnova a oprávnění na vyžádání, rozlišení aktuální/starší/částečné evidence bez falešných nul. CI a finální Claude review PASS (`dbda3df`); Iris převzala 9. 12. 2026, PR #17 sloučen do axo-0.3 (`89a1671`). Omezení a P3 viz #16; nevydáno.
- #14 Collector Foundation: sjednocený sběr vykresleného DOM a staženého HTML, lokální evidence Dexie, zdroj/čas/rozsah/aktuálnost, deduplikace výskytů a přenos v2 s kompatibilitou v1, ochrana citlivých URL parametrů a zachování explicitního canonical stránkování. CI a nezávislé review PASS (ffd78e5), Iris převzala 8. 12. 2026, PR #15 sloučen do axo-0.3 (286407b). Omezení viz #14; stabilní release beze změny.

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
