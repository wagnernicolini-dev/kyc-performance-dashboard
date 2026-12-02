/* ═══════════════════════════════════════════════════════════
   ui.js — integra year.js, home.js e share.js ao index.html SEM
   reescrever o script principal. Carregado no fim do <body>.
   Tudo aqui é aditivo: se este arquivo falhar, o sistema antigo segue
   funcionando como estava.
   ═══════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var homeShown = false;

  function isCoord() {
    try { var s = getSession(); return !!(s && isCoordinator(s.email)); } catch (e) { return false; }
  }
  function toast(m) { try { showToast(m); } catch (e) { /* ignora */ } }

  /* Envolve uma função global do script principal (idempotente). */
  function wrap(name, make) {
    var orig = window[name];
    if (typeof orig !== 'function' || orig.__kyc27) return;
    var w = make(orig); w.__kyc27 = true; window[name] = w;
  }

  /* ── Barra de ano (sidebar) ── */
  function renderYearBar() {
    var bar = $('yearBar'); if (!bar) return;
    var work = getWorkingYear(), view = activeYear(), info = availableYears();
    var years = info.years.slice(); if (years.indexOf(info.preview) < 0) years.push(info.preview);
    // garante que o ano exibido sempre exista na lista
    if (years.indexOf(view) < 0) years.push(view);
    years.sort(function (a, b) { return a - b; });
    var opts = years.map(function (y) {
      var tag = y < work ? ' · arquivo' : (y === work ? ' · atual' : ' · prévia');
      return '<option value="' + y + '"' + (y === view ? ' selected' : '') + '>' + y + tag + '</option>';
    }).join('');
    var can = canRollover();
    var from = rolloverAvailableFrom().toLocaleDateString('pt-BR');
    bar.innerHTML = '<div class="yb-title">Ano</div><div class="yb-row"><select id="yearSel" aria-label="Ano exibido">' + opts + '</select></div>' +
      '<button class="yb-roll" id="yearRoll" ' + (can ? '' : 'disabled') + ' title="' + (can ? 'Arquiva ' + work + ' e inicia ' + (work + 1) : 'Disponível a partir de ' + from) + '">🎆 Iniciar ' + (work + 1) + '</button>' +
      '<div class="yb-note">' + (can ? 'Gera backup, guarda ' + work + ' como arquivo e não apaga nada.' : 'Liberado em ' + from + '. Até lá, ' + work + ' segue aberto para fechamento.') + '</div>';
    document.body.classList.toggle('archive-view', isArchiveView());
    var rib = $('archiveRibbon');
    if (rib) rib.textContent = '📁 Arquivo de ' + view + ' — somente leitura. Ano de trabalho atual: ' + work + '.';
    var ay = $('addMonthYear'); if (ay) ay.value = view;
    $('yearSel').onchange = function () { setViewYear(this.value); refreshAll(); };
    $('yearRoll').onclick = doRollover;
  }

  function doRollover() {
    if (!canRollover()) return;
    var from = getWorkingYear();
    if (!confirm('Iniciar ' + (from + 1) + '?\n\n• Um backup completo será baixado agora.\n• Os dados de ' + from + ' ficam guardados como arquivo (somente leitura).\n• Nenhum dado é apagado.\n\nContinuar?')) return;
    try { exportBackup(); } catch (e) { /* segue mesmo assim */ }
    var r = performRollover();
    toast(r.ok ? '✓ ' + r.to + ' iniciado. ' + r.from + ' está no arquivo.' : 'Não foi possível iniciar agora.');
    setTimeout(function () { location.reload(); }, 1600);
  }

  function refreshAll() {
    try { renderDashboard(); } catch (e) { console.warn(e); }
  }

  /* ── Estrutura nova no DOM (aba Visão Geral, faixa de arquivo, menu mobile) ── */
  function injectDom() {
    var info = $('sidebarAnalystInfo');
    if (info && !$('yearBar')) { var yb = document.createElement('div'); yb.id = 'yearBar'; info.parentNode.insertBefore(yb, info.nextSibling); }

    var nav = document.querySelector('.sidebar nav');
    if (nav && !$('navHome')) {
      var a = document.createElement('a'); a.className = 'nav-item'; a.id = 'navHome'; a.setAttribute('data-tab', 'home');
      a.textContent = '🏠  Visão Geral'; a.onclick = function () { showTab('home'); };
      nav.insertBefore(a, nav.querySelector('.nav-item'));
    }
    var res = $('tab-resumo');
    if (res && !$('tab-home')) {
      var t = document.createElement('div'); t.className = 'tab-content'; t.id = 'tab-home';
      t.innerHTML = '<div class="page-header"><h2>Visão Geral</h2><p id="homeSub"></p></div><div id="homeContent"></div>';
      res.parentNode.insertBefore(t, res);
    }
    var bar = $('coordActionBar');
    if (bar && !$('archiveRibbon')) { var r = document.createElement('div'); r.id = 'archiveRibbon'; bar.parentNode.insertBefore(r, bar); }

    var foot = document.querySelector('.sidebar-footer');
    if (foot && !$('btnShareAll')) {
      var b = document.createElement('button'); b.id = 'btnShareAll'; b.className = 'btn-sidebar'; b.style.cssText = 'display:none;background:rgba(130,10,209,.3);border:1px solid rgba(163,61,240,.6);color:#e9d5ff';
      b.innerHTML = '🔗 &nbsp;Páginas dos analistas'; b.onclick = function () { openShareDialog(null); };
      foot.insertBefore(b, foot.firstChild);
    }
    if (!$('menuToggle')) {
      var mt = document.createElement('button'); mt.id = 'menuToggle'; mt.setAttribute('aria-label', 'Abrir menu'); mt.textContent = '☰';
      var sc = document.createElement('div'); sc.id = 'menuScrim';
      document.body.appendChild(mt); document.body.appendChild(sc);
      var sb = document.querySelector('.sidebar');
      var toggle = function (open) { if (!sb) return; sb.classList.toggle('open', open); document.body.classList.toggle('menu-open', open); };
      mt.onclick = function () { toggle(!sb.classList.contains('open')); };
      sc.onclick = function () { toggle(false); };
      if (sb) sb.addEventListener('click', function (e) { if (e.target.closest('.nav-item,.analyst-btn')) toggle(false); });
    }
  }

  /* ── Depois de cada renderDashboard ── */
  function afterRender() {
    injectDom(); renderYearBar();
    var coord = isCoord();
    var nh = $('navHome'); if (nh) nh.style.display = coord ? '' : 'none';
    var bs = $('btnShareAll'); if (bs) bs.style.display = coord ? 'flex' : 'none';
    var ab = $('coordActionBar');
    if (ab && ab.style.display !== 'none' && !ab.querySelector('.btn-share27') && typeof currentViewEmail !== 'undefined' && currentViewEmail) {
      var s = document.createElement('button'); s.className = 'btn-gen-report btn-share27'; s.style.background = '#5a0490'; s.style.borderColor = '#5a0490';
      s.textContent = '🔗 Página do analista'; var em = currentViewEmail; s.onclick = function () { openShareDialog(em); };
      ab.insertBefore(s, ab.querySelector('.btn-gen-report').nextSibling || null);
    }
    var th = $('tab-home'); if (th && th.classList.contains('active')) renderHome();
  }

  function guardArchive(name, after) {
    wrap(name, function (orig) {
      return function () {
        if (isArchiveView()) {
          alert('Este ano está em modo arquivo (somente leitura). Selecione o ano de trabalho para lançar dados.');
          if (after) after.apply(null, arguments);
          return;
        }
        return orig.apply(this, arguments);
      };
    });
  }

  function install() {
    injectDom();

    wrap('renderDashboard', function (orig) {
      return function () { var r = orig.apply(this, arguments); try { afterRender(); } catch (e) { console.warn('afterRender:', e); } return r; };
    });
    wrap('showTab', function (orig) {
      return function (tab) {
        if (tab === 'home' && !isCoord()) tab = 'resumo';
        var r = orig.call(this, tab);
        if (tab === 'home') renderHome();
        return r;
      };
    });
    wrap('showApp', function (orig) {
      return function () {
        var r = orig.apply(this, arguments);
        if (!homeShown && isCoord()) { homeShown = true; try { showTab('home'); } catch (e) { /* ignora */ } }
        return r;
      };
    });
    ['renderResumo', 'renderProdutividade', 'renderQualidade', 'renderSLA'].forEach(function (n) {
      wrap(n, function (orig) {
        return function (d) { var a = Array.prototype.slice.call(arguments); a[0] = yearView(d); return orig.apply(this, a); };
      });
    });
    guardArchive('applyManualCalc');
    guardArchive('applyManualCalcAll');
    guardArchive('onOpsNopsFileChange', function (input) { try { input.value = ''; } catch (e) { /* ignora */ } });

    // Primeira pintura: o script principal pode já ter renderizado antes deste arquivo carregar.
    var app = $('appScreen');
    if (app && app.style.display === 'block') {
      try { renderDashboard(); } catch (e) { console.warn(e); }
      if (!homeShown && isCoord()) { homeShown = true; showTab('home'); }
    } else { renderYearBar(); }
  }

  install();
})();
