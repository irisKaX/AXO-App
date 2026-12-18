# AXO Changelog

## 0.3 – 18. 12. 2026 (nativní rozšíření 0.6.35)
- Dashboard umožňuje přizpůsobit rozložení widgetů. Z Dashboardu přejdete do sekcí Inspectoru a zpět k vybraným oblastem Preflightu.
- X-Ray otevře v Inspectoru konkrétní výskyt odkazu nebo obrázku. Editor umožňuje anotovat obrázky a snímky stránek.
- V Nastavení zvolíte výchozí obrazovku, spravujete přístup k webům a můžete mazat vybrané kategorie pracovních dat. Nástroje sdílejí udělený přístup.
- Inspector a Preflight mají nové rozhraní. Pro opravené přiřazení assetů ke komponentám u starších testovacích dat spusťte novou analýzu.

## 0.3 – 17. 12. 2026 (nativní rozšíření 0.6.17, Inspector, Preflight a PDF)
- [#94](https://github.com/irisKaX/AXO-App/issues/94) – Inspector a Preflight sdílejí výsledky analýzy. V responzivních náhledech si můžete projít celou stránku při šířkách 1440, 768 a 390 px. Snímání počítá i s později načteným obsahem a můžete ho zastavit.
- [#103](https://github.com/irisKaX/AXO-App/issues/103) – Obrazovky mají sjednocené okraje, navigaci a prostor pro dock. Dlouhé seznamy v Inspectoru můžete posouvat uvnitř sekcí.
- [#101](https://github.com/irisKaX/AXO-App/issues/101) – PDF dokumenty přebírají názvy ze stránky. V seznamu můžete vyhledávat, vybírat dokumenty a stáhnout jednotlivé soubory nebo ZIP.
- [v0.6.17](https://github.com/irisKaX/AXO-App/releases/tag/v0.6.17) · [SHA-256 instalačního ZIPu](scripts/release-pins/v0.6.17.sha256). Oprávnění rozšíření se nezměnila.

## 0.3 – 17. 12. 2026 (nativní rozšíření 0.6.13, QR Generátor)
- [#99](https://github.com/irisKaX/AXO-App/issues/99) – Vytvoříte QR kód pro adresu URL, text, volání, SMS nebo e-mail. Vedle nastavení vidíte náhled a údaj o kontrastu.
- Na výběr je osm stylů. O₂ Signature nabízí modré a bílé logo O₂ s pevným podkladem. Nahrávání vlastního loga už není součástí nástroje.
- QR kód můžete zkopírovat, otevřít v Editoru nebo stáhnout jako PNG, SVG či WebP. Rozložení respektuje okraje a prostor pro dock stejně jako WebP Konvertor a Screenshot Tool.
- [v0.6.13](https://github.com/irisKaX/AXO-App/releases/tag/v0.6.13) · [SHA-256 instalačního ZIPu](scripts/release-pins/v0.6.13.sha256). Oprávnění rozšíření se nezměnila.

## 0.3 – 16. 12. 2026 (nativní rozšíření 0.6.11, Screenshot Tool)
- [#96](https://github.com/irisKaX/AXO-App/issues/96) – Náhled vybrané karty obnovíte na vyžádání. Můžete zachytit celou stránku, viditelnou oblast, HTML prvek nebo vlastní výřez. Na živé stránce uvidíte postup a snímání můžete zrušit klávesou Esc.
- Můžete zvolit PNG nebo WebP, třísekundovou prodlevu a skrytí fixních lišt. Pokud Chrome požádá o potvrzení, použijte ikonu AXO nebo zkratku rozšíření.
- Výsledek můžete přiblížit, posouvat, přejmenovat, oříznout a obnovit z originálu. Snímek lze zkopírovat, stáhnout nebo otevřít v Editoru či konvertoru.
- Galerie podporuje hromadné stažení do ZIPu a potvrzené mazání. Snímky uchovává do obnovení nebo zavření AXO.
- [v0.6.11](https://github.com/irisKaX/AXO-App/releases/tag/v0.6.11) · [SHA-256 instalačního ZIPu](scripts/release-pins/v0.6.11.sha256) · [Licence ikon](docs/lucide-react-LICENSE.txt). Oprávnění rozšíření se nezměnila.

## 0.3 – 16. 12. 2026 (nativní rozšíření 0.6.9, WebP Konvertor)
- [#89](https://github.com/irisKaX/AXO-App/issues/89) – Obrázky můžete převádět jednotlivě i v dávce. Při zrušení zůstanou hotové výsledky k dispozici. Neúspěšný převod lze zopakovat samostatně.
- U každého obrázku můžete upravit název výstupu, zkontrolovat změnu velikosti a porovnat originál s výsledným WebP. Dělicí čára, přiblížení i posun fungují přímo v náhledu. Soubory lze stáhnout jednotlivě nebo jako ZIP.
- Vstup i výsledek můžete otevřít v AXO Editoru. Upravená kopie se vrátí do konvertoru vedle dosavadních výsledků.
- Limit je 40 MB na soubor. U animací se převede první snímek, SVG se převádí na rastrový obrázek. Zachování EXIF z JPEG, PNG a WebP je volitelné a ve výchozím stavu vypnuté.
- [v0.6.9](https://github.com/irisKaX/AXO-App/releases/tag/v0.6.9) · [SHA-256 instalačního ZIPu](scripts/release-pins/v0.6.9.sha256) · [Licence ikon](docs/lucide-react-LICENSE.txt). Oprávnění rozšíření se nezměnila.

## 0.3 – 16. 12. 2026 (nativní rozšíření 0.6.8, Preflight)
- [#86](https://github.com/irisKaX/AXO-App/issues/86) – V osmi sekcích Preflightu najdete výsledek přímo u kontrolované hodnoty. Filtry rozlišují chyby, varování, ruční kontroly a dosud nespuštěné testy. Snímek DOM bez HTTP hlaviček sám o sobě nepotvrdí indexovatelnost.
- U cen vidíte rozdíly mezi tarifní kartou a JSON-LD, podmínky, platnost a konkrétní důvod, proč nelze částku ověřit.
- Responzivní náhledy zvládají delší stránky. Pokud se nepodaří pořídit jednu šířku, ostatní mohou pokračovat. Po snímání AXO obnoví přiblížení a polohu stránky.
- Živý náhled Social podporuje veřejné varianty obrázků. Parametry a fragmenty adres obrázků Open Graph se neukládají do historie ani do exportu. U chráněných či neznámých parametrů AXO náhled nenačte.
- [v0.6.8](https://github.com/irisKaX/AXO-App/releases/tag/v0.6.8) · [SHA-256 instalačního ZIPu](scripts/release-pins/v0.6.8.sha256). Oprávnění rozšíření se nezměnila.

## 0.3 – 16. 12. 2026 (nativní rozšíření 0.6.7, Preflight 2.0)
- [#74](https://github.com/irisKaX/AXO-App/issues/74) – Profil URL pro CMS Preview a Live Web spojuje nabídky, metadata, strukturovaná data, nadpisy, obrázky, sociální náhledy, odkazy a responzivní náhledy. Report zůstává dostupný při přepínání karet prohlížeče.
- Celostránkové snímky lze procházet uvnitř náhledu zařízení. Při neúplném snímání Preflight uvádí omezení.
- Tarifní přehled v Preflightu a Inspectoru rozlišuje cenové varianty, podmínky, platnost a nesrovnalosti mezi DOM a JSON-LD. Přeškrtnutá původní částka se v přehledu zobrazí jen vedle doložené akční ceny. Detail zachovává původní důkaz z karty.
- [v0.6.7](https://github.com/irisKaX/AXO-App/releases/tag/v0.6.7) · [SHA-256 instalačního ZIPu](scripts/release-pins/v0.6.7.sha256) · [Licence ikon Lucide a Feather](docs/lucide-react-LICENSE.txt). Oprávnění rozšíření se nezměnila.

## 0.3 – 15. 12. 2026 (nativní rozšíření 0.6.6, Basic UI a PDF)
- #68 – Černobílé rozhraní se systémovým písmem a sdílenými ovládacími prvky. Spodní lišta Quick Tools nabízí WebP, screenshot, úpravy obrázků, QR, kapátko a PDF. Hledání zůstává dostupné na Dashboardu.
- #42 – PDF nástroj na analyzované stránce rozpoznává přímé a vložené dokumenty a odstraňuje duplicitní cíle. Na O2 pozná i PDF bez přípony podle označení v řádku tabulky. Po výběru lze stáhnout jeden dokument nebo ZIP a zobrazit chyby jednotlivých souborů.
- Stahování probíhá bez přihlášení a přesměrování. Limit je 32 MiB na soubor a 96 MiB na výběr. Oprávnění rozšíření zůstala stejná.
- [v0.6.6](https://github.com/irisKaX/AXO-App/releases/tag/v0.6.6) · [SHA-256 instalačního ZIPu](scripts/release-pins/v0.6.6.sha256) · [Licence ikon Lucide a Feather](docs/lucide-react-LICENSE.txt)

## 0.3 – 14. 12. 2026 (nativní rozšíření 0.6.5, druhý balík Polish & Fixes 2)
- #46 – Analýzy stránky včetně obrázků jsou v Inspectoru. Samostatné nástroje jsou dostupné v Quick Tools.
- #51 – Konvertor WebP nabízí bezztrátovou kompresi a nahrazení průhlednosti zvolenou barvou.
- #53 – Link Inspector zobrazuje všechny dostupné výskyty odkazů, klikatelné souhrny, hledání, kombinovatelné filtry a místní nálezy. Síťové ověření a HTTP stavy jsou dočasně skryté.
- #56 a #63 – Inspector ukazuje hierarchii nadpisů a strukturální upozornění. Odkazy i nadpisy lze zvýraznit na otevřené kartě a rozbalit maskovanou ukázku živého HTML v Inspectoru i X-Ray.
- #36 – X-Ray zobrazuje i kopíruje stejnou adresu odkazu. Jednoduchá kotva zůstává viditelná, parametry a složité fragmenty jsou skryté.
- [v0.6.5](https://github.com/irisKaX/AXO-App/releases/tag/v0.6.5) · [PR #67](https://github.com/irisKaX/AXO-App/pull/67) · [SHA-256 instalačního ZIPu](scripts/release-pins/v0.6.5.sha256). Oprávnění rozšíření se nezměnila.

## 0.3 – 14. 12. 2026 (nativní rozšíření 0.6.4, první balík Polish & Fixes 2)
- #50 a #52 – Screenshot a Obrázky z webu mají společný zvětšený náhled. Vybrané snímky lze po potvrzení smazat najednou. Údaje o načítání obrázků mají krátké vysvětlivky.
- #54, #55 a #57 – Page Inspector má upravený výchozí stav a spuštění analýzy. Metadata ukazují délku titulků a popisů a kontrolují pravidlo `O2 |` jen pro o2.cz a jeho subdomény. Social zobrazuje údaje Open Graph a vizuální náhled.
- [v0.6.4](https://github.com/irisKaX/AXO-App/releases/tag/v0.6.4) · [PR #60](https://github.com/irisKaX/AXO-App/pull/60) · [SHA-256 instalačního ZIPu](scripts/release-pins/v0.6.4.sha256). Oprávnění rozšíření se nezměnila.

## 0.3 – 14. 12. 2026 (nativní rozšíření 0.6.3)
- [#44](https://github.com/irisKaX/AXO-App/issues/44) – Na macOS je nativní pipeta dočasně vypnutá. Historie a kopírování uložených barev zůstávají dostupné. Zrušení odběru funguje i po změně adresy ve stejném dokumentu. Příčina zamrznutí macOS zůstává neobjasněná.
- [#45](https://github.com/irisKaX/AXO-App/issues/45) – AXO upozorní na nutnost potvrzení snímání odznakem a při povoleném přístupu i výzvou na stránce. Po zrušení se neotevře výběr a úklid předchozí relace neodstraní novou výzvu. Iris na Windows ověřila všechny režimy, zrušení i opakování snímání.
- [Vydání v0.6.3](https://github.com/irisKaX/AXO-App/releases/tag/v0.6.3) · [PR #49](https://github.com/irisKaX/AXO-App/pull/49) · [SHA-256 instalačního ZIPu](scripts/release-pins/v0.6.3.sha256). Oprávnění rozšíření zůstávají stejná.

## 0.3 – 11. 12. 2026 (nativní rozšíření 0.6.2, Polish & Fixes)
- #29 / PR #38: centrální kontext URL/karty, návaznost analytických modulů, Side Panel v kontextu karty, oprava screenshot kontextu. Release gates zachovány, historický pin oddělen od nového schváleného kandidáta.
- #30 / PR #39: doložené CMS identity, sjednocení souhrnného počtu Assets; širší pokrytí mimo testovanou evidenci neověřeno. PR #40: oprava kolizí názvů modulů na macOS a cílená stabilizace X-Ray testu.
- Integrační commit `cac167c`, [CI PASS](https://github.com/irisKaX/AXO-App/actions/runs/48606315476), [Iris praktické převzetí 6/6 PASS](https://github.com/irisKaX/AXO-App/issues/37#issuecomment-7616815388). [PR #41](https://github.com/irisKaX/AXO-App/pull/41) merge `9fbcc4f`, [finální PR CI PASS](https://github.com/irisKaX/AXO-App/actions/runs/48768241736), [publikace PASS](https://github.com/irisKaX/AXO-App/actions/runs/48768722174). [v0.6.2](https://github.com/irisKaX/AXO-App/releases/tag/v0.6.2) vydáno; ZIP 240997 B, SHA-256 `f8402842a6b7537f806af81ec1787f430b95b51bfdace5909ebdc4c9c3216ef4` ověřil Codex po stažení publikovaného souboru ([report](https://github.com/irisKaX/AXO-App/issues/37#issuecomment-7618459780)). PM soubor samostatně nepřepočítal.
- [PR #43](https://github.com/irisKaX/AXO-App/pull/43) oddělil nahrání artefaktu Pages od nasazení. Po sloučení do main (`7bc4a62`) se veřejné `/` a `/next/` shodovaly se všemi devíti soubory nasazených artefaktů. [Ověření na main](https://github.com/irisKaX/AXO-App/actions/runs/48775146199).

## 0.3 – 10. 12. 2026 (nativní rozšíření 0.6.1)
- #22 Preflight: pravidla předpublikační kontroly nad společným Collectorem, profily CMS Preview/Live Web, O2 Rules, důkazy a čtyři stavy výsledků. Sedm nálezů opraveno, CI a Claude re-review PASS (`2ea3f31`); převzato Iris 9. 12. 2026, PR #23 merge do axo-0.3 (`1657198`). L1–L4 a omezení viz #22.
- #20 X-Ray: nativní inspekce živého DOM, pět vrstev a detail v Side Panelu nad společným Collectorem. Všech pět původních nálezů opraveno, CI a [Claude re-review PASS](https://github.com/irisKaX/AXO-App/issues/20#issuecomment-7549538728) (`0286ee9`); Iris převzala 9. 12. 2026, PR #21 sloučen do axo-0.3 (`997ed80`), integrační CI PASS (48292329324). Schválený P3: nově otevřený dialog vyžaduje restart X-Ray. Omezení viz #20.
- #18 Page Inspector: detail URL s devíti sekcemi, sdílený explicitní sběr a evidence, vstup z Dashboardu/Side Panelu, původní Tools zachovány. Obě P3 opraveny, CI a Claude review PASS (`fdeddbc`); Iris převzala 9. 12. 2026, PR #19 sloučen do axo-0.3 (`16b8fde`). Omezení viz #18.
- #16 Side Panel: nativní panel Chrome nad sdíleným Collectorem/Bridge/Dexie, explicitní obnova a oprávnění na vyžádání, rozlišení aktuální/starší/částečné evidence bez falešných nul. CI a finální Claude review PASS (`dbda3df`); Iris převzala 9. 12. 2026, PR #17 sloučen do axo-0.3 (`89a1671`). Omezení a P3 viz #16.
- #14 Collector Foundation: sjednocený sběr vykresleného DOM a staženého HTML, lokální evidence Dexie, zdroj/čas/rozsah/aktuálnost, deduplikace výskytů a přenos v2 s kompatibilitou v1, ochrana citlivých URL parametrů a zachování explicitního canonical stránkování. CI a nezávislé review PASS (ffd78e5), Iris převzala 8. 12. 2026, PR #15 sloučen do axo-0.3 (286407b). Omezení viz #14.

- #28: izolace živé evidence při navigaci mezi fragmenty/query a kontexty karet; PR #31 převzat a integrován, cílené regrese PASS. #32: společná klasifikace kontextu pro Side Panel, Inspector a X-Ray, úplná evidence Collectoru zachována; Codex re-review a praktické převzetí Iris 5/5 PASS na `a820e02`, release pin `c30490c`, PR #35 merge `94958f66`. Známé meze heuristiky viz #32.
- #24: příprava nativního vydání, ochrana citlivé query evidence, cílené opravy testovací infrastruktury #33/#34, integrita archivu, update a cold rollback. Iris schválila [release PR #26](https://github.com/irisKaX/AXO-App/pull/26), merge `ec5dcd7`. [Publish CI](https://github.com/irisKaX/AXO-App/actions/runs/48565000226) a [main/Pages CI](https://github.com/irisKaX/AXO-App/actions/runs/48565000184) PASS. [v0.6.1](https://github.com/irisKaX/AXO-App/releases/tag/v0.6.1) publikováno 15:15:57 CET; asset 237954 B, GitHub digest SHA-256 `c17d3271277cd20e8a91c6a6217c26295f91e927d38adeda52436ee024db18cd` odpovídá schválenému ZIPu. Vydaný soubor PM nezávisle nepřepočítal; samostatná instalace publikovaného souboru zatím nedoložena. Přijatý dluh viz #24. Polish & Fixes a 0.4 nezahájeny.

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
