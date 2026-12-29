# APTLAK.cz

Zdrojová kopie webu APTLAK-FINAL-CZ, včetně správy volných míst, návštěvnosti a realizací. Lokální zdroj ze dne 24. 11. 2026; shoda s posledním živým nasazením nebyla ověřena.

## Sestavení

```sh
npm ci
npm run verify
```

Sestavený statický web je v adresáři `dist/`. Vývojový náhled: `npm run dev`. Serverový lokální náhled po sestavení: `node server/local-server.mjs` (naslouchá na 127.0.0.1:4332).

## Serverové funkce

Adresář `api/` obsahuje Vercel funkce, které používají Vercel Blob. Při nasazení na jiný server je nutné zajistit odpovídající backend a trvalé úložiště. `server/local-server.mjs` je lokální náhled se souborovým úložištěm; není připraven jako veřejný produkční server. Konfigurace přístupu není v repozitáři. Před migrací je nutné bezpečně převést aktuální data volných míst a realizací; výchozí data ve zdrojích nejsou zálohou aktuálního stavu.
