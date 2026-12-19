/* CocoMorghen Studio Suite: interazioni del sito */
(function () {
  'use strict';
  var mobile = window.matchMedia('(max-width:720px)');
  var track = function (o) { (window.dataLayer = window.dataLayer || []).push(o); };

  /* consenso cookie + Google Tag Manager.
     - di default tutto è negato (vedi lo script nell'<head>);
     - GTM si carica SOLO dopo che il visitatore accetta almeno Statistiche o Marketing;
     - la scelta vale 6 mesi, poi il banner ricompare; si cambia da "Preferenze cookie" nel piè di pagina. */
  var cc = document.getElementById('cc');
  var gtmLoaded = false;
  var loadGTM = function () {
    var id = document.documentElement.getAttribute('data-gtm');
    if (gtmLoaded || !id) return;
    gtmLoaded = true;
    track({ 'gtm.start': Date.now(), event: 'gtm.js' });
    var s = document.createElement('script'); s.async = true;
    s.src = 'https://www.googletagmanager.com/gtm.js?id=' + encodeURIComponent(id);
    document.head.appendChild(s);
  };
  var applyConsent = function (c) {
    if (typeof window.gtag === 'function') {
      window.gtag('consent', 'update', {
        analytics_storage: c.a ? 'granted' : 'denied',
        ad_storage: c.m ? 'granted' : 'denied', ad_user_data: c.m ? 'granted' : 'denied', ad_personalization: c.m ? 'granted' : 'denied'
      });
    }
    if (c.a || c.m) loadGTM();
  };
  if (cc) {
    var boxes = { a: cc.querySelector('[data-cc="a"]'), m: cc.querySelector('[data-cc="m"]') };
    var prefs = cc.querySelector('.cc-prefs'), saveBtn = cc.querySelector('[data-cc-act="save"]'), custBtn = cc.querySelector('[data-cc-act="customize"]');
    var lastFocus = null;
    var openCC = function (detailed) {
      var c = window.cmConsent || { a: false, m: false };
      boxes.a.checked = !!c.a; boxes.m.checked = !!c.m;
      prefs.hidden = !detailed; saveBtn.hidden = !detailed; custBtn.hidden = !!detailed;
      cc.hidden = false;
    };
    var closeCC = function () { cc.hidden = true; if (lastFocus && lastFocus.focus) lastFocus.focus(); };
    var store = function (a, m) {
      var c = { v: 1, t: Date.now(), a: !!a, m: !!m };
      window.cmConsent = c;
      try { localStorage.setItem('cm_consent', JSON.stringify(c)); } catch (e) {}
      applyConsent(c);
      track({ event: 'consent_choice', consent_analytics: c.a, consent_marketing: c.m });
      closeCC();
    };
    cc.addEventListener('click', function (e) {
      var b = e.target.closest('[data-cc-act]'); if (!b) return;
      var act = b.getAttribute('data-cc-act');
      if (act === 'accept') store(true, true);
      else if (act === 'reject') store(false, false);
      else if (act === 'save') store(boxes.a.checked, boxes.m.checked);
      else if (act === 'customize') { openCC(true); boxes.a.focus(); }
    });
    cc.addEventListener('keydown', function (e) { if (e.key === 'Escape') store(false, false); });
    document.querySelectorAll('.cc-open').forEach(function (b) {
      b.addEventListener('click', function () { lastFocus = b; openCC(true); cc.querySelector('h2').setAttribute('tabindex', '-1'); cc.querySelector('h2').focus(); });
    });
    if (window.cmConsent) applyConsent(window.cmConsent); else openCC(false);
  }

  /* statistiche: clic sui contatti e prima visione della suite (inviati a Google solo se c'è il consenso) */
  document.querySelectorAll('[data-contact]').forEach(function (a) {
    a.addEventListener('click', function () { track({ event: 'click_' + a.getAttribute('data-contact'), contact_location: a.getAttribute('data-loc') || '' }); });
  });
  var suite = document.getElementById('suite');
  if (suite && window.IntersectionObserver) {
    var seen = new IntersectionObserver(function (en) {
      if (en.some(function (x) { return x.isIntersecting; })) { track({ event: 'view_accommodation' }); seen.disconnect(); }
    }, { rootMargin: '0px 0px -40% 0px' }); // la sezione è più alta dello schermo: scatta quando il suo inizio supera il 60% dell'altezza
    seen.observe(suite);
  }

  /* menu mobile */
  var nav = document.querySelector('.nav'), menu = document.querySelector('.menu');
  if (nav && menu) {
    menu.addEventListener('click', function () {
      var o = nav.classList.toggle('open'); menu.setAttribute('aria-expanded', String(o));
    });
    nav.querySelectorAll('ul a').forEach(function (a) {
      a.addEventListener('click', function () { nav.classList.remove('open'); menu.setAttribute('aria-expanded', 'false'); });
    });
  }

  /* barra di prenotazione Beddy.
     - se la mascherina non si carica (rete lenta, blocco script) compare un pulsante verso la pagina Beddy;
     - i pulsanti "Prenota": su mobile aprono la barra, su desktop la evidenziano (è sempre visibile in basso);
     - senza JavaScript i pulsanti portano direttamente alla pagina di prenotazione Beddy. */
  var bar = document.getElementById('bbar'), mbBtn = document.querySelector('.mbar .btn');
  if (bar) {
    // ritocchi di accessibilità alla barra Beddy (vive in uno shadow DOM, il nostro CSS non ci arriva):
    // etichette grigie più scure (contrasto AA) e un nome per il pulsante "cerca", che è solo un'icona
    var fixBeddy = function (tries) {
      var root = bar.querySelector('beddy-bar'); root = root && root.shadowRoot;
      var b = root && root.querySelector('.by-beddy-bar-ui__search-button');
      if (!b) { if ((tries || 0) < 20) setTimeout(function () { fixBeddy((tries || 0) + 1); }, 300); return; }
      if (!root.querySelector('style[data-coco]')) {
        var st = document.createElement('style'); st.setAttribute('data-coco', '');
        st.textContent = '.by-beddy-bar-date-pickers__label,.by-nights-counter__text-label,.by-guests-input__label,.by-coupon__text-label{color:#5c5c5c!important}';
        root.appendChild(st);
      }
      if (!b.getAttribute('aria-label') && !b.textContent.trim()) {
        var l = (document.documentElement.lang || 'it').slice(0, 2);
        b.setAttribute('aria-label', { en: 'Check availability', es: 'Ver disponibilidad' }[l] || 'Verifica disponibilità');
      }
    };
    var failTimer = setTimeout(function () { bar.classList.remove('init'); bar.classList.add('failed'); track({ event: 'booking_engine_error', reason: 'beddy_bar_not_loaded' }); }, 8000);
    if (window.customElements) {
      customElements.whenDefined('beddy-bar').then(function () { clearTimeout(failTimer); bar.classList.remove('failed'); setTimeout(function () { bar.classList.remove('init'); }, 1500); fixBeddy(); });
    }
    // su desktop la barra è sempre visibile: lo spazio in fondo alla pagina segue la sua altezza reale
    if (window.ResizeObserver) {
      new ResizeObserver(function () {
        document.body.style.paddingBottom = mobile.matches ? '' : (bar.offsetHeight + 8) + 'px';
      }).observe(bar);
      mobile.addEventListener && mobile.addEventListener('change', function () { if (mobile.matches) document.body.style.paddingBottom = ''; });
    }
    // altezza delle barre fisse in basso: serve a tenere sopra di esse il bollino che Netlify aggiunge da solo
    var mbar = document.querySelector('.mbar');
    var bottomUi = function () {
      var h = 0;
      [bar, mbar].forEach(function (el) {
        if (!el || getComputedStyle(el).display === 'none') return;
        var r = el.getBoundingClientRect();
        if (r.height && r.top < window.innerHeight) h = Math.max(h, window.innerHeight - r.top);
      });
      document.documentElement.style.setProperty('--bottom-ui', Math.round(h) + 'px');
    };
    bottomUi();
    window.addEventListener('resize', bottomUi);
    if (window.ResizeObserver) { var ro = new ResizeObserver(bottomUi); ro.observe(bar); if (mbar) ro.observe(mbar); }
    var setOpen = function (o) { bar.classList.toggle('open', o); if (mbBtn) mbBtn.setAttribute('aria-expanded', String(o)); setTimeout(bottomUi, 350); };
    document.querySelectorAll('[data-book]').forEach(function (b) {
      b.addEventListener('click', function (e) {
        var failed = bar.classList.contains('failed');
        track({ event: 'click_booking', booking_location: b.getAttribute('data-book') || '', booking_method: failed ? 'beddy_page' : 'beddy_bar' });
        if (failed) return; // segue il link alla pagina Beddy
        e.preventDefault();
        if (mobile.matches) { setOpen(b === mbBtn ? !bar.classList.contains('open') : true); return; }
        bar.classList.remove('flash'); void bar.offsetWidth; bar.classList.add('flash');
        setTimeout(function () { bar.classList.remove('flash'); }, 1400);
        var first = bar.querySelector('beddy-bar'); if (first && first.focus) first.focus({ preventScroll: true });
      });
    });
  }

  /* slideshow della foto principale (solo mobile): contatore "1 / 13" e avanzamento automatico lento,
     che si ferma per sempre appena il visitatore tocca le foto; niente movimento se il telefono chiede "riduci movimento" */
  var hs = document.querySelector('.hero-slides'), hsCount = document.querySelector('.hs-count');
  if (hs && hsCount) {
    var hsN = hs.querySelectorAll('img').length, hsCur = 0, hsStop = false, hsVisible = true;
    var hsIdx = function () { return Math.round(hs.scrollLeft / (hs.clientWidth || 1)); };
    hs.addEventListener('scroll', function () {
      var i = hsIdx(); if (i !== hsCur) { hsCur = i; hsCount.textContent = (i + 1) + ' / ' + hsN; }
    }, { passive: true });
    ['pointerdown', 'touchstart', 'keydown', 'wheel'].forEach(function (ev) { hs.addEventListener(ev, function () { hsStop = true; }, { passive: true }); });
    if (window.IntersectionObserver) new IntersectionObserver(function (en) { hsVisible = en[0].isIntersecting; }).observe(hs);
    var calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    setInterval(function () {
      if (hsStop || !hsVisible || document.hidden || calm.matches || !mobile.matches) return;
      var next = (hsIdx() + 1) % hsN;
      hs.scrollTo({ left: next * hs.clientWidth, behavior: next === 0 ? 'auto' : 'smooth' });
    }, 5000);
  }

  /* galleria: lightbox */
  var dlg = document.getElementById('lightbox');
  if (dlg && dlg.showModal) {
    var btns = [].slice.call(document.querySelectorAll('.gallery button')), big = dlg.querySelector('img'), cap = dlg.querySelector('.lb-cap'), cur = 0;
    var show = function (i) {
      cur = (i + btns.length) % btns.length;
      var s = btns[cur].querySelector('img');
      big.src = s.getAttribute('src'); big.alt = s.alt; // sempre la foto grande, non la miniatura
      cap.textContent = s.alt + ' · ' + (cur + 1) + '/' + btns.length;
    };
    btns.forEach(function (b, i) { b.addEventListener('click', function () { show(i); dlg.showModal(); }); });
    dlg.querySelector('.lb-x').onclick = function () { dlg.close(); };
    dlg.querySelector('.lb-prev').onclick = function () { show(cur - 1); };
    dlg.querySelector('.lb-next').onclick = function () { show(cur + 1); };
    dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
    dlg.addEventListener('keydown', function (e) { if (e.key === 'ArrowLeft') show(cur - 1); if (e.key === 'ArrowRight') show(cur + 1); });
  }

  /* eventi: letti da /events.json (modificabile da /admin), solo approvati e non ancora passati.
     Se non ce ne sono, la sezione e i link "Eventi" si nascondono. */
  var box = document.getElementById('events-list');
  if (box) {
    var hide = function () {
      var s = document.getElementById('eventi'); if (s) s.hidden = true;
      document.querySelectorAll('a[href$="#eventi"]').forEach(function (a) { (a.closest('li') || a).hidden = true; });
    };
    var L = (document.documentElement.lang || 'it').slice(0, 2);
    var loc = { it: 'it-IT', en: 'en-GB', es: 'es-ES' }[L] || 'it-IT';
    var esc = function (t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
    var pick = function (o) { return o && typeof o === 'object' ? (o[L] || o.it || '') : (o || ''); };
    var day = function (d) { return new Date(d + 'T12:00:00').toLocaleDateString(loc, { day: 'numeric', month: 'long' }); };
    var when = function (e) { return day(e.start) + (e.end && e.end !== e.start ? ' – ' + day(e.end) : '') + (e.time ? ' · ' + e.time : ''); };
    var safeUrl = function (u) { return /^https?:\/\//i.test(u || '') ? u : ''; };
    var n = new Date(), today = n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0') + '-' + String(n.getDate()).padStart(2, '0');
    fetch('/events.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (d) {
      var ev = (d.events || []).filter(function (e) { return e.approved && e.start && (e.end || e.start) >= today; })
        .sort(function (a, b) { return a.start < b.start ? -1 : a.start > b.start ? 1 : 0; }).slice(0, 9);
      if (!ev.length) { hide(); return; }
      box.innerHTML = ev.map(function (e) {
        var url = safeUrl(e.url);
        return '<article class="event"><div class="when">' + esc(when(e)) + '</div><h3>' + esc(pick(e.title)) + '</h3>' +
          '<p class="where">' + esc(e.place) + (pick(e.walk) ? ' · ' + esc(pick(e.walk)) : '') + '</p>' +
          (pick(e.text) ? '<p>' + esc(pick(e.text)) + '</p>' : '') +
          (pick(e.tag) ? '<span class="tag">' + esc(pick(e.tag)) + '</span>' : '') +
          (url ? '<a href="' + esc(url) + '" target="_blank" rel="noopener">' + esc(box.dataset.more) + '</a>' : '') + '</article>';
      }).join('');
    }).catch(hide);
  }
})();
