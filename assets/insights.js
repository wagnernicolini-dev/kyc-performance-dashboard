/* insights.js — aba "Análises" (só leitura, só coordenador) */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var META_OPTS = [{ i: 0, n: 'Início de Medium' }, { i: 1, n: 'Início de High' }, { i: 2, n: 'Início de Top' }, { i: 3, n: 'Início de Excellence' }];
  var S = { view: 'team', meta: 1, hmMonth: null, who: null, wMonth: null, bound: false };
  var charts = {};

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function num(v) { return (v == null || v === '' || isNaN(v)) ? null : Number(v); }
  function f2(v) { return v == null ? '–' : Number(v).toFixed(2); }
  function monthIdx(mes) { return MONTH_ORDER.indexOf(String(mes).trim().split(/\s+/)[0].toUpperCase()); }
  function inYear(mes, y) { var yy = window.yearOfMes(mes); return (yy == null ? 2026 : yy) === y; }
  function mLabel(i) { var n = MONTH_ORDER[i] || ''; return n.charAt(0) + n.slice(1, 3).toLowerCase(); }
  function mFull(i) { var n = MONTH_ORDER[i] || ''; return n.charAt(0) + n.slice(1).toLowerCase(); }
  function destroy() { Object.keys(charts).forEach(function (k) { try { charts[k].destroy(); } catch (e) { } }); charts = {}; }

  function slotOf(fila) {
    var s = null; try { s = resolveSlot(fila); } catch (e) { }
    if (s && QUEUE_THRESHOLDS[s]) return s;
    var hit = Object.keys(QUEUE_THRESHOLDS).filter(function (k) { return QUEUE_THRESHOLDS[k].name === fila; })[0];
    return hit || null;
  }

  function collect() {
    var y = window.activeYear(), users = getUsers();
    var res = { year: y, analysts: [], months: {} };
    activeAnalysts().forEach(function (a) {
      var key = a.email.toLowerCase(), u = users[key] || {}, d = u.data;
      var an = { name: a.name, email: key, hasData: !!d, fin: {}, queues: {}, qual: {} };
      if (d) {
        (d.monthly || []).forEach(function (m) {
          if (!inYear(m.mes, y)) return; var i = monthIdx(m.mes); if (i < 0) return;
          var p = num(m.produtividade), q = num(m.qualidade), s = num(m.sla), f = num(m.final);
          if (f == null) { var c = calcFinalScore(p, q, s); f = c == null ? null : c; }
          an.fin[i] = { prod: p, qual: q, sla: s, final: f }; res.months[i] = true;
        });
        Object.keys(d.productivity || {}).forEach(function (mes) {
          if (!inYear(mes, y)) return; var i = monthIdx(mes); if (i < 0) return;
          var qs = (d.productivity[mes] || {}).queues || [], bag = {};
          qs.forEach(function (q) {
            var slot = slotOf(q.fila), jobs = num(q.jobs), h = num(q.horas); if (!slot || !jobs || !h) return;
            bag[slot] = bag[slot] || { jobs: 0, horas: 0 }; bag[slot].jobs += jobs; bag[slot].horas += h;
          });
          if (Object.keys(bag).length) an.queues[i] = bag;
        });
        Object.keys(d.quality || {}).forEach(function (mes) {
          if (!inYear(mes, y)) return; var i = monthIdx(mes); if (i < 0) return;
          var mon = num((d.quality[mes] || {}).monitorias); if (mon != null) an.qual[i] = mon;
        });
      }
      res.analysts.push(an);
    });
    res.idxs = Object.keys(res.months).map(Number).sort(function (a, b) { return a - b; });
    return res;
  }

  function metaOf(slot) { var t = QUEUE_THRESHOLDS[slot]; return t ? t.levels[S.meta] : null; }
  function heatColor(p) {
    if (p == null) return { bg: 'repeating-linear-gradient(45deg,#f3f1f8,#f3f1f8 6px,#ebe8f3 6px,#ebe8f3 12px)', fg: '#a39cb5' };
    if (p < .5) return { bg: '#f87171', fg: '#fff' };
    if (p < .7) return { bg: '#fca5a5', fg: '#7f1d1d' };
    if (p < .9) return { bg: '#fcd34d', fg: '#78350f' };
    if (p < 1) return { bg: '#d9f99d', fg: '#365314' };
    if (p < 1.15) return { bg: '#4ade80', fg: '#14532d' };
    return { bg: '#16a34a', fg: '#fff' };
  }
  function cell(p, tip) {
    var c = heatColor(p);
    return '<td title="' + esc(tip || (p == null ? 'Sem dados' : '')) + '" style="background:' + c.bg + ';color:' + c.fg + ';text-align:center;font-weight:800;font-size:12px;min-width:64px;border:2px solid #fff;border-radius:6px">' + (p == null ? '·' : Math.round(p * 100) + '%') + '</td>';
  }
  function sortSlots(a, b) { var A = QUEUE_THRESHOLDS[a], B = QUEUE_THRESHOLDS[b]; return (A.group === B.group ? 0 : A.group === 'BAU' ? -1 : 1) || A.name.localeCompare(B.name, 'pt-BR'); }

  function heatmap(D) {
    var host = $('inHeat'); if (!host) return;
    var withQ = D.idxs.filter(function (i) { return D.analysts.some(function (a) { return a.queues[i]; }); });
    var ctrl = '<div class="hv-toolbar"><button data-act="view" data-v="team" class="' + (S.view === 'team' ? 'on' : '') + '">Equipe: fila × mês</button>' +
      '<button data-act="view" data-v="who" class="' + (S.view === 'who' ? 'on' : '') + '">Analista × fila</button>' +
      '<label>Meta =</label><select data-act="meta">' + META_OPTS.map(function (o) { return '<option value="' + o.i + '"' + (o.i === S.meta ? ' selected' : '') + '>' + o.n + '</option>'; }).join('') + '</select>';
    var body = '';
    if (!withQ.length) {
      host.innerHTML = ctrl + '</div><div class="hv-empty">Ainda não há detalhe por fila em ' + D.year + '. Ele aparece após a primeira extração do Horizon (ou ao preencher as filas no painel de Produtividade).</div>';
      return;
    }
    if (S.hmMonth == null || withQ.indexOf(S.hmMonth) < 0) S.hmMonth = withQ[withQ.length - 1];
    if (S.view === 'who') ctrl += '<label>Mês</label><select data-act="hmMonth">' + withQ.map(function (i) { return '<option value="' + i + '"' + (i === S.hmMonth ? ' selected' : '') + '>' + mFull(i) + '</option>'; }).join('') + '</select>';
    ctrl += '</div>';

    if (S.view === 'team') {
      var agg = {}, slots = {};
      withQ.forEach(function (i) { agg[i] = {}; D.analysts.forEach(function (a) { var q = a.queues[i]; if (!q) return; Object.keys(q).forEach(function (s) { slots[s] = true; var b = agg[i][s] = agg[i][s] || { jobs: 0, horas: 0 }; b.jobs += q[s].jobs; b.horas += q[s].horas; }); }); });
      var rows = Object.keys(slots).sort(sortSlots);
      body = '<div style="overflow-x:auto"><table style="border-collapse:separate;border-spacing:0"><thead><tr><th style="text-align:left">Fila</th>' + withQ.map(function (i) { return '<th style="text-align:center">' + mLabel(i) + '</th>'; }).join('') + '</tr></thead><tbody>' +
        rows.map(function (s) {
          var t = QUEUE_THRESHOLDS[s], meta = metaOf(s);
          return '<tr><td style="white-space:nowrap;font-weight:700;font-size:12px"><span class="' + (t.group === 'BAU' ? 'bau-tag' : 'seg-tag') + '">' + t.group + '</span> ' + esc(t.name) + '</td>' +
            withQ.map(function (i) {
              var b = agg[i][s]; if (!b) return cell(null);
              var r = b.jobs / b.horas, p = meta ? r / meta : null;
              return cell(p, t.name + ' · ' + mFull(i) + '\n' + b.jobs + ' jobs / ' + b.horas.toFixed(1) + ' h = ' + r.toFixed(2) + ' jobs/h\nMeta: ' + f2(meta) + ' jobs/h');
            }).join('') + '</tr>';
        }).join('') + '</tbody></table></div>';
    } else {
      var i0 = S.hmMonth, slotsM = {};
      D.analysts.forEach(function (a) { var q = a.queues[i0]; if (q) Object.keys(q).forEach(function (s) { slotsM[s] = true; }); });
      var cols = Object.keys(slotsM).sort(sortSlots);
      body = '<div style="overflow-x:auto"><table style="border-collapse:separate;border-spacing:0"><thead><tr><th style="text-align:left">Analista</th>' + cols.map(function (s) { return '<th style="text-align:center;white-space:nowrap">' + esc(QUEUE_THRESHOLDS[s].name) + '</th>'; }).join('') + '</tr></thead><tbody>' +
        D.analysts.filter(function (a) { return a.hasData; }).map(function (a) {
          var q = a.queues[i0] || {};
          return '<tr><td style="white-space:nowrap;font-weight:700;font-size:12px">' + esc(a.name) + '</td>' + cols.map(function (s) {
            var b = q[s]; if (!b) return cell(null);
            var r = b.jobs / b.horas, meta = metaOf(s);
            return cell(meta ? r / meta : null, a.name + ' · ' + QUEUE_THRESHOLDS[s].name + '\n' + b.jobs + ' jobs / ' + b.horas.toFixed(1) + ' h = ' + r.toFixed(2) + ' jobs/h\nMeta: ' + f2(meta) + ' jobs/h');
          }).join('') + '</tr>';
        }).join('') + '</tbody></table></div>';
    }
    var legend = [['<50%', '#f87171'], ['50–70%', '#fca5a5'], ['70–90%', '#fcd34d'], ['90–100%', '#d9f99d'], ['100–115%', '#4ade80'], ['≥115%', '#16a34a']]
      .map(function (l) { return '<span><i style="background:' + l[1] + '"></i>' + l[0] + '</span>'; }).join('') + '<span><i style="background:#ddd9e8"></i>sem dados (·)</span>';
    host.innerHTML = ctrl + body + '<div class="hv-legend" style="margin-top:12px">' + legend + '</div>' +
      '<p style="font-size:11px;color:var(--muted);margin-top:8px">Cada célula = jobs/h realizado ÷ meta da fila (' + META_OPTS[S.meta].n.toLowerCase() + ' na régua de níveis). Assim filas com metas diferentes ficam comparáveis. Meses sem detalhe por fila (lançados só como nota) não aparecem.</p>';
  }

  function avgBy(D, key) {
    return D.idxs.map(function (i) {
      var v = D.analysts.map(function (a) { return a.fin[i] && a.fin[i][key]; }).filter(function (x) { return x != null; });
      return v.length ? +(v.reduce(function (s, x) { return s + x; }, 0) / v.length).toFixed(3) : null;
    });
  }
  function lines(D) {
    if (typeof Chart === 'undefined' || !D.idxs.length) return;
    var labels = D.idxs.map(mLabel);
    var mon = D.idxs.map(function (i) { var t = 0, any = false; D.analysts.forEach(function (a) { if (a.qual[i] != null) { t += a.qual[i]; any = true; } }); return any ? t : null; });
    var common = function (extra) {
      return { responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false },
        scales: Object.assign({ x: { grid: { display: false } }, y: { min: 0, max: 5, ticks: { stepSize: 1 }, grid: { color: '#eee9f7' }, afterFit: function (a) { a.width = 46; } } }, extra || {}),
        plugins: { legend: { display: false } } };
    };
    [['inLP', 'Produtividade', avgBy(D, 'prod'), '#820ad1'], ['inLS', 'SLA', avgBy(D, 'sla'), '#16a34a']].forEach(function (c) {
      var cv = $(c[0]); if (!cv) return;
      charts[c[0]] = new Chart(cv, { type: 'line', data: { labels: labels, datasets: [{ label: c[1], data: c[2], borderColor: c[3], backgroundColor: c[3] + '22', fill: true, tension: .3, borderWidth: 3, pointRadius: 4, spanGaps: true }] }, options: common() });
    });
    var cq = $('inLQ');
    if (cq) charts.inLQ = new Chart(cq, {
      data: { labels: labels, datasets: [
        { type: 'line', label: 'Qualidade (média)', data: avgBy(D, 'qual'), borderColor: '#2563eb', backgroundColor: '#2563eb22', fill: true, tension: .3, borderWidth: 3, pointRadius: 4, spanGaps: true, yAxisID: 'y', order: 1 },
        { type: 'bar', label: 'Monitorias (total)', data: mon, backgroundColor: 'rgba(37,99,235,.18)', borderRadius: 4, yAxisID: 'y1', order: 2 }] },
      options: Object.assign(common({ y1: { position: 'right', beginAtZero: true, grid: { display: false }, ticks: { precision: 0 }, title: { display: true, text: 'monitorias' } } }), { plugins: { legend: { display: true, position: 'bottom', labels: { boxWidth: 10, usePointStyle: true } } } })
    });
  }

  function hours(D) {
    var host = $('inHoursBox'); if (!host) return;
    var by = {}, any = false;
    activeAnalysts().forEach(function (a) {
      var o = null; try { o = getOpsNopsData(a.email); } catch (e) { }
      if (!o || !o.months) return;
      Object.keys(o.months).forEach(function (mes) {
        if (!inYear(mes, D.year)) return; var i = monthIdx(mes); if (i < 0) return;
        var m = o.months[mes]; by[i] = by[i] || { ops: 0, nops: 0 }; by[i].ops += +m.ops || 0; by[i].nops += +m.nops || 0; any = true;
      });
    });
    if (!any || typeof Chart === 'undefined') {
      host.innerHTML = '<div class="hv-empty">Sem horas Ops/Não-Ops em ' + D.year + '. Suba o arquivo de horas em <b>Produtividade → Análise Ops vs Não-Ops</b> (dá para marcar vários meses de uma vez) e o gráfico aparece aqui.</div>';
      return;
    }
    var ids = Object.keys(by).map(Number).sort(function (a, b) { return a - b; });
    host.innerHTML = '<div class="hv-cv" style="height:300px"><canvas id="inHours"></canvas></div>';
    var tot = ids.map(function (i) { return by[i].ops + by[i].nops; });
    charts.inHours = new Chart($('inHours'), {
      type: 'bar',
      data: { labels: ids.map(function (i, k) { return [mLabel(i), Math.round(tot[k]).toLocaleString('pt-BR') + ' h']; }), datasets: [
        { label: 'Ops', data: ids.map(function (i, k) { return tot[k] ? +(by[i].ops / tot[k] * 100).toFixed(1) : 0; }), backgroundColor: '#820ad1', borderRadius: 4 },
        { label: 'Não-Ops', data: ids.map(function (i, k) { return tot[k] ? +(by[i].nops / tot[k] * 100).toFixed(1) : 0; }), backgroundColor: '#d8b4fe', borderRadius: 4 }] },
      options: { responsive: true, maintainAspectRatio: false, scales: { x: { stacked: true, grid: { display: false } }, y: { stacked: true, max: 100, ticks: { callback: function (v) { return v + '%'; } }, grid: { color: '#eee9f7' } } },
        plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, usePointStyle: true } }, tooltip: { callbacks: { label: function (c) { return c.dataset.label + ': ' + c.parsed.y + '%'; } } } } }
    });
  }

  function waterfall(D) {
    var host = $('inWF'); if (!host) return;
    var list = D.analysts.filter(function (a) { return a.hasData && Object.keys(a.fin).length; });
    if (!list.length) { host.innerHTML = '<div class="hv-empty">Sem notas em ' + D.year + '.</div>'; return; }
    if (!S.who || !list.some(function (a) { return a.email === S.who; })) S.who = list[0].email;
    var an = list.filter(function (a) { return a.email === S.who; })[0];
    var ms = Object.keys(an.fin).map(Number).sort(function (a, b) { return a - b; });
    if (S.wMonth == null || ms.indexOf(S.wMonth) < 0) S.wMonth = ms[ms.length - 1];
    var m = an.fin[S.wMonth];
    host.innerHTML = '<div class="hv-toolbar"><label>Analista</label><select data-act="who">' + list.map(function (a) { return '<option value="' + esc(a.email) + '"' + (a.email === S.who ? ' selected' : '') + '>' + esc(a.name) + '</option>'; }).join('') + '</select>' +
      '<label>Mês</label><select data-act="wMonth">' + ms.map(function (i) { return '<option value="' + i + '"' + (i === S.wMonth ? ' selected' : '') + '>' + mFull(i) + '</option>'; }).join('') + '</select></div>' +
      '<div class="hv-cv" style="height:300px"><canvas id="inWFc"></canvas></div><div id="inWFnote" style="font-size:12px;color:var(--muted);margin-top:8px"></div>';
    if (typeof Chart === 'undefined') return;
    var W = [['Produtividade', m.prod, .5], ['Qualidade', m.qual, .4], ['SLA', m.sla, .1]];
    var acc = 0, floats = [], miss = [];
    W.forEach(function (w) { var c = (w[1] == null ? 0 : w[1]) * w[2]; floats.push([+acc.toFixed(3), +(acc + c).toFixed(3)]); acc += c; if (w[1] == null) miss.push(w[0]); });
    var finalV = m.final == null ? acc : m.final;
    charts.inWFc = new Chart($('inWFc'), {
      type: 'bar',
      data: { labels: ['Produtividade (50%)', 'Qualidade (40%)', 'SLA (10%)', 'Nota final'], datasets: [
        { label: 'Máximo possível', data: [[0, 2.5], [0, 2], [0, .5], [0, 5]], backgroundColor: 'rgba(130,10,209,.07)', borderColor: 'rgba(130,10,209,.25)', borderWidth: 1, borderSkipped: false, grouped: false, order: 2 },
        { label: 'Contribuição', data: [floats[0], floats[1], floats[2], [0, +finalV.toFixed(3)]], backgroundColor: ['#820ad1', '#2563eb', '#16a34a', '#1c0b33'], borderRadius: 6, borderSkipped: false, grouped: false, order: 1 }] },
      options: { responsive: true, maintainAspectRatio: false, scales: { y: { min: 0, max: 5, ticks: { stepSize: 1 }, grid: { color: '#eee9f7' } }, x: { grid: { display: false } } },
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: function (c) { var r = c.raw; if (c.datasetIndex === 0) return 'Máximo possível: ' + (r[1] - r[0]).toFixed(2); return (c.dataIndex < 3 ? 'Adicionou ' : 'Total ') + (r[1] - r[0]).toFixed(2); } } } } }
    });
    var parts = W.map(function (w) { return w[0] + ' ' + f2(w[1] == null ? null : w[1] * w[2]) + ' de ' + (5 * w[2]).toFixed(2); });
    $('inWFnote').innerHTML = 'Contribuição de ' + esc(an.name) + ' em ' + mFull(S.wMonth) + ': ' + parts.join(' · ') + ' = <b>' + f2(finalV) + '</b>.' + (miss.length ? ' <span style="color:#be123c">Sem lançamento: ' + miss.join(', ') + ' (conta como 0 na nota).</span>' : '');
  }

  function box(title, sub, inner) { return '<div class="hv-chartbox" style="margin-bottom:16px"><h3>' + title + '</h3><p>' + sub + '</p>' + inner + '</div>'; }
  function render() {
    var host = $('insightsContent'); if (!host) return;
    destroy();
    var D = collect();
    var sub = $('insightsSub'); if (sub) sub.textContent = 'Ano ' + D.year + ' · leitura dos dados já lançados (nada aqui altera notas)';
    if (!D.idxs.length) { host.innerHTML = '<div class="hv-empty"><h3>Sem dados em ' + D.year + '</h3><p>As análises aparecem assim que houver meses lançados.</p></div>'; return; }
    host.innerHTML =
      box('Onde a produtividade desviou?', 'Mapa de calor: % da meta atingida por fila. Células pontilhadas = sem dados (diferente de "abaixo da meta").', '<div id="inHeat"></div>') +
      box('A queda foi pontual ou recorrente?', 'Média da equipe por pilar, mesmos meses no eixo. Em Qualidade, as barras mostram o total de monitorias.',
        '<div style="display:grid;gap:14px"><div><b style="font-size:12px;color:#820ad1">Produtividade</b><div class="hv-cv" style="height:150px"><canvas id="inLP"></canvas></div></div>' +
        '<div><b style="font-size:12px;color:#2563eb">Qualidade</b><div class="hv-cv" style="height:190px"><canvas id="inLQ"></canvas></div></div>' +
        '<div><b style="font-size:12px;color:#16a34a">SLA</b><div class="hv-cv" style="height:150px"><canvas id="inLS"></canvas></div></div></div>') +
      box('Para onde foi a capacidade?', 'Proporção de horas em Ops × Não-Ops por mês (100% empilhado), com o total de horas no rótulo.', '<div id="inHoursBox"></div>') +
      box('O que puxou a nota final?', 'Cascata: quanto cada pilar somou à nota do mês, contra o máximo possível.', '<div id="inWF"></div>');
    heatmap(D); lines(D); hours(D); waterfall(D);
  }

  function bind() {
    var host = $('insightsContent'); if (!host || S.bound) return; S.bound = true;
    host.addEventListener('click', function (ev) { var b = ev.target.closest('[data-act="view"]'); if (b) { S.view = b.getAttribute('data-v'); render(); } });
    host.addEventListener('change', function (ev) {
      var t = ev.target, a = t.getAttribute && t.getAttribute('data-act'); if (!a) return;
      if (a === 'meta') S.meta = +t.value; else if (a === 'hmMonth') S.hmMonth = +t.value; else if (a === 'who') { S.who = t.value; S.wMonth = null; } else if (a === 'wMonth') S.wMonth = +t.value;
      render();
    });
  }
  window.renderInsights = function () { try { bind(); render(); } catch (e) { console.warn('renderInsights:', e); } };

  function isCoord() { try { var s = getSession(); return !!(s && isCoordinator(s.email)); } catch (e) { return false; } }
  function inject() {
    var nav = document.querySelector('.sidebar nav');
    if (nav && !$('navInsights')) {
      var a = document.createElement('a'); a.className = 'nav-item'; a.id = 'navInsights'; a.setAttribute('data-tab', 'insights');
      a.textContent = '🔬  Análises'; a.onclick = function () { showTab('insights'); };
      var home = $('navHome'); nav.insertBefore(a, home ? home.nextSibling : nav.querySelector('.nav-item'));
    }
    var res = $('tab-resumo');
    if (res && !$('tab-insights')) {
      var t = document.createElement('div'); t.className = 'tab-content'; t.id = 'tab-insights';
      t.innerHTML = '<div class="page-header"><h2>Análises</h2><p id="insightsSub"></p></div><div id="insightsContent"></div>';
      res.parentNode.insertBefore(t, res);
    }
  }
  function sync() { inject(); var n = $('navInsights'); if (n) n.style.display = isCoord() ? '' : 'none'; var t = $('tab-insights'); if (t && t.classList.contains('active')) renderInsights(); }

  (function install() {
    inject();
    var rd = window.renderDashboard;
    if (typeof rd === 'function' && !rd.__ins) { var w = function () { var r = rd.apply(this, arguments); try { sync(); } catch (e) { } return r; }; w.__ins = true; w.__kyc27 = rd.__kyc27; window.renderDashboard = w; }
    var st = window.showTab;
    if (typeof st === 'function' && !st.__ins) { var w2 = function (tab) { if (tab === 'insights' && !isCoord()) tab = 'resumo'; var r = st.call(this, tab); if (tab === 'insights') renderInsights(); return r; }; w2.__ins = true; w2.__kyc27 = st.__kyc27; window.showTab = w2; }
    sync();
  })();
})();
