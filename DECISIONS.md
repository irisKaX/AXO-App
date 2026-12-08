# AXO – schválená produktová rozhodnutí

## 7. 12. 2026
- Nová identita: Web Editor Operating System, ne katalog utilit.
- Clean Core + Migration ve stávajícím repozitáři. Zachovat funkční logiku a stabilní 0.1.
- Finální produkt je nativní Chrome extension; GitHub Pages jen dočasné preview. Toto upřesnění má přednost před starší hostovanou architekturou v ARCHITECTURE_DECISION.md.
- Zachovat současný základní černobílý design. Shadcn preset b6nBthJajI vybraný pro pozdější redesign, nikoli aktuální implementaci.
- AXO Playground vyřazen; Time Machine a Visual Diff zachovány.
- Dashboard / Tools / Workspace / Settings; Core moduly mají prioritu na dashboardu.
- Claude: technická architektura, složité problémy, review. Codex: implementace, frontend, migrace. Iris: schválení a priority. ChatGPT: koordinace, evidence a produktový dohled.
- GitHub jediným místem pro evidenci; bez Linearu.
- Neprovádět další plošný audit před první implementací. Postupovat po malých ověřených krocích.
- Aktuální implementační úkol #2; výsledek zatím nepotvrzen.

Nová rozhodnutí zapisovat s datem a odkazem na relevantní issue nebo PR. Historické návrhy nepovažovat za aktuální rozhodnutí.

- 7. 12. 2026: Iris schválila převzetí #2 Application Foundation a zahájení #3 Dashboard Foundation. Vývoj pokračuje ve větvi axo-0.2; žádný merge do main.
- 7. 12. 2026: Iris schválila samostatné opakovaně použitelné vývojové preview AXO 0.2 na GitHub Pages pod `/next/` pro QA a produktové převzetí. Stabilní 0.1 zůstává na stávající URL; preview nenahrazuje nativní Chrome extension ani její testy. První nasazení z PR #7, bez merge PR nebo aplikačních změn do main. Viz [#3](https://github.com/irisKaX/AXO-App/issues/3).
- 7. 12. 2026: Iris schválila převzetí #3 Dashboard Foundation, integraci PR #7 do axo-0.2 (fbc33be) a zahájení #4 Data Foundation (Claude). Header a basic vzhled zůstávají pro současnou etapu; redesign odložen. Žádný merge do main. Viz [#3](https://github.com/irisKaX/AXO-App/issues/3) a [#4](https://github.com/irisKaX/AXO-App/issues/4).
- 7. 12. 2026: Iris schválila Dexie 4 jako runtime závislost společné lokální datové vrstvy a automatickou lokální evidenci assetů z povolených snímků stránek. Bez automatického odesílání dat mimo prohlížeč. Schválení technických rozhodnutí není převzetím #4 ani souhlasem s merge PR #8. Viz [#4](https://github.com/irisKaX/AXO-App/issues/4) a [PR #8](https://github.com/irisKaX/AXO-App/pull/8).
- 7. 12. 2026: Iris schválila převzetí #4 Data Foundation, integraci PR #8 do axo-0.2 (879c60b) a zahájení #5 Extension Foundation (Claude). CI, code review a preview QA PASS; omezení evidována v #4, finální cutover v #6. Bez merge do main. Viz [#4](https://github.com/irisKaX/AXO-App/issues/4) a [#5](https://github.com/irisKaX/AXO-App/issues/5).
- 7. 12. 2026: Iris schválila přístup rozšíření k webům na vyžádání s možností trvale povolit důvěryhodné domény. Změnu oprávnění realizovat v #5 při zachování funkční parity a možnosti odebrání přístupu. Po bezpečném přechodu v #6 má ikona rozšíření otevírat nativní AXO v samostatné kartě Chrome; Pages zůstává preview. Nejde o převzetí #5 ani zahájení #6. Viz [#5](https://github.com/irisKaX/AXO-App/issues/5) a [#6](https://github.com/irisKaX/AXO-App/issues/6).

- 8. 12. 2026: Iris schválila AXO Collector jako jednotnou sdílenou službu sběru dat, nikoli nástroj v navigaci. Jednou získat, společně uložit, mnohokrát využít. Specializované extraktory sdílejí rozhraní, normalizaci a validaci; lokální Dexie vrstva deduplikuje entity, zachovává jednotlivé výskyty (včetně ALT), varianty, zdroj, čas, rozsah a spolehlivost. Rozlišovat živý DOM, stažené HTML a externí data, historickou a aktuální evidenci, ověřená CMS ID a odvozená ID. Respektovat oprávnění na vyžádání, lokální zpracování a omezení crawleru. V 0.3 nejprve Collector Foundation (sjednotit existující extrakci, živá stránka při použití AXO a ruční sken URL), potom Side Panel, X-Ray, Preflight nad společnými daty. V 0.4 rozšířit stejný collector o hromadnou indexaci; pravidelné skeny v 0.8, externí integrace dle roadmapy a schválení zpracování dat. Rozsah 0.2 beze změny; zahájení 0.3 vyžaduje samostatný souhlas.
- 8. 12. 2026: Iris schválila převzetí #5 Extension Foundation, merge PR #9 do axo-0.2 (2c1a876) a zahájení #6 Core Integration (Codex). Finální revize 065acf6, CI a nezávislé cílené review PASS. Zbývající omezení evidována v #5. Bez přepnutí stabilní verze, merge do main nebo zahájení 0.3. Viz [#5](https://github.com/irisKaX/AXO-App/issues/5), [#6](https://github.com/irisKaX/AXO-App/issues/6).
- 8. 12. 2026: Iris schválila převzetí #6 Core Integration (2b10e00, CI a nezávislé review PASS), merge PR #10 do axo-0.2 (34f1a1b) a přípravu finálního přechodu: jednoduchý souhrn dopadu před exportem, aktuální preview, uživatelský test a finální Dot QA. P3 závislosti startu na DB neblokuje, paměť velkých exportů nejprve prakticky ověřit na místní kopii profilu. Skutečná migrace dat, vydání/stabilní přepnutí a zahájení 0.3 podléhají dalšímu schválení. Viz [#6](https://github.com/irisKaX/AXO-App/issues/6).
