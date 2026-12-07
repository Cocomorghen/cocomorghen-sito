# CocoMorghen Studio Suite · sito web

Sito statico di **cocomorghen.it** (Via Raffaele Morghen 67/A, 80129 Napoli · CIN IT063049C27XXZID9W).
Pubblicato su Netlify a ogni salvataggio (push) su questo repository.

- Prenotazioni: motore ufficiale Beddy (widget `d61d85b06ed5b`).
- Finché non è lanciato, il sito non è indicizzato (`netlify.toml`, `robots.txt`).
- In questo repository non vanno password, token o chiavi private.

## Come è fatto
- `content/`: tutti i testi (it/en/es), le foto (`photos.json`), gli eventi e i dati della struttura. Si modificano dal pannello **/admin**.
- `img/`, `logo/`, `fonts/`: foto, loghi e font (serviti dal sito, nessuna richiesta a Google Fonts).
- `src/`: stile (`fonts.css`, `styles.css`) e interazioni (`site.js`: menu, galleria, eventi, banner cookie, Google Tag Manager solo dopo il consenso).
- `build.mjs`: genera le pagine in `dist/` (Netlify lo esegue da solo a ogni salvataggio).
- `admin/`: pannello Decap CMS; il login passa da GitHub tramite il provider OAuth di Netlify.

Prova in locale: `node build.mjs`, poi aprire la cartella `dist/` con un server locale.
