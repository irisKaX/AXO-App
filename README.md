# AXO 0.3 pro Chrome

AXO 0.3 je nativní aplikace v rozšíření **AXO Data Bridge 0.6.4**. Kliknutí na ikonu AXO otevře aplikaci v samostatné kartě. Pokud už používáte nativní AXO, pokračujte podle odstavce **Další aktualizace**, abyste zachovali data a nastavení.

### První instalace

1. V Chromu vytvořte nový místní profil bez synchronizace. Původní profil s AXO 0.1 si ponechte.
2. Z [vydání na GitHubu](https://github.com/irisKaX/AXO-App/releases/tag/v0.6.4) stáhněte přílohu **AXO-Extension-v0.6.4.zip** a rozbalte ji do trvalé složky, například `AXO-native`.
3. Otevřete `chrome://extensions`, zapněte **Režim pro vývojáře**, zvolte **Načíst rozbalené** a vyberte složku přímo obsahující `manifest.json`.
4. V nabídce rozšíření klikněte na **AXO Data Bridge**. Nativní AXO začne s prázdným úložištěm. Přístup k webu potvrďte, až ho příslušný nástroj potřebuje.

**Další aktualizace.** Dokončete rozpracovanou práci, zavřete kartu AXO a rozbalte další oficiální ZIP. Nahraďte obsah stejné instalační složky celým novým balíčkem. Na `chrome://extensions` klikněte u AXO na **Znovu načíst**. Zachovejte instalaci i profil; stejný klíč v manifestu zachovává ID a přístup k místním datům. Rozbalená instalace se aktualizuje ručně.

**Návrat k 0.1.** Otevřete původní profil a [AXO 0.1 na Pages](https://iriskax.github.io/AXO-App/). Původní instalace Bridge v něm zůstává k dispozici. Pro obnovu Bridge je dostupný [balíček v0.5.0](https://github.com/irisKaX/AXO-App/releases/tag/v0.5.0). Nová práce z nativního profilu zůstává v nativním AXO.

### Vývoj a nasazení webu

V CI používáme Node.js 24.

```sh
npm ci
npm run dev
npm run build
```

Vite spouští vývojový web na [localhostu](http://localhost:3000/AXO-App/). Nativní aplikace i vývojové Pages preview používají stejné nástroje. Data Bridge přijímá spojení z nativní stránky a ze vstupních stránek AXO na Pages v kořeni a v `/AXO-App/next/`. Vývojová větev publikuje sestavení webu jako artefakt **AXO-0.2-web**. Nasazení preview a vydání rozšíření se řídí schválením na hlavní větvi.

### Navigace a hluboké odkazy

| Sekce | Cesta |
| --- | --- |
| Dashboard | `#/dashboard` |
| Tools | `#/tools` |
| SEO/GEO | `#/tools/seo`, dále `/metadata`, `/og`, `/headings`, `/links`, `/structured-data` |
| Obrázky | `#/tools/images`, dále `/web`, `/converter`, `/screenshot`, `/editor` |
| QR, Hledání, Color Picker | `#/tools/qr`, `#/tools/search`, `#/tools/color-picker` |
| Workspace a Settings | `#/workspace`, `#/settings` |

Fragment funguje při přímém otevření, obnovení i v historii prohlížeče. Hluboký odkaz určuje obrazovku a tab. Výběr prohlížené URL, výsledky a rozpracované obrázky zůstávají v otevřené relaci AXO a nejsou součástí odkazu. Dashboard dál používá existující místní konfiguraci. Workspace a Settings zatím poskytují navigační vstupy pro další etapu.

### Struktura kódu

- `src/app` obsahuje shell, router a propojení obrazovek včetně předání výsledku z QR do editoru.
- `src/modules` odděluje Dashboard, Workspace a Settings od existujících nástrojů v `src/tools`.
- `src/core/bridge` soustředí Chrome runtime messaging pro aktuální stránku, obrázky, screenshoty, pipetu a Hledání. `src/core/page` spravuje globální výběr stránky, zachycená data a odvozený stav robots.
- `src/core/data` sdružuje sdílený model obrázků a přístup k lokálním preferencím. Dashboard a pipeta používají původní klíče a formáty. Hledání nadále používá svůj stávající IndexedDB.
- `src/core/services` obsahuje společné zpracování a export obrázků. Při budoucí migraci se způsob připojení k prohlížeči řeší v Bridge vrstvě.

```sh
node scripts/check-bridge.mjs
AXO_SCREENSHOT_ONLY=1 xvfb-run -a -s '-screen 0 1280x900x24' node scripts/check-bridge.mjs
```

První příkaz ověřuje routing i existující nástroje. Druhý vyžaduje Chrome, Xvfb a xdotool a ověřuje nativní snímání a pipetu.

### Vývojové preview AXO 0.2

[Stabilní AXO 0.1](https://iriskax.github.io/AXO-App/) a [preview AXO 0.2](https://iriskax.github.io/AXO-App/next/) publikuje jeden workflow GitHub Pages. Kořen se sestavuje z připnutého zdroje AXO 0.1 (`248b0fa`), zatímco `/next/` z celého schváleného SHA v [`.github/axo-preview-ref`](.github/axo-preview-ref). [Revize živého preview](https://iriskax.github.io/AXO-App/next/preview-revision.json) ukazuje přesný nasazený commit.

Pro další etapu změňte v tomto souboru jediný řádek na celé SHA schváleného commitu z tohoto repozitáře. Push změny konfigurace do `main` sestaví obě verze, publikuje je společně a porovná veřejné soubory s buildy. Návrat náhledu provedete obnovením předchozího SHA. Běžné push do `main` zachovávají zvolenou revizi preview.

Preview slouží k práci s rozhraním a lokálními nástroji. Bridge 0.6.0 podporuje také adresu preview. Obě URL mají stejný origin, takže pro izolaci lokálních dat při QA použijte zvláštní profil prohlížeče.

## Instalace a sběr metadat

1. Stáhněte ZIP z [GitHub Releases](https://github.com/irisKaX/AXO-App/releases) nebo jej vytvořte příkazem `npm run package`. Rozbalte ho. Při vývoji lze po `npm run build` načíst přímo složku `extension/`.
2. V `chrome://extensions` nebo `edge://extensions` zapněte režim pro vývojáře a načtěte složku s manifestem jako rozbalené rozšíření. Verze před 0.4.0 používaly ID závislé na instalační cestě. Při přechodu na Data Bridge starou instalaci nahraďte. Veřejný klíč v manifestu zachovává ID nových verzí. Při aktualizaci nahraďte soubory v instalační složce a rozšíření znovu načtěte.
3. Kliknutím na ikonu otevřete nebo aktivujte samostatnou kartu nativního AXO. V nabídce **Choose URL** vyberte otevřenou kartu nebo zadejte adresu. V **Tools → SEO/GEO → Metadata** se zobrazí stav připojení, verze rozšíření a výsledky.
4. Výsledky se načítají automaticky pro vybranou kartu a aktualizují se při její navigaci. Ručně zadaná adresa se vykreslí v dočasné neaktivní kartě, která se po zpracování, zrušení nebo vypršení limitu zavře. AXO zobrazí výslednou URL i po přesměrování.

X-Ray otevřete z widgetu na Dashboardu, ze Side Panelu nebo na aktivní webové kartě zkratkou **Alt+Shift+X**. V toolbaru vyberte vrstvu a klikněte na výskyt. Klávesnicí lze mezi výskyty přecházet tlačítky se šipkami. Side Panel ukáže hodnotu a její zdroj a umožní otevřít stejnou kartu v Page Inspectoru. Escape nebo Vypnout inspekci ukončí. Po změně stránky lze spustit novou inspekci.

Data Bridge potřebuje přístup ke kartám a k HTTP(S) stránkám. Seznam vynechává interní a anonymní karty. DOM se čte jen z hlavního rámce stránky vybrané v AXO. U URL stránek a odkazů odstraňujeme uživatelské údaje, query a fragment. Při navigaci na ručně zadanou adresu zachováváme query a fragment, aby se otevřela správná stránka. Rozšíření během zpracování používá pracovní data v paměti. Collector ukládá filtrované výsledky lokálně do IndexedDB v profilu prohlížeče. AXO výsledky neposílá na server.

## Obrázky z webu

Kliknutím na **Zvětšit** otevřete náhled. Mezi skutečnou velikostí a zobrazením celého obrázku přepnete tlačítky **1 : 1** a **Přizpůsobit**. U údajů o načítání najdete stručné vysvětlivky.

Pro rozšířená metadata, stahování a předávání obrázků do konvertoru použijte Data Bridge 0.4.2 nebo novější. Rozšíření načítá pouze HTTP(S) adresy obrázků z aktuálního snímku. Adresy obrázků zachovávají query, aby například CDN vrátila správnou variantu. Načítání souborů probíhá bez přihlašovacích údajů. Soubor s odpovědí jiného typu než `image/*`, soubor nad 12 MiB nebo soubor nedostupný do 12 sekund se přeskočí. Dávka přenese nejvýš 128 MiB a při částečném úspěchu ukáže počet přeskočených obrázků.

Od verze 0.4.4 se obrázky dají filtrovat podle viditelnosti v analyzovaném DOM. Výchozí filtr zahrnuje i vykreslené obrázky pod okrajem obrazovky. Varianty vybírá prohlížeč přes `currentSrc`. Opakované URL souboru se slučují bez ztráty ALT textů a údajů o výskytech. Nativně odložené obrázky AXO načte bez posouvání stránky. Od verze 0.4.5 se sběr krátce ustaluje po dokončení načítání karty a zahrnuje i přímo určené URL z CSS pozadí a malé vložené obrázky. CSS `image-set()` může v prohlížeči stále obsahovat více alternativ, proto se jeho kandidáti nevypisují jako samostatné obrázky. Obsah přidaný až po interakci se objeví po nové analýze.

## Color Picker

**macOS.** Od verze 0.6.3 je nativní odběr barev dočasně vypnutý. Můžete otevřít historii a zkopírovat uloženou barvu. Příčina [zamrznutí systému](https://github.com/irisKaX/AXO-App/issues/44) zůstává neobjasněná. Na pracovním Macu nespouštějte pipetu ani její zkratku, a to ani ve starších verzích.

**Windows a Linux.** Klikněte na pipetu v liště AXO, přepněte na cílovou kartu ve stejném okně a na stránce najděte požadované místo. Potom klikněte na plovoucí tlačítko **Spustit pipetu AXO**. Chrome tím získá uživatelské gesto pro nativní odběr. Odběr lze vyvolat i klávesami **Alt + Shift + C**, pokud je zkratka přiřazená. Některé verze Chromu ji standardně používají pro skupiny karet. Pro AXO ji lze přiřadit na `chrome://extensions/shortcuts` u příkazu **Pick a screen color with AXO**. Když Chrome vyžaduje potvrzení, objeví se stejné tlačítko. **Esc** ukončí nativní odběr a vrátí plovoucí tlačítko, takže můžete znovu posouvat stránku. Další **Esc** tlačítko zavře. HEX se kopíruje automaticky a barva se přidá do místní historie AXO. Odběr v samotném AXO zůstává dostupný přes **Vybrat v AXO**. Nativní pipeta vyžaduje kartu s dostupným EyeDropper API, typicky stránku na HTTPS.

## Screenshot

Vyberte URL v horní liště a v **Obrázky → Screenshot** zvolte režim. Snímání začne po kliknutí na **Pořídit snímek**. Pokud Chrome vyžaduje potvrzení oprávnění `activeTab`, na ikoně AXO se zobrazí vykřičník. Když má AXO povolený přístup k webu, zobrazí výzvu i na stránce. Zůstaňte na cílové kartě a klikněte na ikonu AXO v liště prohlížeče. Stejnou akci lze vyvolat zkratkou Alt + Shift + S, pokud ji prohlížeč přiřadil. V režimu Element můžete zadat CSS selektor v hlavním rámci nebo kliknout na prvek přímo na stránce. V režimu Area přetáhněte rámeček přes viditelnou část karty. Výběr lze zrušit klávesou Esc.

Výsledkem je lokální PNG s náhledem, rozměry a velikostí. Snímek lze stáhnout, kopírovat do schránky nebo poslat do konvertoru. Full Page skládá viditelné výřezy a obnoví původní pozici posunu. Limit je 36 výřezů, 32 megapixelů a 16 384 px na stranu výsledku. Obsah, který se při posunu mění, se může mezi výřezy lišit.

Tlačítko **Zvětšit** otevře stejný náhled jako u obrázků z webu. Pro hromadné smazání označte snímky a klikněte na **Smazat vybrané**. Před potvrzením zkontrolujte počet snímků. Smazání nelze vrátit.

## Úpravy obrázků

V **Obrázky → Úpravy** otevřete místní soubor nebo použijte tlačítko pro úpravy u webového obrázku, screenshotu či výsledku konverze. Na pracovní ploše můžete ořezávat, otáčet, převracet, přidávat okraje a kreslit oblasti, text, šipky, obdélníky a elipsy. Zpět a Vpřed procházejí změny daného obrázku. **Obnovit originál** načte původní soubor i po převzetí výsledku konverze. Úpravy jsou lokální a zůstávají během aktuální relace. Pracovní plocha přijímá nejvýš 32 megapixelů a 16 384 px na stranu. Výsledek můžete stáhnout jako PNG nebo odeslat do konvertoru bez opětovného nahrání.

## Indikátor indexovatelnosti

Tečka vedle URL ukazuje kombinaci direktiv `robots` a `googlebot` z meta značek vykreslené stránky: `index/follow`, `noindex/follow`, `index/nofollow` nebo `noindex/nofollow`. Direktiva `none` znamená `noindex` i `nofollow`. Bez dat nebo při zkrácených datech bez jednoznačné direktivy se zobrazí **Neznámý stav**.

Kontrola čte DOM, takže nezahrnuje HTTP stav (např. 404), hlavičku `X-Robots-Tag`, pravidla `robots.txt` ani odkaz canonical. Skutečná indexace v Googlu vyžaduje samostatné ověření.

## Protokol a vydávání

Data Bridge přijímá zprávy z hlavního rámce podporovaných vstupních stránek AXO. `AXO_HELLO` vrací verzi protokolu a rozšíření. Web následně otevírá port `AXO_DATA_V2`, který poskytuje seznam karet a oznámení o jejich navigaci. `AXO_METADATA` požaduje jeden snímek vykreslené stránky podle ID karty nebo URL, `AXO_RESULT` vrací odpovídající výsledek nebo chybu. Každý požadavek má korelační ID. Nový požadavek, `AXO_CANCEL` nebo odpojení portu ruší rozpracovanou analýzu. Vyhodnocení a prezentace probíhají ve webu.

Příkaz `npm run package` sestaví aktuální zdroje a přibalí aplikaci do `app/` v ZIPu. První nativní vydání spustí Iris po schváleném merge přes Actions → Publish AXO Data Bridge → Run workflow na větvi `main`. Pro budoucí vydání workflow sleduje i změny samotné aplikace, statických souborů, konfigurace buildu a závislostí. Po schváleném pushi do `main` zvolí novější verzi z manifestu nebo zvýší poslední patch. Otestuje balíček před vytvořením GitHub Release. Instalace rozbaleného ZIPu se aktualizuje ručně ve stejné složce se zachováním ID.

### Ochrana dat Collectoru v kandidátovi P0.1

Při otevření profilu v této verzi se může snížit počet prohledatelných stránek. Neověřené starší texty, snímky analýz a ALT se nepoužívají. V **Hledání** použijte **Sbírat neprohledané**. Živý snímek obnovíte novou analýzou stránky v aktuálním rozšíření. Obnova používá dosavadní přístupy a spouští ji uživatel.

- HTML a živý DOM používají společná pravidla v `src/core/collector/privacy.ts`. Nadpisy a odkazy se smíšeným obsahem čtou pouze veřejnou část. U chráněného tlačítka se zachová druh a akce bez názvu. Filtr odstraňuje přihlašovací údaje a nepovolené parametry také z adres vložených do textu, popisku nebo HTML důkazu.
- `structured.ts` zpracuje nejvýše prvních 20 bloků JSON-LD do 200 000 znaků na blok. Kolekce i index vznikají ze stejného filtrovaného grafu. Kromě číselného stránkování mohou v JSON-LD zůstat známé veřejné parametry médií, identifikátor odkazu O2 a doslovná šablona `{search_term_string}`. Běžná ID jako `#tariff-a404479` slouží k párování v Preflightu. Maskované odkazy `@id` používají lokální identifikátory pro zachování vazby nabídek. Chybné bloky se počítají bez obsahu.
- Původ dokládá `protection: 1` u nového snímku, stránky a výskytu. Čtení přes `database()` uplatňuje pravidla i po návratu ze starší verze. Databáze se neresetuje a původní záznamy v profilu mohou do nového sběru fyzicky zůstat. Starší verze AXO tuto ochranu nemají. Uchovávejte profil i dřívější zálohy soukromě.
- Adresy s prázdným otazníkem a bez něj zůstávají samostatnými klíči. Záznamy stránek s nepovoleným klíčem se v profilu ponechají stranou. Hledání a náhled přenosu uvádějí počet vynechaných záznamů bez zpřístupnění adresy. Import souboru s nepovoleným klíčem se zastaví před zápisem.
- Náhled a zápis přenosu používají stejný filtr jako import. Nový formát `axo-transfer-3` vyžaduje aktuální AXO. Import v1 a v2 vždy vyřadí nedoložené texty, i kdyby obsahovaly značku nové verze. Zůstávají bezpečné URL, identifikátory, časy, předvolby a stav sitemap. Používejte pouze vlastní důvěryhodné archivy. Kontrolní součet ověřuje neporušenost souboru, původce souboru neověřuje.

Cílená kontrola po `npm run package` se spouští přes `AXO_PRIVACY_ONLY=1 node scripts/check-bridge.mjs` ve webovém profilu. `AXO_CORE_ONLY=1 node scripts/check-bridge.mjs` ověřuje také nativní přenos, přerušení importu a opětovné načtení rozšíření. Oba testy používají dočasný profil.

### Volitelný přenos existujících dat (mimo čistou instalaci)

1. Až po schválení zpřístupněte toto sestavení jako preview na **stejném Pages originu**, kde jsou data. Dokončete nebo uložte práci v otevřených nástrojích a zastavte indexování. Ukončete všechny procesy Chrome pro zdrojový profil. Pořiďte soukromou studenou zálohu profilu a samostatnou pracovní kopii. Původní profil ponechte ukončený až do rozhodnutí o přechodu.
2. V pracovní kopii otevřete přímo `/AXO-App/next/?transfer` bez dalších karet AXO. Stránka nespouští běžné nástroje ani průběžnou migraci. Porovnejte index 0.1 s databází 0.2. U každého rozdílu zvolte požadovaný obsah, včetně chybějícího záznamu při smazání a stavu sitemap. Zkontrolujte i případné hromadné volby. Export znovu zkontroluje zdroj a vytvoří lokální soubor `axo-transfer.json`. Obsahuje také assety, výskyty, snímky stránek, metadata a uložené preference. Soubor i profil patří do chráněného místního úložiště.
3. Jako cílový profil můžete použít pracovní kopii původního profilu, pokud má prázdné nativní úložiště AXO. Tím si zachováte i dosavadní konfiguraci Data Bridge v Chromu. Při použití nového profilu znovu udělte potřebná oprávnění. Zavřete exportní kartu a v cíli nainstalujte ověřený ZIP se stejným ID rozšíření. V **Settings → Přenos dat AXO** vyberte vlastní export. Ponechte otevřenou jen přenosovou kartu. Import zkontroluje SHA-256, v jedné transakci načte tabulky zpět a ověří každý záznam. Uložení předvoleb může po přerušení dokončit další spuštění. Odlišná data v cíli vyžadují samostatný čistý profil. Pokud existuje další uživatelský index, který je třeba zachovat a sloučit, přechod pozastavte.
4. Před povolením běžných zápisů ověřte hlášení **Přenos ověřen**, počty, zvolené rozdíly, hledání, nastavení a otevření nativní karty ikonou. Přenos se týká uložených dat AXO; soubory rozpracované v paměti dokončete před ukončením původního profilu.
5. Pro rollback během ověřování zavřete cílový profil a vraťte se k původnímu profilu s původní verzí rozšíření a Pages. Ověřte starý index, stav sitemap a předvolby před obnovením zápisů. Objeví-li se po schválení nové produkční zápisy v cíli, nejprve zastavte zápisy a zálohujte oba profily. Návrat v této fázi vyžaduje samostatné vypořádání změn.
