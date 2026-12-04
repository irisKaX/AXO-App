# AXO-App

AXO je samostatné rozšíření Manifest V3 pro Chrome a Microsoft Edge 116+. Kliknutí na ikonu otevře lokální aplikaci ve vlastní kartě nebo aktivuje již otevřenou kartu AXO. Rozšíření funguje offline a nepožaduje oprávnění k webům.

## Vývoj a instalace

Vyžaduje Node.js 20.19+ v řadě 20 nebo 22.12 a novější.

```sh
npm ci
npm run dev
npm run build
```

`npm run dev` spustí lokální náhled rozhraní na http://localhost:3000/. `npm run build` vytvoří celé rozšíření v `dist/`, včetně manifestu, service workeru a aplikace.

1. V Chrome otevřete `chrome://extensions`, v Microsoft Edge `edge://extensions`.
2. Zapněte **Režim pro vývojáře**, zvolte **Načíst rozbalené rozšíření** a vyberte `dist/`. Při instalaci z GitHub Release vyberte rozbalenou složku obsahující `manifest.json`.
3. Pokud máte původní webový spouštěč, nahraďte jej touto verzí. Připněte AXO Extension na panel nástrojů.

## Aktualizace a vydání

Pro vlastní instalaci ponechte klon repozitáře a jednou načtěte jeho složku `dist/`. Při aktualizaci spusťte `git pull --ff-only`, `npm ci` a `npm run build`, u rozšíření klikněte na **Znovu načíst** a otevřete AXO znovu. Tento postup používá Git a stejnou instalační složku.

GitHub Actions ověřuje build po změně. Značka `vX.Y.Z` odpovídající verzi v `extension/manifest.json` spustí vytvoření instalačního ZIPu na GitHub Releases. Lokálně vytvoří ZIP příkaz `npm run package`, který na Linuxu nebo macOS používá `zip` a na Windows PowerShell.

Plně automatické aktualizace běžné instalace řeší Chrome Web Store nebo Microsoft Edge Add-ons. Pro vlastní distribuci podepsaného CRX s aktualizačním manifestem platí omezení podle prohlížeče, platformy a správy zařízení. GitHub Releases samy neaktualizují rozbalenou instalaci. AXO používá jen stávající GitHub a lokální build.

## Kontrola indexace

Nativní API prohlížeče neposkytuje stav v indexu Google. Ruční dotaz `site:<URL>` v Google může najít konkrétní adresu bez přihlášení. Výsledky nejsou úplné a chybějící shoda nedokazuje neindexaci. AXO proto automatickou kontrolu indexace ani stavovou tečku v této verzi nezobrazuje.

## Původní webová verze

Výchozí větev běží jako rozšíření. Soubor `vercel.json` pouze vypíná automatické deploye dříve připojeného projektu. Předchozí webová verze zůstává na záložní větvi `backup/web-before-native`.
