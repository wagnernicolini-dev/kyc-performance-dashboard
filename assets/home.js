/* ═══════════════════════════════════════════════════════════
   home.js — aba "Visão Geral": cards da equipe, KPIs, distribuição,
   evolução e comparativo de pilares. Só lê dados (nunca grava).
   Depende de globais do index.html: getUsers, activeAnalysts, MONTH_ORDER,
   statusFromFinal, calcFinalScore, viewAnalyst, showTab + activeYear().
   ═══════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var LEVELS = [
    { k: 'LOW', c: '#dc2626', n: 'Low' }, { k: 'MEDIUM', c: '#d97706', n: 'Medium' },
    { k: 'HIGH', c: '#16a34a', n: 'High' }, { k: 'TOP', c: '#1d4ed8', n: 'Top' },
    { k: 'EXCELLENCE', c: '#7c3aed', n: 'Excellence' }
  ];
  var PILLAR_COLORS = { prod: '#820ad1', qual: '#2563eb', sla: '#16a34a' };
  var state = { year: null, mIdx: null, sort: 'name', level: null, pend: false, hidden: {}, bound: false };
  var charts = {};

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function num(v) { return (v == null || v === '' || isNaN(v)) ? null : Number(v); }
  function f2(v) { return v == null ? '–' : Number(v).toFixed(2); }
  function monthIdx(mes) { return MONTH_ORDER.indexOf(String(mes).trim().split(/\s+/)[0].toUpperCase()); }
  function short(i) { var n = MONTH_ORDER[i] || ''; return n.charAt(0) + n.slice(1, 3).toLowerCase(); }
  function levelKey(f) {
    var s = statusFromFinal(f); return s ? s.split(' ')[0] : null;
  }
  function initials(name) {
    return String(name || '?').split(/\s+/).filter(Boolean).map(function (p) { return p[0]; }).join('').slice(0, 2).toUpperCase();
  }

  /* ── Coleta dos dados do ano exibido ── */
  function collect() {
    var y = window.activeYear(), users = getUsers();
    return activeAnalysts().map(function (a) {
      var key = a.email.toLowerCase(), u = users[key] || {}, d = u.data || null;
      var byIdx = {};
      if (d) (d.monthly || []).forEach(function (m) {
        var yy = window.yearOfMes(m.mes);
        if ((yy == null ? 2026 : yy) !== y) return;
        var i = monthIdx(m.mes); if (i < 0) return;
        var p = num(m.produtividade), q = num(m.qualidade), s = num(m.sla), f = num(m.final);
        if (f == null) { var c = calcFinalScore(p, q, s); f = c == null ? null : c; }
        byIdx[i] = { i: i, prod: p, qual: q, sla: s, final: f };
      });
      return { name: a.name, email: key, cargo: u.cargo || (d && d.cargo) || '', hasData: !!d, byIdx: byIdx };
    });
  }

  function prevWithFinal(an, i) {
    for (var k = i - 1; k >= 0; k--) if (an.byIdx[k] && an.byIdx[k].final != null) return an.byIdx[k];
    return null;
  }

  function sparkline(an, idxs) {
    var pts = idxs.map(function (i) { return an.byIdx[i] && an.byIdx[i].final != null ? an.byIdx[i].final : null; });
    if (pts.filter(function (v) { return v != null; }).length < 2) return '<div class="hv-spark" style="font-size:11px;color:#a8a2b8;display:flex;align-items:center">Evolução aparece com 2+ meses</div>';
    var W = 260, H = 38, n = pts.length, step = n > 1 ? W / (n - 1) : W, d = '', last = null;
    pts.forEach(function (v, k) {
      if (v == null) return;
      var x = k * step, y = H - 4 - (Math.max(0, Math.min(5, v)) / 5) * (H - 10);
      d += (d ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1); last = [x, y];
    });
    return '<svg class="hv-spark" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" width="100%" height="38">' +
      '<path d="' + d + '" fill="none" stroke="#820ad1" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>' +
      (last ? '<circle cx="' + last[0] + '" cy="' + last[1] + '" r="3.6" fill="#820ad1"/>' : '') + '</svg>';
  }

  function pendingOf(cur) {
    if (!cur) return ['Mês sem dados'];
    var p = []; if (cur.prod == null) p.push('Falta Produtividade'); if (cur.qual == null) p.push('Falta Qualidade'); if (cur.sla == null) p.push('Falta SLA');
    return p;
  }

  function pillar(label, v) {
    var w = v == null ? 0 : Math.max(0, Math.min(5, v)) / 5 * 100;
    return '<div class="hv-pillar"><div class="p-top"><span>' + label + '</span><span>' + f2(v) + '</span></div><div class="hv-bar"><i style="width:' + w + '%"></i></div></div>';
  }

  function destroyCharts() { Object.keys(charts).forEach(function (k) { try { charts[k].destroy(); } catch (e) { } }); charts = {}; }

  /* ── Render principal ── */
  function render() {
    var host = document.getElementById('homeContent'); if (!host) return;
    var year = window.activeYear();
    var data = collect();
    if (state.year !== year) { state.year = year; state.mIdx = null; state.level = null; state.hidden = {}; }

    var idxSet = {};
    data.forEach(function (a) { Object.keys(a.byIdx).forEach(function (i) { idxSet[i] = true; }); });
    var idxs = Object.keys(idxSet).map(Number).sort(function (a, b) { return a - b; });
    if (state.mIdx == null || (idxs.length && idxs.indexOf(state.mIdx) < 0)) {
      var withFinal = idxs.filter(function (i) { return data.some(function (a) { return a.byIdx[i] && a.byIdx[i].final != null; }); });
      state.mIdx = withFinal.length ? withFinal[withFinal.length - 1] : (idxs.length ? idxs[idxs.length - 1] : new Date().getMonth());
    }
    var sub = document.getElementById('homeSub');
    if (sub) sub.textContent = 'Ano ' + year + (window.isArchiveView() ? ' · arquivo (somente leitura)' : '') + ' · clique em um analista para abrir o detalhe';

    if (!idxs.length) {
      destroyCharts();
      host.innerHTML = '<div class="hv-empty"><div style="font-size:46px">🗓️</div><h3 style="margin:8px 0 4px">Ainda sem dados em ' + year + '</h3>' +
        '<p>Assim que você lançar Produtividade, Qualidade ou SLA de um mês, ele aparece aqui.</p></div>';
      return;
    }

    var sel = state.mIdx;
    var rows = data.map(function (a) {
      var cur = a.byIdx[sel] || null, prev = prevWithFinal(a, sel);
      var delta = (cur && cur.final != null && prev) ? cur.final - prev.final : null;
      return { a: a, cur: cur, delta: delta, lv: cur && cur.final != null ? levelKey(cur.final) : null, pend: pendingOf(cur) };
    });

    // KPIs
    var withF = rows.filter(function (r) { return r.cur && r.cur.final != null; });
    var avg = withF.length ? withF.reduce(function (s, r) { return s + r.cur.final; }, 0) / withF.length : null;
    var counts = {}; LEVELS.forEach(function (l) { counts[l.k] = 0; });
    withF.forEach(function (r) { if (r.lv) counts[r.lv]++; });
    var pendRows = rows.filter(function (r) { return r.a.hasData && r.pend.length; });
    var best = null; rows.forEach(function (r) { if (r.delta != null && (best == null || r.delta > best.delta)) best = r; });

    var distBar = LEVELS.map(function (l) {
      var w = withF.length ? counts[l.k] / withF.length * 100 : 0;
      return w ? '<span data-act="lvl" data-k="' + l.k + '" title="' + l.n + ': ' + counts[l.k] + '" style="width:' + w + '%;background:' + l.c + '"></span>' : '';
    }).join('');
    var legend = LEVELS.map(function (l) { return '<span><i style="background:' + l.c + '"></i>' + l.n + ' ' + counts[l.k] + '</span>'; }).join('');

    // Filtros/ordenação
    var list = rows.filter(function (r) {
      if (state.level && r.lv !== state.level) return false;
      if (state.pend && !(r.a.hasData && r.pend.length)) return false;
      return true;
    });
    var cmp = {
      name: function (x, y) { return x.a.name.localeCompare(y.a.name, 'pt-BR'); },
      high: function (x, y) { return (y.cur && y.cur.final != null ? y.cur.final : -1) - (x.cur && x.cur.final != null ? x.cur.final : -1); },
      low: function (x, y) { return (x.cur && x.cur.final != null ? x.cur.final : 99) - (y.cur && y.cur.final != null ? y.cur.final : 99); },
      delta: function (x, y) { return (y.delta == null ? -99 : y.delta) - (x.delta == null ? -99 : x.delta); }
    }[state.sort] || null;
    if (cmp) list.sort(cmp);

    var monthOpts = idxs.map(function (i) { return '<option value="' + i + '"' + (i === sel ? ' selected' : '') + '>' + MONTH_ORDER[i].charAt(0) + MONTH_ORDER[i].slice(1).toLowerCase() + '</option>'; }).join('');
    var toolbar =
      '<div class="hv-toolbar"><label>Mês</label><select data-act="month">' + monthOpts + '</select>' +
      '<label>Ordenar</label><select data-act="sort">' +
      [['name', 'Nome'], ['high', 'Maior nota'], ['low', 'Menor nota'], ['delta', 'Maior evolução']].map(function (o) { return '<option value="' + o[0] + '"' + (state.sort === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') +
      '</select><button data-act="pend" class="' + (state.pend ? 'on' : '') + '">⚠️ Só pendências (' + pendRows.length + ')</button>' +
      (state.level ? '<button data-act="lvl" data-k="" class="on">✕ Filtro: ' + state.level + '</button>' : '') +
      '<span class="hv-spacer"></span><button data-act="shareAll">🔗 Páginas dos analistas</button></div>';

    var kpis = '<div class="hv-kpis">' +
      '<div class="hv-kpi"><div class="k-label">Média final da equipe</div><div class="k-value">' + f2(avg) + '</div><div class="k-sub">' + (avg == null ? 'Sem notas finais neste mês' : withF.length + ' de ' + rows.length + ' analistas com nota · ' + (statusFromFinal(avg) || '')) + '</div></div>' +
      '<div class="hv-kpi"><div class="k-label">Distribuição por nível</div><div class="hv-dist">' + (distBar || '') + '</div><div class="hv-legend">' + legend + '</div></div>' +
      '<div class="hv-kpi"><div class="k-label">Pendências do mês</div><div class="k-value" style="color:' + (pendRows.length ? '#be123c' : '#15803d') + '">' + pendRows.length + '</div><div class="k-sub">' + (pendRows.length ? 'analistas com algum pilar sem lançamento' : 'tudo lançado 🎉') + '</div></div>' +
      '<div class="hv-kpi"><div class="k-label">Maior evolução</div><div class="k-value" style="font-size:22px;margin-top:10px">' + (best ? esc(best.a.name.split(' ')[0]) : '–') + '</div><div class="k-sub">' + (best ? (best.delta >= 0 ? '+' : '') + best.delta.toFixed(2) + ' vs. mês anterior' : 'Precisa de 2+ meses com nota') + '</div></div>' +
      '</div>';

    var cards = list.map(function (r) {
      var c = r.cur, a = r.a;
      var dl = r.delta == null ? '<span class="hv-delta flat">–</span>' :
        '<span class="hv-delta ' + (r.delta > 0.004 ? 'up' : r.delta < -0.004 ? 'down' : 'flat') + '">' + (r.delta > 0.004 ? '▲ +' : r.delta < -0.004 ? '▼ ' : '● ') + r.delta.toFixed(2) + '</span>';
      var badge = r.lv ? '<span class="perf-badge perf-' + r.lv + '" style="margin-top:4px">' + r.lv + '</span>' : '';
      var chips = a.hasData ? r.pend.map(function (p) { return '<span class="hv-chip">' + p + '</span>'; }).join('') : '<span class="hv-chip" style="background:#f1eff6;color:#6f6a7d">Aguardando dados</span>';
      return '<div class="hv-card" data-act="open" data-e="' + esc(a.email) + '">' +
        '<div class="c-head"><div class="hv-av ' + (a.hasData ? '' : 'empty') + '">' + esc(initials(a.name)) + '</div>' +
        '<div style="min-width:0"><div class="hv-name">' + esc(a.name) + '</div><div class="hv-role">' + esc(a.cargo || 'Analista') + '</div></div>' +
        '<div class="hv-score"><b>' + f2(c && c.final) + '</b>' + dl + '<div>' + badge + '</div></div></div>' +
        '<div class="hv-pillars">' + pillar('Prod.', c && c.prod) + pillar('Qual.', c && c.qual) + pillar('SLA', c && c.sla) + '</div>' +
        sparkline(a, idxs) + '<div class="hv-chips">' + chips + '</div>' +
        '<button class="hv-share" data-act="share" data-e="' + esc(a.email) + '" title="Gerar página para compartilhar">🔗 Página</button></div>';
    }).join('');

    var seriesChips = data.filter(function (a) { return a.hasData; }).map(function (a) {
      var off = state.hidden[a.email] !== false; // oculto por padrão
      return '<button data-act="series" data-e="' + esc(a.email) + '" class="' + (off ? '' : 'on') + '" style="padding:5px 10px;font-size:11px">' + esc(a.name.split(' ')[0]) + '</button>';
    }).join(' ');

    host.innerHTML = toolbar + kpis +
      '<div class="hv-grid">' + (cards || '<div class="hv-empty" style="grid-column:1/-1">Nenhum analista com esse filtro.</div>') + '</div>' +
      '<div class="hv-charts">' +
      '<div class="hv-chartbox"><h3>Evolução da nota final</h3><p>Média da equipe por mês. Ative analistas abaixo para comparar.</p><div class="hv-cv"><canvas id="hvLine"></canvas></div>' +
      '<div class="hv-toolbar" style="margin:12px 0 0">' + seriesChips + '</div></div>' +
      '<div class="hv-chartbox"><h3>Pilares em ' + MONTH_ORDER[sel].charAt(0) + MONTH_ORDER[sel].slice(1).toLowerCase() + '</h3><p>Produtividade, Qualidade e SLA por analista (escala 0–5).</p><div class="hv-cv"><canvas id="hvBars"></canvas></div></div>' +
      '</div>';

    drawCharts(data, idxs, sel);
  }

  function drawCharts(data, idxs, sel) {
    destroyCharts();
    if (typeof Chart === 'undefined') return;
    var labels = idxs.map(short);
    var avgSeries = idxs.map(function (i) {
      var vals = data.map(function (a) { return a.byIdx[i] && a.byIdx[i].final; }).filter(function (v) { return v != null; });
      return vals.length ? +(vals.reduce(function (s, v) { return s + v; }, 0) / vals.length).toFixed(3) : null;
    });
    var palette = ['#2563eb', '#16a34a', '#d97706', '#db2777', '#0891b2', '#7c3aed', '#65a30d', '#ea580c', '#0f766e', '#be123c'];
    var ds = [{ label: 'Média da equipe', data: avgSeries, borderColor: '#820ad1', backgroundColor: 'rgba(130,10,209,.12)', borderWidth: 3, tension: .3, fill: true, spanGaps: true, pointRadius: 4 }];
    data.filter(function (a) { return a.hasData; }).forEach(function (a, k) {
      if (state.hidden[a.email] === false) {
        ds.push({
          label: a.name.split(' ')[0], borderColor: palette[k % palette.length], backgroundColor: 'transparent', borderWidth: 2, tension: .3, spanGaps: true, pointRadius: 3,
          data: idxs.map(function (i) { return a.byIdx[i] && a.byIdx[i].final != null ? a.byIdx[i].final : null; })
        });
      }
    });
    var l = document.getElementById('hvLine');
    if (l) charts.line = new Chart(l, {
      type: 'line', data: { labels: labels, datasets: ds },
      options: { responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false },
        scales: { y: { min: 0, max: 5, ticks: { stepSize: 1 }, grid: { color: '#eee9f7' } }, x: { grid: { display: false } } },
        plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, usePointStyle: true } } } }
    });

    var withData = data.filter(function (a) { return a.byIdx[sel]; });
    var b = document.getElementById('hvBars');
    if (b) charts.bars = new Chart(b, {
      type: 'bar',
      data: {
        labels: withData.map(function (a) { return a.name.split(' ')[0]; }),
        datasets: [
          { label: 'Produtividade', data: withData.map(function (a) { return a.byIdx[sel].prod; }), backgroundColor: PILLAR_COLORS.prod, borderRadius: 5 },
          { label: 'Qualidade', data: withData.map(function (a) { return a.byIdx[sel].qual; }), backgroundColor: PILLAR_COLORS.qual, borderRadius: 5 },
          { label: 'SLA', data: withData.map(function (a) { return a.byIdx[sel].sla; }), backgroundColor: PILLAR_COLORS.sla, borderRadius: 5 }
        ]
      },
      options: { responsive: true, maintainAspectRatio: false,
        scales: { y: { min: 0, max: 5, ticks: { stepSize: 1 }, grid: { color: '#eee9f7' } }, x: { grid: { display: false } } },
        plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, usePointStyle: true } } } }
    });
  }

  /* ── Interações (delegação, ligada uma única vez) ── */
  function bind() {
    var host = document.getElementById('homeContent'); if (!host || state.bound) return; state.bound = true;
    host.addEventListener('change', function (ev) {
      var t = ev.target, act = t.getAttribute && t.getAttribute('data-act');
      if (act === 'month') { state.mIdx = parseInt(t.value, 10); render(); }
      else if (act === 'sort') { state.sort = t.value; render(); }
    });
    host.addEventListener('click', function (ev) {
      var el = ev.target.closest && ev.target.closest('[data-act]'); if (!el) return;
      var act = el.getAttribute('data-act'), e = el.getAttribute('data-e');
      if (act === 'share') { ev.stopPropagation(); if (window.openShareDialog) window.openShareDialog(e); }
      else if (act === 'shareAll') { if (window.openShareDialog) window.openShareDialog(null); }
      else if (act === 'open') { viewAnalyst(e); showTab('resumo'); }
      else if (act === 'pend') { state.pend = !state.pend; render(); }
      else if (act === 'lvl') { var k = el.getAttribute('data-k'); state.level = (!k || state.level === k) ? null : k; render(); }
      else if (act === 'series') { state.hidden[e] = state.hidden[e] === false ? true : false; render(); }
    });
  }

  window.renderHome = function () { try { bind(); render(); } catch (e) { console.warn('renderHome:', e); } };
})();
