# AXO Changelog

## Unreleased – 0.2
- 7. 12. 2026: Schválena vize Web Editor OS a strategie Clean Core + Migration.
- Založena projektová evidence v GitHub Issues (#1–#6).
- Application Foundation (#2): nová hlavní navigace Dashboard, Tools, Workspace a Settings s hlubokými odkazy. Stávající Dashboard zůstává funkční a dosavadní nástroje jsou dostupné v Tools.
- Oddělené moduly, nástroje, klient Data Bridge a sdílený základ pro výběr stránky, lokální preference a práci s obrázky.
- Stabilní verze označena tagem `axo-0.1-stable`. Vývoj 0.2 probíhá ve větvi `axo-0.2`, jejíž build je dostupný jako artefakt GitHub Actions.
- Ověřen sestavitelný web, navigace a stávající nástroje v Chromu. Nativní rozšíření a nové analytické moduly zůstávají v dalších etapách.

- Dashboard Foundation (#3): AXO Office, Global Search nad uloženými stránkami, stav lokálního indexu ve Web Brain, přizpůsobitelné Core widgety a Quick Tools. Připravenost modulů je uvedena přímo na jejich kartách.
- Data Foundation (#4): společná lokální databáze `axo` (IndexedDB přes Dexie, verzované schéma) se stránkami indexu, doménově unikátními assety a jednotlivými výskyty na stránkách. Lokální index AXO 0.1 (`axo-site-search`) se při prvním spuštění jednorázově a ověřeně zkopíruje; původní databáze zůstává beze změny. Výskyty mají původ (čistá adresa stránky nebo varianta s query) a evidence obou původů je nezávislá. Úplný snímek čisté adresy nahrazuje jen starší evidenci téže adresy, varianty se pouze doplňují. Výsledek nezávisí na pořadí doručení snímků. Z URL obrázků se ukládají jen známé neškodné parametry varianty (např. `w`, `q`, `format`), tokeny a podpisy nikdy. Preference v `localStorage` se zatím nemění.
- Extension Foundation (#5): typovaný protokol Data Bridge v jediném modulu `extension/protocol.js` (typy pro AXO i rozšíření, přísná validace zpráv) a schopnosti (capabilities) v `AXO_HELLO` místo porovnávání verzí. AXO je nově zabalené i přímo v rozšíření (`app/index.html`) a připojuje se k vlastnímu service workeru; tlačítko rozšíření dál otevírá preview, přepnutí a přenos dat patří do #6. O2 Domain Adapter rozlišuje skutečné, odvozené a neznámé identifikátory assetů a komponent; schéma databáze verze 2 převádí uložené assety bez ztráty výskytů. Data Bridge 0.6.0 nemá ve výchozím stavu přístup k žádnému webu: o přístup žádá na vyžádání, uživatel ho povolí pro relaci nebo trvale (důvěryhodná doména) a v nastavení AXO ho může odebrat. Screenshoty a pipeta bez přístupu fungují po kliknutí na ikonu AXO nebo zkratkou; starší Data Bridge funguje beze změny.

- Core Integration (#6): ověřitelný místní přenos z Pages do nativního AXO s volbou konfliktních změn, smazání a stavu sitemap. Ikona otevírá samostatnou nativní kartu. Balíček a vydávací workflow zahrnují změny samotné aplikace.

## 0.1
Stávající výchozí verze. Technický audit a opravy jsou popsány v ARCHITECTURE_DECISION.md; detaily vydání viz historie Git a Releases.
