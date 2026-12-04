# AXO Image Workspace

## Výchozí stav

AXO Web je React aplikace na GitHub Pages. Globální výběr URL a jediný požadavek na Data Bridge spravuje `App`. Sekce Obrázky čte seznam z již získaného snímku. Data Bridge 0.4.1 vrací pro každý obrázek adresu a ALT včetně rozdílu mezi chybějícím a prázdným atributem. Adresy ve snímku mají odstraněné query a fragmenty. Rozšíření používá kartu a vkládání skriptu pro čtení DOM. Snímání obrazovky neposkytuje.

## Etapa 1 — Foundation

V sekci Obrázky přidat čtyři taby na jedné obrazovce. Zachovat stávající seznam v tabu Obrázky z webu a přidat základní stavy dalších tří tabů. Normalizovat data ze snímku do sdíleného modelu s ID, zdrojem, odděleným originálem a výstupem, metadaty a stavem zpracování. Každý snímek nahradí aktuální seznam z webu. Taby zůstanou připojené i při přepnutí, aby jejich budoucí lokální stav přežil navigaci. Data Bridge se nemění.

## Etapa 2 — Konvertor

Přidat lokální soubory přes výběr a Drag & Drop. Dekódovat dávku s omezenou souběžností a vykazovat chyby po souborech. Vrátit skutečný WebP z Canvas s kvalitou 1–100 % (výchozí 85 %), volitelnými rozměry a předvolbou 1920 × 1080. Výchozí rozměry zachovají poměr stran a nezvětšují originál. Výsledky uložit odděleně od originálu a doplnit údaje o rozměrech, bajtech, úspoře, porovnání, názvech, individuálním a ZIP exportu. Objektové URL vytvářet jen pro používané náhledy a uvolnit je při nahrazení, odstranění a odpojení. Ověřit MIME výstupu, velké dávky, opakovaný převod a smíšené výsledky. Data Bridge se nemění.

## Etapa 3 — Obrázky z webu

Doplnit náhledy, skutečně dostupná metadata, výběr, dávkové názvy, export, kopírování a předávání pracovních kopií. Data Bridge rozšířit o přirozené a vykreslené rozměry i atributy `loading`, `srcset` a `sizes`. Používat přesnou adresu zdroje, kde ji lze poskytnout bez zveřejnění přístupových údajů. Současná očištěná adresa pro některé CDN nestačí ke stažení. Formát a velikost určit až z dostupné odpovědi nebo bajtů. U zdrojů blokovaných CORS prověřit vyžádaný přenos bajtů přes Data Bridge v rámci jeho HTTP(S) oprávnění a s kontrolou původu i objemu. Nedostupné hodnoty a soubory označit jako neznámé nebo nedostupné.

## Etapa 4 — Screenshot

Data Bridge bude vyžadovat novou verzi a ověření nativních oprávnění v Chromu. Pro Viewport prověřit `chrome.tabs.captureVisibleTab` s dočasným `activeTab` uděleným gestem přes rozšíření. API snímá aktivní kartu okna. Před zachycením ověřit identitu karty a po přepnutí nebo navigaci operaci zrušit. Stávající host permissions samy tuto variantu spolehlivě nenahrazují.

Element lze vybrat CSS selektorem v hlavním rámci nebo vloženým výběrem na stránce a oříznout snímek podle souřadnic v pixelech snímku. Area použije dočasný výběr oblasti a stejný převod souřadnic. Pro prvky mimo viewport a Full Page prověřit skládání několika viewportů se scrollováním a obnovením původní pozice. Otestovat zoom, DPR, sticky prvky, lazy loading, dynamické stránky, iframe a limity velikosti Canvas. Široké oprávnění `debugger` není součástí tohoto návrhu. Nepodporované situace mají skončit s konkrétní chybou. Zachytávat jen po explicitní akci a snímek předat lokálně do společného modelu pro náhled, export, schránku, konverzi a úpravy.

## Etapa 5 — Úpravy

Lokální editor přijme soubor nebo existující pracovní obrázek. Ořez, otočení, převrácení, okraje, rozmazání, zvýraznění, text, šipky a tvary ukládat jako vratné operace nad originálem. Přidat historii, obnovení originálu a export nebo předání do konvertoru. Ověřit souřadnice při změně měřítka, historii a přesuny mezi taby bez ztráty zdrojů. Data Bridge se mění pouze tehdy, pokud se ukáže nový požadavek související se samotným zachycením stránky.
