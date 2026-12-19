// CocoMorghen Studio Suite: generatore del sito statico.
// Legge i contenuti da content/*.json (modificabili dal pannello /admin) e scrive le pagine in dist/.
// Nessuna dipendenza esterna: basta Node 18 o superiore. Uso: node build.mjs
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';

const OUT = 'dist';
const read = (f) => JSON.parse(readFileSync(f, 'utf8'));
const site = read('content/site.json');
const photos = read('content/photos.json');
const LANGS = ['it', 'en', 'es'];
const PATH = { it: '/', en: '/en/', es: '/es/' };
const OG_LOCALE = { it: 'it_IT', en: 'en_GB', es: 'es_ES' };
// pagine legali: testi in content/legal/<pagina>.<lingua>.md, indirizzi per lingua
const LEGAL = {
  privacy: { it: 'privacy', en: 'privacy', es: 'privacidad' },
  cookie: { it: 'cookie-policy', en: 'cookie-policy', es: 'politica-de-cookies' },
  terms: { it: 'termini', en: 'terms', es: 'terminos' },
};
const routePath = (L, key) => key === 'home' ? PATH[L] : `${PATH[L]}${LEGAL[key][L]}/`;
const DATE_LOCALE = { it: 'it-IT', en: 'en-GB', es: 'es-ES' };
const UPDATED = { it: 'Ultimo aggiornamento', en: 'Last updated', es: 'Última actualización' };
const BACK = { it: 'Torna alla home', en: 'Back to the home page', es: 'Volver al inicio' };

// ---------- utilità ----------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// testo breve con **grassetto**, *corsivo* e [link](indirizzo)
const safeHref = (u) => (/^(https?:\/\/|mailto:|tel:|\/)/i.test(u) ? u : '#');
const inline = (s) => esc(s)
  .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, txt, url) => {
    const href = safeHref(url.replace(/&amp;/g, '&'));
    const extl = /^https?:/i.test(href) ? ' target="_blank" rel="noopener"' : '';
    return `<a href="${esc(href)}"${extl}>${txt}</a>`;
  })
  .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*(.+?)\*/g, '<em>$1</em>');
// testo lungo: paragrafi separati da riga vuota; "## titolo"; "- voce | dettaglio" = elenco; "> nota" = nota piccola
function md(s, listClass = 'garages') {
  return String(s ?? '').replace(/\r/g, '').split(/\n{2,}/).map((block) => {
    const lines = block.split('\n').filter((l) => l.trim());
    if (!lines.length) return '';
    const out = [];
    let para = [], list = [];
    const flushP = () => { if (para.length) out.push('<p>' + para.map(inline).join('<br>') + '</p>'); para = []; };
    const flushL = () => {
      if (list.length) out.push(`<ul class="${listClass}">` + list.map((l) => {
        const [main, detail] = l.split(' | ');
        return '<li>' + inline(main) + (detail ? '<span>' + inline(detail) + '</span>' : '') + '</li>';
      }).join('') + '</ul>');
      list = [];
    };
    for (const raw of lines) {
      const l = raw.trim();
      const h = l.match(/^(#{2,3}) (.+)$/);
      if (h) { flushP(); flushL(); out.push(`<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`); }
      else if (l.startsWith('- ')) { flushP(); list.push(l.slice(2)); }
      else if (l.startsWith('> ')) { flushP(); flushL(); out.push('<p class="note-s">' + inline(l.slice(2)) + '</p>'); }
      else { flushL(); para.push(l); }
    }
    flushP(); flushL();
    return out.join('');
  }).join('');
}
// file .md con intestazione (title, description, updated) tra due righe ---
function readMd(file) {
  const raw = readFileSync(file, 'utf8').replace(/\r/g, '');
  const m = raw.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  const data = {};
  // intestazione YAML semplice; accetta anche i testi su più righe (">-", "|") che il pannello può scrivere
  let key = null;
  if (m) m[1].split('\n').forEach((l) => {
    const kv = l.match(/^([A-Za-z_]+):\s*(.*)$/);
    if (kv) { key = kv[1]; data[key] = /^[>|][-+]?$/.test(kv[2]) ? '' : kv[2]; }
    else if (key && /^\s+\S/.test(l)) data[key] = (data[key] ? data[key] + ' ' : '') + l.trim();
  });
  for (const k of Object.keys(data)) data[k] = data[k].trim().replace(/^(["'])([\s\S]*)\1$/, '$2').replace(/''/g, "'");
  if (data.updated) data.updated = data.updated.slice(0, 10);
  data.body = m ? m[2] : raw;
  return data;
}
const icon = (id, extra = '') => `<svg class="i"${extra} aria-hidden="true"><use href="#i-${esc(id)}"/></svg>`;
const ext = 'target="_blank" rel="noopener"';
const alt = (p, L) => p[`alt_${L}`] || p.alt_it || '';
// versione piccola (640 px) in img/s/: il browser la usa dove la foto è mostrata piccola (galleria, striscia, camere)
const small = (src) => { const m = /^\/img\/([^/]+)$/.exec(src || ''); return m && existsSync(`img/s/${m[1]}`) ? `/img/s/${m[1]}` : ''; };
const srcset = (src, sizes) => { const s = small(src); return s ? ` srcset="${esc(s)} 640w, ${esc(src)} 1152w" sizes="${sizes}"` : ''; };
// immagine vuota (1 px, nessun download): le foto dello slideshow su desktop non servono, si vedono solo su mobile
const BLANK = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
const img = (p, L, attrs = '', sizes = '') => `<img src="${esc(p.src)}"${sizes ? srcset(p.src, sizes) : ''} alt="${esc(alt(p, L))}" width="1152" height="768"${attrs}>`;
const hash = (f) => createHash('sha1').update(readFileSync(f)).digest('hex').slice(0, 8);

// ---------- icone (stesso set della bozza approvata) ----------
const ICONS = {
  wifi: '<path d="M3.5 9.5a12 12 0 0 1 17 0M6.5 12.8a7.8 7.8 0 0 1 11 0M9.5 16a3.6 3.6 0 0 1 5 0"/><circle cx="12" cy="19.2" r="1" fill="currentColor" stroke="none"/>',
  'aria-condizionata': '<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M9.5 4.5 12 6.5l2.5-2M9.5 19.5 12 17.5l2.5 2"/>',
  'angolo-cottura': '<rect x="4" y="5" width="16" height="14"/><circle cx="9" cy="10" r="2.5"/><circle cx="15.5" cy="14.5" r="2"/>',
  'macchina-caffe': '<path d="M5 9h11v5a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4ZM16 10.5h1.5a2 2 0 0 1 0 4H16M4 21h13M9 3.5V6M12 3.5V6"/>',
  doccia: '<path d="M6 21V8a5 5 0 0 1 10 0M13 8h6M14 12v1.5M16.5 12v1.5M19 12v1.5M15.2 16v1.5M17.8 16v1.5"/>',
  'smart-tv': '<rect x="3" y="5" width="18" height="12"/><path d="M12 17v3.5M8.5 20.5h7"/>',
  metro: '<circle cx="12" cy="12" r="9"/><path d="M8 16v-5.5a2 2 0 0 1 4 0V16M12 10.5a2 2 0 0 1 4 0V16"/>',
  bus: '<rect x="5" y="4" width="14" height="13"/><path d="M5 11h14M8 21v-4M16 21v-4"/>',
  parcheggio: '<rect x="4" y="4" width="16" height="16"/><path d="M10 17V7h3a2.75 2.75 0 0 1 0 5.5h-3"/>',
  'no-animali': '<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/><circle cx="12.5" cy="14" r="2.2"/><circle cx="8.6" cy="10.6" r="1"/><circle cx="11.2" cy="8.6" r="1"/><circle cx="14.6" cy="9.4" r="1"/>',
  posizione: '<path d="M12 21 6.6 14A6.5 6.5 0 1 1 17.4 14Z"/><circle cx="12" cy="9.8" r="2.2"/>',
  telefono: '<rect x="7" y="3" width="10" height="18"/><path d="M10.5 18h3"/>',
  email: '<rect x="3" y="6" width="18" height="12"/><path d="m3 6 9 7 9-7"/>',
  messaggio: '<path d="M4.5 19.5 5.6 15.6A8 8 0 1 1 8.6 18.6Z"/><path d="M9 11.5h6M9 14h4"/>',
  'piano-terra': '<path d="M6 21V10a6 6 0 0 1 12 0v11M3 21h18"/><circle cx="15" cy="15.5" r=".9" fill="currentColor" stroke="none"/>',
  freccia: '<path d="M4 12h16M14 6l6 6-6 6"/>',
  menu: '<path d="M4 8h16M4 16h16"/>',
  chiudi: '<path d="M6 6l12 12M18 6 6 18"/>',
  steamer: '<path d="M5 20h9l3-6H8Z"/><path d="M8 14V9h5v5M10.5 9V6.5"/><path d="M16 7.5c0-1 1-1.5 1-2.5M19 7.5c0-1 1-1.5 1-2.5"/>',
  te: '<path d="M5 10h11v4a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5Z"/><path d="M16 11.5h1.5a2 2 0 0 1 0 4H16M10.5 10V5M9 5h3M3.5 21h14"/>',
  snack: '<path d="M6 4h12l-1.5 3 1.5 3-1.5 3 1.5 3-1.5 3 1.5 3H6l1.5-3L6 16l1.5-3L6 10l1.5-3Z"/>',
  microonde: '<rect x="3" y="5" width="18" height="13"/><rect x="5.5" y="7.5" width="9.5" height="8"/><path d="M18 8v1.5M18 12v1.5M6 21h12"/>',
  lavastoviglie: '<rect x="5" y="3" width="14" height="18"/><path d="M5 7h14M8 5h1.5M12 5h4"/><circle cx="12" cy="14" r="4"/>',
  frigorifero: '<rect x="6" y="3" width="12" height="18"/><path d="M6 10h12M9 6v2M9 13v3"/>',
};
const sprite = '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>' +
  Object.entries(ICONS).map(([id, p]) => `<symbol id="i-${id}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round">${p}</symbol>`).join('') +
  '</defs></svg>';

// ---------- dati strutturati per Google (solo fatti presenti nei contenuti) ----------
function jsonLd(t, L) {
  const data = {
    '@context': 'https://schema.org',
    '@type': 'LodgingBusiness',
    name: site.name,
    url: site.base_url + PATH[L],
    image: site.base_url + photos.hero.src,
    description: t.meta.description,
    email: site.email,
    telephone: site.phone,
    address: { '@type': 'PostalAddress', streetAddress: site.street, postalCode: site.postcode, addressLocality: site.city, addressCountry: site.country },
    checkinTime: site.checkin,
    checkoutTime: site.checkout,
    petsAllowed: false,
    smokingAllowed: false,
    numberOfRooms: 1,
    amenityFeature: ((t.suite && t.suite.amenities) || []).filter((x) => !x.no).map((x) => ({ '@type': 'LocationFeatureSpecification', name: x.text, value: true })),
    sameAs: [site.instagram].filter(Boolean),
  };
  return `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;
}

// ---------- consenso cookie (Google Consent Mode v2) ----------
// Prima di tutto: ogni consenso è NEGATO. Se il visitatore ha già scelto (negli ultimi 6 mesi), la scelta viene ripristinata.
// Google Tag Manager NON viene caricato finché il visitatore non accetta almeno una categoria (lo fa site.js).
const CONSENT_DAYS = 182;
function consentHead() {
  return `<script>
window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}
gtag('consent','default',{ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',analytics_storage:'denied',functionality_storage:'granted',security_storage:'granted',wait_for_update:500});
gtag('set','ads_data_redaction',true);
(function(){try{var c=JSON.parse(localStorage.getItem('cm_consent')||'null');
if(c&&c.v===1&&Date.now()-c.t<${CONSENT_DAYS}*864e5){window.cmConsent=c;
gtag('consent','update',{analytics_storage:c.a?'granted':'denied',ad_storage:c.m?'granted':'denied',ad_user_data:c.m?'granted':'denied',ad_personalization:c.m?'granted':'denied'});}}catch(e){}})();
</script>`;
}

function consentBanner(t, L) {
  const c = t.consent;
  const policy = ` <a href="${routePath(L, 'cookie')}">${esc(c.policy)}</a>`;
  const row = (id, title, text, fixed) => `<div class="cc-row"><div><b>${esc(title)}</b><p>${esc(text)}</p></div>${fixed
    ? `<span class="cc-always">${esc(c.always)}</span>`
    : `<label class="cc-switch"><input type="checkbox" data-cc="${id}"><span aria-hidden="true"></span><span class="cc-sr">${esc(title)}</span></label>`}</div>`;
  return `<div class="cc" id="cc" role="dialog" aria-modal="false" aria-labelledby="cc-title" hidden>
  <button class="cc-x" type="button" data-cc-act="reject" aria-label="${esc(c.close)}">${icon('chiudi')}</button>
  <h2 id="cc-title">${esc(c.title)}</h2>
  <p>${esc(c.text)}${policy}</p>
  <p class="cc-note">${esc(c.beddy)}</p>
  <div class="cc-prefs" hidden>
    ${row('n', c.necessary, c.necessary_text, true)}
    ${row('a', c.analytics, c.analytics_text)}
    ${row('m', c.marketing, c.marketing_text)}
  </div>
  <div class="cc-btns">
    <button class="btn" type="button" data-cc-act="accept">${esc(c.accept)}</button>
    <button class="btn" type="button" data-cc-act="reject">${esc(c.reject)}</button>
    <button class="btn ghost" type="button" data-cc-act="customize">${esc(c.customize)}</button>
    <button class="btn ghost" type="button" data-cc-act="save" hidden>${esc(c.save)}</button>
  </div>
</div>`;
}


function homeMain(t, L, u) {
  const slider = photos.slider || [];
  const half = Math.ceil(slider.length / 2);
  // su mobile la foto principale diventa uno slideshow da scorrere col dito: foto principale + foto della striscia
  const slides = slider.filter((ph) => ph.src !== photos.hero.src);
  const row = (items) => {
    const figs = (hidden) => items.map((ph) => `<figure${hidden ? ' aria-hidden="true"' : ''}><img src="${esc(small(ph.src) || ph.src)}" alt="${hidden ? '' : esc(alt(ph, L))}" width="300" height="200" loading="lazy"></figure>`).join('');
    return figs(false) + figs(true);
  };
  return `<main id="top">
<section class="hero" style="padding-block:0">
  <div class="wrap">
    <div class="hero-visual">
      <div class="coco"><img src="/logo/hero-coco-lavagna.svg" alt="" width="417" height="112"></div>
      <div class="photo hero-photo"><div class="hero-slides" role="region" aria-roledescription="carousel" aria-label="${esc(u.slider_label)}" tabindex="0">${img(photos.hero, L, ' fetchpriority="high"')}${slides.map((ph) => `<picture><source media="(min-width:721px)" srcset="${BLANK}">${img(ph, L, ' loading="lazy"', '100vw')}</picture>`).join('')}</div><span class="hs-count" aria-hidden="true">1 / ${slides.length + 1}</span></div>
      <div class="morghen"><img src="/logo/hero-morghen-lavagna.svg" alt="" width="706" height="112"></div>
    </div>
    <div class="hero-copy">
      <div class="eyebrow">${esc(t.hero.eyebrow)}</div>
      <h1>${esc(t.hero.title)}</h1>
      <div class="hero-slider" aria-label="${esc(u.slider_label)}">
        <div class="hs-row">${row(slider.slice(0, half))}</div>
        <div class="hs-row rev">${row(slider.slice(half))}</div>
      </div>
    </div>
  </div>
</section>

<section id="suite">
  <div class="wrap">
    <div class="sec-head"><div><div class="eyebrow">${esc(t.suite.eyebrow)}</div><h2>${esc(t.suite.title)}</h2></div><p class="answer">${inline(t.suite.answer)}</p></div>
    <div class="specs">${t.suite.specs.map((s) => `<div><b>${esc(s.value)}</b><span>${esc(s.label)}</span></div>`).join('')}</div>
    <div class="rooms">${(photos.rooms || []).map((r) => `<figure><div class="photo">${img(r, L, ' loading="lazy"', '(max-width:720px) 100vw, 50vw')}</div><figcaption>${esc(r[`title_${L}`])}<span>${esc(r[`text_${L}`])}</span></figcaption></figure>`).join('')}</div>
    <div class="amen">
      <div><h3>${esc(t.suite.amen_title)}</h3><p class="muted">${inline(t.suite.amen_text)}</p></div>
      <ul>${t.suite.amenities.map((a) => `<li${a.no ? ' class="no"' : ''}>${icon(a.icon)}${esc(a.text)}</li>`).join('')}</ul>
    </div>
  </div>
</section>

<section id="arrivare" class="dark">
  <div class="wrap">
    <div class="sec-head"><div><div class="eyebrow">${esc(t.location.eyebrow)}</div><h2>${esc(t.location.title)}</h2></div><p class="answer">${inline(t.location.answer)}</p></div>
    <div class="addr"><a class="btn ghost" href="${esc(site.maps)}" ${ext}>${icon('posizione')}${esc(t.location.maps_button)}</a><span class="muted">${esc(t.location.maps_note)}</span></div>
    <div class="cards">${t.location.cards.map((c) => `<div class="card">${icon(c.icon)}<div class="min">${esc(c.minutes)}<small>min</small></div><p>${esc(c.text)}</p></div>`).join('')}</div>
    <div class="howto">
      <div>
        <h3 class="howto-title">${esc(t.location.howto_title)}</h3>
        ${t.location.howto.map((h) => `<details><summary>${esc(h.title)}</summary><div class="body">${md(h.body)}</div></details>`).join('\n        ')}
        <div class="quartiere-inline" id="quartiere">
          <div class="eyebrow">${esc(t.location.area_eyebrow)}</div>
          <h3 class="howto-title" style="margin-top:8px">${esc(t.location.area_title)}</h3>
          <p class="muted">${inline(t.location.area_text)}</p>
          <ul class="list">${t.location.places.map((pl) => `<li><span>${esc(pl.name)} <em class="dist">${esc(pl.distance)}</em></span></li>`).join('')}</ul>
        </div>
      </div>
      <div class="photo">${img(photos.location, L, ' loading="lazy"')}</div>
    </div>
  </div>
</section>

<section id="recensioni">
  <div class="wrap">
    <div class="sec-head"><div><div class="eyebrow">${esc(t.reviews.eyebrow)}</div><h2>${esc(t.reviews.title)}</h2></div><p class="answer">${inline(t.reviews.answer)}</p></div>
    <div class="scores">${t.reviews.scores.map((s) => `<div><b>${esc(s.value)}${s.scale ? `<small> ${esc(s.scale)}</small>` : ''}</b><span class="muted">${esc(s.label)}</span><span class="note">${esc(s.note)}</span></div>`).join('')}</div>
    <div class="reviews-row">${t.reviews.items.map((r) => `<div class="review"><p>“${esc(r.text)}”</p><span class="muted">${esc(r.meta)}</span></div>`).join('')}</div>
    <p class="review-links">${t.reviews.links.map((l) => `<a class="link" href="${esc(l.url)}" ${ext}>${esc(l.text)}</a>`).join(' &nbsp; ')}</p>
  </div>
</section>

<section id="galleria" style="padding-top:0">
  <div class="wrap">
    <div class="sec-head"><div><div class="eyebrow">${esc(t.gallery.eyebrow)}</div><h2>${esc(t.gallery.title)}</h2></div></div>
    <div class="gallery">${(photos.gallery || []).map((g, i) => `<figure${i === 0 ? ' class="g1"' : ''}><button type="button" data-i="${i}">${img(g, L, ' loading="lazy"', i === 0 ? '(max-width:720px) 100vw, 66vw' : '(max-width:720px) 50vw, 33vw')}</button></figure>`).join('')}</div>
  </div>
  <dialog class="lightbox" id="lightbox" aria-label="${esc(u.lightbox_label)}">
    <img alt="">
    <p class="lb-cap"></p>
    <button class="lb-x" type="button" aria-label="${esc(u.close)}">${icon('chiudi')}</button>
    <button class="lb-prev" type="button" aria-label="${esc(u.prev)}">${icon('freccia', ' style="transform:scaleX(-1)"')}</button>
    <button class="lb-next" type="button" aria-label="${esc(u.next)}">${icon('freccia')}</button>
  </dialog>
</section>

<section id="eventi">
  <div class="wrap">
    <div class="sec-head"><div><div class="eyebrow">${esc(t.events.eyebrow)}</div><h2>${esc(t.events.title)}</h2></div><div class="more"><a class="link" href="${esc(t.events.guide_url)}" ${ext}>${esc(t.events.guide_text)} ${icon('freccia', ' style="width:16px;height:16px"')}</a></div></div>
    <div class="events" id="events-list" data-more="${esc(t.events.more)}"></div>
  </div>
</section>

<section id="prenota" class="blue final">
  <div class="wrap">
    <div><div class="eyebrow" style="color:var(--lavagna)">${esc(t.book.eyebrow)}</div><h2>${esc(t.book.title)}</h2></div>
    <div class="cta"><p>${inline(t.book.text)}</p><a class="btn" href="${esc(site.beddy_page)}" data-book="final">${esc(t.book.button)}</a></div>
  </div>
</section>
</main>`;
}

function legalMain(doc, L, p) {
  const d = doc.updated ? new Date(doc.updated + 'T12:00:00').toLocaleDateString(DATE_LOCALE[L], { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  return `<main id="top" class="legal-page">
<section>
  <div class="wrap">
    <p class="eyebrow"><a href="${p}">${esc(BACK[L])}</a></p>
    <h1>${esc(doc.title)}</h1>
    ${d ? `<p class="updated">${esc(UPDATED[L])}: ${esc(d)}</p>` : ''}
    <div class="prose">${md(doc.body, 'legal-list')}</div>
  </div>
</section>
</main>`;
}

// ---------- pagina ----------
function page(L, assets, key = 'home') {
  const t = read(`content/${L}.json`);
  const u = t.ui;
  const p = PATH[L];
  const home = key === 'home';
  const doc = home ? null : readMd(`content/legal/${key}.${L}.md`);
  const here = routePath(L, key);
  const metaTitle = home ? t.meta.title : `${doc.title} · ${site.name}`;
  const metaDesc = home ? t.meta.description : (doc.description || t.meta.description);
  const hreflang = LANGS.map((x) => `<link rel="alternate" hreflang="${x}" href="${site.base_url}${routePath(x, key)}">`).join('') +
    `<link rel="alternate" hreflang="x-default" href="${site.base_url}${routePath('it', key)}">`;
  const langNav = LANGS.map((x) => `<a href="${routePath(x, key)}" hreflang="${x}" lang="${x}"${x === L ? ' aria-current="page"' : ''}>${x.toUpperCase()}</a>`).join('');

  const guests = t.footer.guests;
  const q = t.footer.quick;
  const legal = t.footer.legal;
  const legalLinks = ['privacy', 'cookie', 'terms']
    .map((k) => `<a href="${routePath(L, k)}"${k === key ? ' aria-current="page"' : ''}>${esc(legal[k])}</a>`).join('');

  return `<!doctype html>
<html lang="${L}"${site.gtm_id ? ` data-gtm="${esc(site.gtm_id)}"` : ""}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(metaTitle)}</title>
<meta name="description" content="${esc(metaDesc)}">
<link rel="canonical" href="${site.base_url}${here}">
${site.facebook_domain_verification ? `<meta name="facebook-domain-verification" content="${esc(site.facebook_domain_verification)}">` : ''}
${hreflang}
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(site.name)}">
<meta property="og:title" content="${esc(metaTitle)}">
<meta property="og:description" content="${esc(metaDesc)}">
<meta property="og:url" content="${site.base_url}${here}">
<meta property="og:image" content="${site.base_url}${esc(photos.hero.src)}">
<meta property="og:locale" content="${OG_LOCALE[L]}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#F5F4F0">
<link rel="icon" href="/logo/favicon.svg" type="image/svg+xml">
${consentHead()}
<link rel="preload" as="font" type="font/woff2" href="/fonts/josefin-sans-latin.woff2" crossorigin>
<link rel="preload" as="font" type="font/woff2" href="/fonts/dm-sans-latin.woff2" crossorigin>
<link rel="stylesheet" href="/styles.css?v=${assets.css}">
${home ? `<link rel="preload" as="image" href="${esc(photos.hero.src)}" fetchpriority="high">\n${jsonLd(t, L)}` : ''}
</head>
<body>
${sprite}
<header class="nav">
  <div class="wrap">
    <a class="brand" href="${p}#top" aria-label="${esc(u.brand_label)}">
      <picture><source media="(max-width:720px)" srcset="/logo/cocomorghen-header-mobile.svg"><img src="/logo/cocomorghen-header.svg" alt="${esc(site.name)}" width="410" height="85"></picture>
    </a>
    <ul id="navlinks" aria-label="${esc(u.nav_label)}">
      <li><a href="${p}#suite">${esc(t.nav.suite)}</a></li>
      <li><a href="${p}#arrivare">${esc(t.nav.location)}</a></li>
      <li><a href="${p}#galleria">${esc(t.nav.gallery)}</a></li>
      <li><a href="${p}#eventi">${esc(t.nav.events)}</a></li>
    </ul>
    <nav class="lang" aria-label="${esc(u.lang_label)}">${langNav}</nav>
    <a class="btn" href="${esc(site.beddy_page)}" data-book="header">${esc(u.book)}</a>
    <button class="menu" type="button" aria-label="${esc(u.menu_open)}" aria-controls="navlinks" aria-expanded="false">${icon('menu')}</button>
  </div>
</header>

${home ? homeMain(t, L, u) : legalMain(doc, L, p)}

<footer>
  <div class="wrap">
    <div>
      <img src="/logo/cocomorghen-orizzontale-negativo.svg" alt="${esc(site.name)}" width="213" height="56" loading="lazy">
      <p style="margin-top:18px">${esc(site.street)}<br>${esc(t.footer.city_line)}</p>
      <p id="contatti" class="contacts">
        <a href="mailto:${esc(site.email)}" data-contact="email" data-loc="footer">${icon('email')}${esc(site.email)}</a>
        <a href="tel:${esc(site.phone_link)}" data-contact="phone" data-loc="footer">${icon('telefono')}${esc(site.phone)}</a>
        <a href="${esc(site.whatsapp_link)}" ${ext} data-contact="whatsapp" data-loc="footer">${icon('messaggio')}WhatsApp ${esc(site.phone)}</a>
      </p>
    </div>
    <div><h3>${esc(t.footer.quick_title)}</h3><ul><li><a href="${p}#suite">${esc(q.suite)}</a></li><li><a href="${p}#galleria">${esc(q.gallery)}</a></li><li><a href="${p}#arrivare">${esc(q.location)}</a></li><li><a href="${p}#quartiere">${esc(q.area)}</a></li><li><a href="${p}#eventi">${esc(q.events)}</a></li></ul></div>
    <div><h3>${esc(t.footer.guests_title)}</h3><ul><li><a href="${esc(site.beddy_page)}" data-book="footer">${esc(guests.book)}</a></li><li><a href="${esc(t.events.guide_url)}" ${ext}>${esc(guests.assistant)}</a></li><li><a href="${esc(t.events.guide_url)}" ${ext}>${esc(guests.guide)}</a></li><li><a href="#contatti">${esc(guests.contacts)}</a></li></ul></div>
    <div><h3>${esc(t.footer.follow_title)}</h3><ul><li><a href="${esc(site.instagram)}" ${ext}>Instagram</a></li></ul>
      <h3 style="margin-top:28px">${esc(t.footer.group_title)}</h3><ul><li>CocoSea <span class="soon">· ${esc(t.footer.soon)}</span></li><li><a href="${esc(site.cocotrullo)}" ${ext}>Cocotrullo</a></li></ul></div>
    <div class="legal"><span>© ${new Date().getFullYear()} ${esc(site.name)} · By ${esc(site.company)}</span>${legalLinks}<button class="cc-open" type="button">${esc(legal.prefs)}</button><span>CIN ${esc(site.cin)}</span><span>${esc(site.credits)}</span></div>
  </div>
</footer>

<nav class="mbar" aria-label="${esc(u.mbar_label)}">
  <div class="p">${esc(u.mbar_line1)}<b>${esc(u.mbar_line2)}</b></div>
  <a class="wa" href="${esc(site.whatsapp_link)}" ${ext} data-contact="whatsapp" data-loc="mobile_bar" aria-label="${esc(u.wa_label)}">${icon('messaggio')}</a>
  <a class="btn" href="${esc(site.beddy_page)}" data-book="mobile_bar" aria-controls="bbar" aria-expanded="false">${esc(u.book)}</a>
</nav>

<div class="bbar init" id="bbar" role="region" aria-label="${esc(u.bbar_label)}">
  <div class="bbar-in">
    <beddy-bar lang="${L}" widgetcode="${esc(site.beddy_widget)}"></beddy-bar>
    <div class="bbar-fallback"><a class="btn" href="${esc(site.beddy_page)}" ${ext}>${esc(t.book.button)}</a></div>
  </div>
</div>
${consentBanner(t, L)}
<script charset="UTF-8" defer src="https://cdn.beddy.io/bol-v2/prod/beddy-bar-web-component.js"></script>
<script defer src="/site.js?v=${assets.js}"></script>
</body>
</html>
`;
}

// ---------- build ----------
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
for (const dir of ['img', 'logo', 'admin', 'fonts']) if (existsSync(dir)) cpSync(dir, `${OUT}/${dir}`, { recursive: true });
const css = readFileSync('src/fonts.css', 'utf8') + readFileSync('src/styles.css', 'utf8');
writeFileSync(`${OUT}/styles.css`, css);
cpSync('src/site.js', `${OUT}/site.js`);
cpSync('content/events.json', `${OUT}/events.json`);
cpSync('robots.txt', `${OUT}/robots.txt`);
const assets = { css: createHash('sha1').update(css).digest('hex').slice(0, 8), js: hash('src/site.js') };

const ROUTES = ['home', ...Object.keys(LEGAL)];
for (const L of LANGS) for (const key of ROUTES) {
  const dir = OUT + routePath(L, key);
  mkdirSync(dir, { recursive: true });
  writeFileSync(`${dir}index.html`, page(L, assets, key));
}

// sitemap (verrà usata al lancio, quando robots.txt sarà aperto)
const today = new Date().toISOString().slice(0, 10);
writeFileSync(`${OUT}/sitemap.xml`, `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${ROUTES.flatMap((key) => LANGS.map((L) => `  <url><loc>${site.base_url}${routePath(L, key)}</loc><lastmod>${today}</lastmod>${LANGS.map((x) => `<xhtml:link rel="alternate" hreflang="${x}" href="${site.base_url}${routePath(x, key)}"/>`).join('')}</url>`)).join('\n')}
</urlset>
`);
console.log('Sito generato in', OUT, '→', LANGS.flatMap((L) => ROUTES.map((k) => routePath(L, k))).join(' '));
