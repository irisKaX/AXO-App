# AXO-App

AXO je samostatná webová aplikace s Dashboardem, pěti widgety a navigací do SEO/GEO a Settings. Produkční adresa je [axo-app-ashy.vercel.app](https://axo-app-ashy.vercel.app/) a funguje v běžné kartě i bez rozšíření. Web vyžaduje připojení k internetu.

## Lokální vývoj a změny

Vyžaduje Node.js 20.19+ v řadě 20 nebo 22.12 a novější.

```sh
npm ci
npm run dev
npm run build
```

Vývojová adresa je http://localhost:3000/. Produkční build webu je v `dist/`. Po každé dokončené změně spusťte `npm run build`, vytvořte commit a pushněte jej do `main`.

## Produkce na Vercelu

GitHub repozitář [irisKaX/AXO-App](https://github.com/irisKaX/AXO-App) je zdroj produkčního kódu. Vercel nasazuje každý push do produkční větve `main` na stejnou adresu. Konfigurace v `vercel.json` používá Vite, `npm ci`, `npm run build` a výstup `dist/`.

Pokud bude potřeba obnovit propojení, otevřete existující projekt **axo-app** v týmu **axo21** na Vercelu. V **Settings → Git → Connected Git Repository** připojte `irisKaX/AXO-App`. Pokud GitHub vyžádá autorizaci, při instalaci nebo konfiguraci aplikace **Vercel** vyberte repozitář **AXO-App**. V **Settings → Environments → Production** ověřte, že produkční větví je `main`. V **Settings → Domains** ověřte přiřazení `axo-app-ashy.vercel.app` k produkci. Projekt můžete nasadit pushem commitu do `main`.

## Volitelný spouštěč pro Chrome a Edge

Verze spouštěče 0.2.0 otevírá produkční URL nebo aktivuje stávající kartu AXO. Oprávnění je omezené na produkční doménu, aby spouštěč mohl najít i kartu otevřenou ručně.

1. Stáhněte ZIP spouštěče z [GitHub Releases](https://github.com/irisKaX/AXO-App/releases) nebo jej vytvořte příkazem `npm run package`. Pro balení je na Linuxu nebo macOS potřeba příkaz `zip`, ve Windows Windows PowerShell.
2. ZIP rozbalte a v Chrome otevřete `chrome://extensions`, v Microsoft Edge `edge://extensions`.
3. Zapněte režim pro vývojáře, zvolte **Načíst rozbalené rozšíření** a vyberte složku přímo obsahující `manifest.json`. Při práci se zdrojovým kódem můžete načíst přímo složku `extension/`.
4. Připněte AXO Extension na panel nástrojů. Pokud používáte původní verzi 0.1.0, jednorázově ji nahraďte spouštěčem.

Další aktualizace webu získáte otevřením nebo obnovením stránky. Nový ZIP je potřeba pouze při vydání změny samotného spouštěče. Pro takové vydání upravte verzi v `extension/manifest.json` a pushněte odpovídající značku `vX.Y.Z`. GitHub Actions vytvoří ZIP obsahující pouze rozšíření a připojí ho k vydání.

## Struktura

- `src/`, `index.html` a `public/` obsahují webovou aplikaci.
- `extension/` obsahuje samostatný Manifest V3, service worker a ikony spouštěče.
- `vercel.json` řídí webový build pro Vercel, `scripts/package.mjs` balí spouštěč.

## Indexace v Googlu

Kliknutím na tečku u vybrané veřejné URL spusťte orientační dotaz `site:<URL>`. Základní kontrola běží bez přihlášení. Modrá znamená, že se přesná URL objevila v organických výsledcích Google, žlutá, že se v dodané sadě výsledků neobjevila. Google negarantuje úplnost výsledků operátoru `site:`. Šedá označuje neznámý stav a tooltip uvádí zdroj a čas poslední kontroly.

### Zapnutí základní kontroly

1. Vytvořte klíč v [SerpApi](https://serpapi.com/pricing). Bezplatný tarif nabízí 250 vyhledávání měsíčně.
2. V projektu Vercel přidejte serverovou proměnnou `SERPAPI_API_KEY` do prostředí **Production** a znovu nasaďte projekt. Použijte serverovou proměnnou bez prefixu `VITE_`.
3. Pro veřejný endpoint `/api/index-check` nastavte v projektu Vercel omezení frekvence podle možností tarifu a ponechte limit útraty u poskytovatele. Úspěšné odpovědi se ukládají do CDN cache na hodinu. Pro lokální zkoušku funkce použijte `vercel dev`.

Kontrola odesílá vybranou URL bez fragmentu poskytovateli. Používejte veřejné adresy bez soukromých údajů v parametrech.

### Volitelné ověření přes Google Search Console

V Settings můžete připojit Google účet. Pokud Search Console vrátí pro danou URL stav, přednost dostane její výsledek. Zelená znamená potvrzenou indexaci, červená vyloučenou nebo neplatnou URL podle Search Console. Pro ostatní URL se použije základní vyhledávání.

Nastavení pro správce:

1. V [Google Cloud Console](https://console.cloud.google.com/) vyberte projekt a zapněte **Google Search Console API**.
2. V **Google Auth Platform** nastavte značku a publikum. Pro externí aplikaci v testovacím režimu přidejte svůj účet do **Test users**. V **Data Access** použijte oprávnění pouze pro čtení `https://www.googleapis.com/auth/webmasters.readonly`.
3. V **Clients** vytvořte OAuth klienta typu **Web application**. Do **Authorized JavaScript origins** přidejte `https://axo-app-ashy.vercel.app` a pro lokální vývoj případně `http://localhost:3000`.
4. V projektu Vercel přidejte **Settings → Environment Variables → Production → `VITE_GOOGLE_CLIENT_ID`** s hodnotou OAuth Client ID a spusťte nasazení znovu. Pro lokální vývoj použijte stejnou proměnnou v `.env.local`. Client ID je veřejný identifikátor; klientský secret do aplikace nepřidávejte.
5. V AXO otevřete **Settings**, klikněte na **Connect Google Search Console** a autorizujte účet s přístupem k ověřené službě pro tuto URL v [Search Console](https://search.google.com/search-console). Google vrací známý stav svého indexu. Přístupový token drží AXO pouze v paměti aktuální karty.

Bez konfigurace SerpApi i dostupného výsledku Search Console zůstane tečka šedá.
