# AXO · Galerie widgetů (O₂ Light)

Interaktivní galerie všech widgetů Dashboardu pro návrh a převzetí (#125). Samostatný nástroj mimo rozšíření: nic z něj nejde do buildu, ZIPu ani produkčního Dashboardu.

- 11 widgetů, 29 velikostí (XS 201×124, S 417×124, M 417×264, L 634×264 px při 1366×768), 55 stavů.
- Pohled Dashboard 1366 × 768 s výchozím rozložením.
- Přehrání, pozastavení a vypnutí animací; respektuje `prefers-reduced-motion`.
- Ukázková data z veřejných stránek www.o2.cz (18. 12. 2026), ilustrativní stavy jsou označené. Galerie nečte ani nemění data AXO; skutečně funguje jen přetažení souborů a vytvoření QR (sdílený `src/tools/qr/qrGenerator`).

## Sestavení

Z kořene repozitáře, po `npm ci`:

```bash
npx tsc -p tools/widget-gallery
```

```bash
npx vite build --config tools/widget-gallery/vite.config.ts && node tools/widget-gallery/inline.mjs
```

Výsledek je jeden soubor `tools/widget-gallery/dist/AXO-Widgety-galerie.html` (fonty a ikony vložené, funguje offline). `dist/` se necommituje.

Licence vložených fontů a ikon: `LICENSES.txt` (připojí se do výsledného HTML).
