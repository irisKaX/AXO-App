# AXO pro Chrome

AXO je nativní aplikace v rozšíření **AXO Data Bridge**. Kliknutí na ikonu AXO otevře aplikaci v samostatné kartě. Pokud už používáte nativní AXO, pokračujte podle odstavce **Další aktualizace**, abyste zachovali data a nastavení.

[Stav projektu](PROJECT_STATE.md) · [Plán](ROADMAP.md) · [Historie vydání](CHANGELOG.md)

### První instalace

1. V Chromu vytvořte nový místní profil bez synchronizace. Původní profil s AXO 0.1 si ponechte.
2. Z [vydání na GitHubu](https://github.com/irisKaX/AXO-App/releases/latest) stáhněte přílohu `AXO-Extension-v<verze>.zip` a rozbalte ji do trvalé složky, například `AXO-native`.
3. Otevřete `chrome://extensions`, zapněte **Režim pro vývojáře**, zvolte **Načíst rozbalené** a vyberte složku přímo obsahující `manifest.json`.
4. V nabídce rozšíření klikněte na **AXO Data Bridge**. Nativní AXO začne s prázdným úložištěm. Přístup k webu potvrďte, až ho příslušný nástroj potřebuje.

### Další aktualizace

Dokončete rozpracovanou práci, zavřete kartu AXO a rozbalte další oficiální ZIP. Nahraďte obsah stejné instalační složky celým novým balíčkem. Na `chrome://extensions` klikněte u AXO na **Znovu načíst**. Zachovejte instalaci i profil; stejný klíč v manifestu zachovává ID a přístup k místním datům. Rozbalená instalace se aktualizuje ručně.

**Návrat k 0.1.** Otevřete původní profil a [AXO 0.1 na Pages](https://iriskax.github.io/AXO-App/). Původní instalace Bridge v něm zůstává k dispozici. Pro obnovu Bridge je dostupný [balíček v0.5.0](https://github.com/irisKaX/AXO-App/releases/tag/v0.5.0). Nová práce z nativního profilu zůstává v nativním AXO.

### Vývoj a nasazení webu

V CI používáme Node.js 24.

```sh
npm ci
npm run dev
npm run build
```

Vite spouští vývojový web na [localhostu](http://localhost:3000/AXO-App/). Nativní aplikace i vývojové Pages preview používají stejné nástroje. Data Bridge přijímá spojení z nativní stránky a ze vstupních stránek AXO na Pages v kořeni a v `/AXO-App/next/`. Nasazení preview a vydání rozšíření se řídí schválením na hlavní větvi.

### Navigace a hluboké odkazy

| Sekce | Cesta |
| --- | --- |
| Dashboard | `#/dashboard` |
| Page Inspector, Preflight a X-Ray | `#/inspector`, `#/preflight`, `#/xray` |
| PDF dokumenty | `#/tools/pdf` |
| WebP Konvertor, Screenshot a Editor | `#/tools/images/converter`, `#/tools/images/screenshot`, `#/tools/images/editor` |
| QR, Hledání, Color Picker | `#/tools/qr`, `#/tools/search`, `#/tools/color-picker` |
| Workspace (zatím prázdný) a Nastavení | `#/workspace`, `#/settings` |

Staré odkazy na SEO nástroje a Obrázky z webu vedou do odpovídajících sekcí Inspectoru. Spodní dock nabízí WebP, Screenshot, Editor, QR a PDF. Kapátko je v záhlaví. Zkratky pro otevření AXO a Side Panelu jsou **Alt+Shift+S** a **Alt+Shift+P**.

### Struktura kódu

- `src/app` obsahuje shell, router a propojení obrazovek včetně předání výsledku z QR do editoru.
- `src/modules` obsahuje Dashboard, Inspector, Preflight, X-Ray, panel, Workspace a Nastavení. Samostatné nástroje jsou v `src/tools`.
- `src/core/bridge` soustředí Chrome runtime messaging pro aktuální stránku, obrázky, screenshoty, pipetu a Hledání. `src/core/page` spravuje globální výběr stránky, zachycená data a odvozený stav robots.
- `src/core/data` spravuje lokální databázi IndexedDB přes Dexie, identitu dat, předvolby a migrace.
- `src/core/services` obsahuje společné zpracování a export obrázků.

```sh
node scripts/check-bridge.mjs
AXO_SCREENSHOT_ONLY=1 xvfb-run -a -s '-screen 0 1280x900x24' node scripts/check-bridge.mjs
```

První příkaz ověřuje routing i existující nástroje. Druhý vyžaduje Chrome, Xvfb a xdotool a ověřuje nativní snímání a pipetu.

### Vývojové preview

[Stabilní AXO 0.1](https://iriskax.github.io/AXO-App/) a [preview AXO](https://iriskax.github.io/AXO-App/next/) publikuje jeden workflow GitHub Pages. Kořen se sestavuje z připnutého zdroje AXO 0.1 (`248b0fa`), zatímco `/next/` z celého schváleného SHA v [`.github/axo-preview-ref`](.github/axo-preview-ref). [Revize živého preview](https://iriskax.github.io/AXO-App/next/preview-revision.json) ukazuje přesný nasazený commit.

Pro další etapu změňte v tomto souboru jediný řádek na celé SHA schváleného commitu z tohoto repozitáře. Push změny konfigurace do `main` sestaví obě verze, publikuje je společně a porovná veřejné soubory s buildy. Návrat náhledu provedete obnovením předchozího SHA. Běžné push do `main` zachovávají zvolenou revizi preview.

Preview slouží k práci s rozhraním a lokálními nástroji. Obě URL mají stejný origin, takže pro izolaci lokálních dat při QA použijte zvláštní profil prohlížeče.

## Kontrola stránky

1. Otevřete kontrolovanou stránku a v záhlaví AXO vyberte její kartu.
2. Pokud je třeba, povolte přístup k webu. Oprávnění můžete později změnit v Nastavení.
3. V Page Inspectoru zvolte **Analyzovat** a otevřete Metadata nebo další sekci. U uloženého výsledku zkontrolujte čas a zdroj sběru.
4. Pro kontrolu před publikací otevřete Preflight a zvolte rozsah kontroly.

X-Ray otevřete z widgetu na Dashboardu, ze Side Panelu nebo na aktivní webové kartě zkratkou **Alt+Shift+X**. V toolbaru vyberte vrstvu a klikněte na výskyt. Klávesnicí lze mezi výskyty přecházet tlačítky se šipkami. Side Panel ukáže hodnotu a její zdroj a umožní otevřít stejnou kartu v Page Inspectoru. Escape nebo Vypnout inspekci ukončí. Po změně stránky lze spustit novou inspekci.

AXO uchovává pracovní data lokálně v profilu prohlížeče. V Nastavení lze samostatně odstranit mezipaměť analýz a náhledů, soubory nebo předvolby. Výchozí volbou je jen mezipaměť. Přístupy k webům se spravují zvlášť.

## Obrázky z webu

Kliknutím na **Zvětšit** otevřete náhled. Mezi skutečnou velikostí a zobrazením celého obrázku přepnete tlačítky **1 : 1** a **Přizpůsobit**. U údajů o načítání najdete stručné vysvětlivky.

Pro rozšířená metadata, stahování a předávání obrázků do konvertoru použijte Data Bridge 0.4.2 nebo novější. Rozšíření načítá pouze HTTP(S) adresy obrázků z aktuálního snímku. Adresy obrázků zachovávají query, aby například CDN vrátila správnou variantu. Načítání souborů probíhá bez přihlašovacích údajů. Soubor s odpovědí jiného typu než `image/*`, soubor nad 12 MiB nebo soubor nedostupný do 12 sekund se přeskočí. Dávka přenese nejvýš 128 MiB a při částečném úspěchu ukáže počet přeskočených obrázků.

Od verze 0.4.4 se obrázky dají filtrovat podle viditelnosti v analyzovaném DOM. Výchozí filtr zahrnuje i vykreslené obrázky pod okrajem obrazovky. Varianty vybírá prohlížeč přes `currentSrc`. Opakované URL souboru se slučují bez ztráty ALT textů a údajů o výskytech. Nativně odložené obrázky AXO načte bez posouvání stránky. Od verze 0.4.5 se sběr krátce ustaluje po dokončení načítání karty a zahrnuje i přímo určené URL z CSS pozadí a malé vložené obrázky. CSS `image-set()` může v prohlížeči stále obsahovat více alternativ, proto se jeho kandidáti nevypisují jako samostatné obrázky. Obsah přidaný až po interakci se objeví po nové analýze.

## Color Picker

**macOS.** Od verze 0.6.3 je nativní odběr barev dočasně vypnutý. Můžete otevřít historii a zkopírovat uloženou barvu. Příčina [zamrznutí systému](https://github.com/irisKaX/AXO-App/issues/44) zůstává neobjasněná. Na pracovním Macu nespouštějte pipetu ani její zkratku, a to ani ve starších verzích.

**Windows a Linux.** Klikněte na pipetu v liště AXO, přepněte na cílovou kartu ve stejném okně a na stránce najděte požadované místo. Potom klikněte na plovoucí tlačítko **Spustit pipetu AXO**. Chrome tím získá uživatelské gesto pro nativní odběr. Odběr lze vyvolat i klávesami **Alt + Shift + C**, pokud je zkratka přiřazená. Některé verze Chromu ji standardně používají pro skupiny karet. Pro AXO ji lze přiřadit na `chrome://extensions/shortcuts` u příkazu **Pick a screen color with AXO**. Když Chrome vyžaduje potvrzení, objeví se stejné tlačítko. **Esc** ukončí nativní odběr a vrátí plovoucí tlačítko, takže můžete znovu posouvat stránku. Další **Esc** tlačítko zavře. HEX se kopíruje automaticky a barva se přidá do místní historie AXO. Odběr v samotném AXO zůstává dostupný přes **Vybrat v AXO**. Nativní pipeta vyžaduje kartu s dostupným EyeDropper API, typicky stránku na HTTPS.

## Screenshot

Vyberte URL v horní liště a v **Screenshot** zvolte režim. Snímání začne po kliknutí na **Pořídit snímek**. Pokud Chrome vyžaduje potvrzení oprávnění `activeTab`, na ikoně AXO se zobrazí vykřičník. Když má AXO povolený přístup k webu, zobrazí výzvu i na stránce. Zůstaňte na cílové kartě a klikněte na ikonu AXO v liště prohlížeče. Stejnou akci lze vyvolat zkratkou Alt + Shift + S, pokud ji prohlížeč přiřadil. V režimu Element můžete zadat CSS selektor v hlavním rámci nebo kliknout na prvek přímo na stránce. V režimu Area přetáhněte rámeček přes viditelnou část karty. Výběr lze zrušit klávesou Esc.

Výsledkem je lokální PNG s náhledem, rozměry a velikostí. Snímek lze stáhnout, kopírovat do schránky nebo poslat do konvertoru. Full Page skládá viditelné výřezy a obnoví původní pozici posunu. Limit je 36 výřezů, 32 megapixelů a 16 384 px na stranu výsledku. Obsah, který se při posunu mění, se může mezi výřezy lišit.

Tlačítko **Zvětšit** otevře stejný náhled jako u obrázků z webu. Pro hromadné smazání označte snímky a klikněte na **Smazat vybrané**. Před potvrzením zkontrolujte počet snímků. Smazání nelze vrátit.

## Úpravy obrázků

V **Editor** otevřete místní soubor nebo použijte tlačítko pro úpravy u webového obrázku, screenshotu či výsledku konverze. Na pracovní ploše můžete ořezávat, otáčet, převracet, přidávat okraje a kreslit oblasti, text, šipky, obdélníky a elipsy. Zpět a Vpřed procházejí změny daného obrázku. **Obnovit originál** načte původní soubor i po převzetí výsledku konverze. Úpravy jsou lokální a zůstávají během aktuální relace. Pracovní plocha přijímá nejvýš 32 megapixelů a 16 384 px na stranu. Výsledek můžete stáhnout jako PNG nebo odeslat do konvertoru bez opětovného nahrání.

## Indikátor indexovatelnosti

Tečka vedle URL ukazuje kombinaci direktiv `robots` a `googlebot` z meta značek vykreslené stránky: `index/follow`, `noindex/follow`, `index/nofollow` nebo `noindex/nofollow`. Direktiva `none` znamená `noindex` i `nofollow`. Bez dat nebo při zkrácených datech bez jednoznačné direktivy se zobrazí **Neznámý stav**.

Kontrola čte DOM, takže nezahrnuje HTTP stav (např. 404), hlavičku `X-Robots-Tag`, pravidla `robots.txt` ani odkaz canonical. Skutečná indexace v Googlu vyžaduje samostatné ověření.

## Protokol a vydávání

Data Bridge přijímá zprávy z hlavního rámce podporovaných vstupních stránek AXO. `AXO_HELLO` vrací verzi protokolu a rozšíření. Web následně otevírá port `AXO_DATA_V2`, který poskytuje seznam karet a oznámení o jejich navigaci. `AXO_METADATA` požaduje jeden snímek vykreslené stránky podle ID karty nebo URL, `AXO_RESULT` vrací odpovídající výsledek nebo chybu. Každý požadavek má korelační ID. Nový požadavek, `AXO_CANCEL` nebo odpojení portu ruší rozpracovanou analýzu. Vyhodnocení a prezentace probíhají ve webu.

`npm run package` sestaví lokální ZIP včetně aplikace v `app/`. Verzi rozšíření určuje `extension/manifest.json`. Pro vydání platí [projektová pravidla](AGENTS.md) a [postup předání](docs/WORKFLOW.md). Změny vstupů balíčku na `main` mohou spustit publikaci. Před vydáním je nutné schválení Iris pro konkrétní verzi a SHA-256.

### Volitelný přenos existujících dat (mimo čistou instalaci)

1. Až po schválení zpřístupněte toto sestavení jako preview na **stejném Pages originu**, kde jsou data. Dokončete nebo uložte práci v otevřených nástrojích a zastavte indexování. Ukončete všechny procesy Chrome pro zdrojový profil. Pořiďte soukromou studenou zálohu profilu a samostatnou pracovní kopii. Původní profil ponechte ukončený až do rozhodnutí o přechodu.
2. V pracovní kopii otevřete přímo `/AXO-App/next/?transfer` bez dalších karet AXO. Stránka nespouští běžné nástroje ani průběžnou migraci. Porovnejte index 0.1 s databází 0.2. U každého rozdílu zvolte požadovaný obsah, včetně chybějícího záznamu při smazání a stavu sitemap. Zkontrolujte i případné hromadné volby. Export znovu zkontroluje zdroj a vytvoří lokální soubor `axo-transfer.json`. Obsahuje také assety, výskyty, snímky stránek, metadata a uložené preference. Soubor i profil patří do chráněného místního úložiště.
3. Jako cílový profil můžete použít pracovní kopii původního profilu, pokud má prázdné nativní úložiště AXO. Tím si zachováte i dosavadní konfiguraci Data Bridge v Chromu. Při použití nového profilu znovu udělte potřebná oprávnění. Zavřete exportní kartu a v cíli nainstalujte ověřený ZIP se stejným ID rozšíření. V **Settings → Přenos dat AXO** vyberte vlastní export. Ponechte otevřenou jen přenosovou kartu. Import zkontroluje SHA-256, v jedné transakci načte tabulky zpět a ověří každý záznam. Uložení předvoleb může po přerušení dokončit další spuštění. Odlišná data v cíli vyžadují samostatný čistý profil. Pokud existuje další uživatelský index, který je třeba zachovat a sloučit, přechod pozastavte.
4. Před povolením běžných zápisů ověřte hlášení **Přenos ověřen**, počty, zvolené rozdíly, hledání, nastavení a otevření nativní karty ikonou. Přenos se týká uložených dat AXO; soubory rozpracované v paměti dokončete před ukončením původního profilu.
5. Pro rollback během ověřování zavřete cílový profil a vraťte se k původnímu profilu s původní verzí rozšíření a Pages. Ověřte starý index, stav sitemap a předvolby před obnovením zápisů. Objeví-li se po schválení nové produkční zápisy v cíli, nejprve zastavte zápisy a zálohujte oba profily. Návrat v této fázi vyžaduje samostatné vypořádání změn.
