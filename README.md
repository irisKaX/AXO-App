# AXO-App

[AXO Web](https://iriskax.github.io/AXO-App/) je aplikace na GitHub Pages. Dashboard, widgety, navigace a výběr URL fungují v běžné kartě. Sběr metadat používá volitelné rozšíření AXO Data Bridge pro Chrome a Edge 116+.

## Vývoj a nasazení webu

V CI používáme Node.js 24.

```sh
npm ci
npm run dev
npm run build
```

Vite spouští aplikaci na portu 3000 pod cestou `/AXO-App/`. Build do `dist/` obsahuje pouze web. Zdroj GitHub Pages je nastavený na **GitHub Actions**. Push do `main` sestaví a nasadí web. Komunikace s rozšířením funguje na produkční adrese, kde lze ověřit celý postup.

## Instalace a sběr metadat

1. Stáhněte ZIP z [GitHub Releases](https://github.com/irisKaX/AXO-App/releases) nebo jej vytvořte příkazem `npm run package`. Rozbalte ho. Při vývoji můžete použít přímo složku `extension/`.
2. V `chrome://extensions` nebo `edge://extensions` zapněte režim pro vývojáře a načtěte složku s manifestem jako rozbalené rozšíření. Verze před 0.4.0 používaly ID závislé na instalační cestě. Při přechodu na Data Bridge starou instalaci nahraďte. Veřejný klíč v manifestu zachovává ID nových verzí. Při aktualizaci nahraďte soubory v instalační složce a rozšíření znovu načtěte.
3. Kliknutím na ikonu otevřete nebo aktivujte AXO Web. V nabídce **SEO/GEO → Metadata** se zobrazí stav připojení a verze.
4. Na analyzované stránce klikněte pravým tlačítkem a vyberte **Collect page metadata for AXO**. V AXO vyberte **Open page** a klikněte na **Load latest capture**. Pro ručně zadanou adresu ji nejprve vyberte přes **Choose URL**, přepněte na **Manually entered URL** a otevřete odkaz. Sběr spusťte v otevřené kartě. Pokud server přesměruje na jinou adresu, výsledek zobrazíte volbou **Open page**.

Rozšíření čte vykreslený DOM hlavního rámce pouze po vyvolání kontextové nabídky. Prohlížeč k tomu uděluje dočasný přístup `activeTab`. Omezené stránky prohlížeče nejsou dostupné. Nejnovější sběr je v paměti relace rozšíření a zaniká při restartu prohlížeče nebo znovunačtení rozšíření. Z URL odstraňujeme uživatelské údaje, query a fragment. Při ověřování ruční URL se porovnává takto očištěná adresa. Rozsah sběru zahrnuje i JSON-LD a dostupné deklarace Microdata/RDFa. Výsledky pocházejí z obsahu stránky, proto sběr spouštějte na stránkách, jejichž obsah chcete zobrazit v AXO.

## Protokol a vydávání

Data Bridge přijímá zprávy pouze z hlavního rámce produkčního AXO Web. `AXO_HELLO` vrací verzi protokolu a rozšíření. `AXO_READ_CAPTURE` s podporovanou verzí protokolu vrací poslední lokální sběr nebo jeho stav. Rozšíření neprovádí síťové požadavky a web zobrazuje získaná data jako text. Vyhodnocení a prezentace probíhají ve webu.

ZIP obsahuje pouze soubory rozšíření. Změny webu se nasazují samostatně. Vydání rozšíření spouští značka `vX.Y.Z`, která odpovídá verzi v manifestu, ukazuje na commit z `main` a obsahuje změnu v `extension/` od předchozí značky. Na Linuxu nebo macOS používá balení `zip`, ve Windows PowerShell.
