/* CocoMorghen Studio Suite: interazioni del sito */
(function () {
  'use strict';
  var mobile = window.matchMedia('(max-width:720px)');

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
    var failTimer = setTimeout(function () { bar.classList.add('failed'); }, 8000);
    if (window.customElements) {
      customElements.whenDefined('beddy-bar').then(function () { clearTimeout(failTimer); bar.classList.remove('failed'); });
    }
    // su desktop la barra è sempre visibile: lo spazio in fondo alla pagina segue la sua altezza reale
    if (window.ResizeObserver) {
      new ResizeObserver(function () {
        document.body.style.paddingBottom = mobile.matches ? '' : (bar.offsetHeight + 8) + 'px';
      }).observe(bar);
      mobile.addEventListener && mobile.addEventListener('change', function () { if (mobile.matches) document.body.style.paddingBottom = ''; });
    }
    var setOpen = function (o) { bar.classList.toggle('open', o); if (mbBtn) mbBtn.setAttribute('aria-expanded', String(o)); };
    document.querySelectorAll('[data-book]').forEach(function (b) {
      b.addEventListener('click', function (e) {
        if (bar.classList.contains('failed')) return; // segue il link alla pagina Beddy
        e.preventDefault();
        if (mobile.matches) { setOpen(b === mbBtn ? !bar.classList.contains('open') : true); return; }
        bar.classList.remove('flash'); void bar.offsetWidth; bar.classList.add('flash');
        setTimeout(function () { bar.classList.remove('flash'); }, 1400);
        var first = bar.querySelector('beddy-bar'); if (first && first.focus) first.focus({ preventScroll: true });
      });
    });
  }

  /* galleria: lightbox */
  var dlg = document.getElementById('lightbox');
  if (dlg && dlg.showModal) {
    var btns = [].slice.call(document.querySelectorAll('.gallery button')), big = dlg.querySelector('img'), cap = dlg.querySelector('.lb-cap'), cur = 0;
    var show = function (i) {
      cur = (i + btns.length) % btns.length;
      var s = btns[cur].querySelector('img');
      big.src = s.currentSrc || s.src; big.alt = s.alt;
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
      document.querySelectorAll('a[href="#eventi"]').forEach(function (a) { (a.closest('li') || a).hidden = true; });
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
