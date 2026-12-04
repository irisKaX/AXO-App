# AXO Extension

AXO Extension v0.1.0 je základ osobního pracovního prostředí v samostatné kartě prohlížeče. Výchozí Dashboard obsahuje pět prázdných widgetů. Tools a Settings mají připravené obrazovky.

## Lokální vývoj

Vyžaduje Node.js 20.19+ v řadě 20 nebo 22.12 a novější. Pro balení použijte na Linuxu nebo macOS příkaz `zip`, ve Windows je potřeba Windows PowerShell.

```sh
npm install
npm run dev
```

Otevřete http://localhost:3000/. Vývojový server zobrazuje aplikační rozhraní. Chování ikony prohlížeče lze ověřit v nainstalovaném buildu.

```sh
npm run check
npm run build
npm run package
```

Kontrola používá TypeScript, build vytvoří `dist/` a balení po novém buildu uloží `AXO-Extension-v0.1.0.zip` do kořene projektu.

## Instalace

1. Vytvořte `dist/` nebo rozbalte instalační ZIP do samostatné složky.
2. V Chrome otevřete `chrome://extensions`, v Microsoft Edge otevřete `edge://extensions`. Použijte verzi 116 nebo novější.
3. Zapněte režim pro vývojáře. Zvolte **Načíst rozbalené rozšíření** a vyberte složku, která přímo obsahuje `manifest.json`.
4. V nabídce rozšíření připněte AXO Extension na panel nástrojů a klikněte na jeho ikonu. Další kliknutí aktivuje existující kartu AXO.

Po instalaci jsou všechny soubory dostupné místně a aplikace funguje offline. Manifest nežádá žádná dodatečná oprávnění.

## Aktualizace a vydání

Spusťte znovu `npm run build` nebo nahraďte soubory v instalační složce obsahem nového ZIP. Klikněte na **Znovu načíst** u AXO Extension v přehledu rozšíření a obnovte otevřenou kartu AXO.

Pro vydání aktualizujte verzi v `package.json`, `package-lock.json` a `public/manifest.json`. Push odpovídající značky (například `v0.1.0`) spustí GitHub Actions, který zkontroluje typy, vytvoří produkční build a přidá ZIP k vydání.

## Struktura

- `src/App.tsx` řídí výběr obrazovky.
- `src/layout/` obsahuje hlavičku, navigaci a oblast hlavního obsahu.
- `src/screens/` obsahuje Dashboard a jeho mřížku.
- `src/components/` obsahuje znovupoužitelný kontejner widgetu.
- `src/styles.css` obsahuje globální styly a responzivní rozvržení.
- `public/` obsahuje manifest, service worker a místní ikony.
- `scripts/package.mjs` a `.github/workflows/build.yml` zajišťují balení a vydání.
