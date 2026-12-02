/* share-extra.js — blocos extras da página do analista:
   1) Ops vs Não-Ops por mês (100% empilhado) + melhor/pior mês
   2) Jobs por mês e por fila
   3) Melhor fila x fila a melhorar (% da meta = início de High)
   Plugado por share.js via window.__shareExtra (payload, html, css, runtime). */
(function () {
  'use strict';
  var META_LEVEL = 1; // início de High

  function num(v) { return (v == null || v === '' || isNaN(v)) ? null : Number(v); }
  function monthIdx(mes) { return MONTH_ORDER.indexOf(String(mes).trim().split(/\s+/)[0].toUpperCase()); }
  function cap(s) { return s.charAt(0) + s.slice(1).toLowerCase(); }
  function slotOf(fila) {
    var s = null; try { s = resolveSlot(fila); } catch (e) { }
    if (s && QUEUE_THRESHOLDS[s]) return s;
    return Object.keys(QUEUE_THRESHOLDS).filter(function (k) { return QUEUE_THRESHOLDS[k].name === fila; })[0] || null;
  }
  function inYear(mes, y) { var yy = window.yearOfMes(mes); return (yy == null ? 2026 : yy) === y; }

  function payload(key, year) {
    var u = (getUsers()[key] || {}), d = u.data || {};
    var ops = [], q = [];
    var o = null; try { o = getOpsNopsData(key); } catch (e) { }
    if (o && o.months) {
      Object.keys(o.months).forEach(function (mes) {
        if (!inYear(mes, year)) return; var i = monthIdx(mes); if (i < 0) return;
        var m = o.months[mes], a = +m.ops || 0, b = +m.nops || 0; if (a + b <= 0) return;
        ops.push({ i: i, label: cap(MONTH_ORDER[i]).slice(0, 3), full: cap(MONTH_ORDER[i]), ops: +a.toFixed(1), nops: +b.toFixed(1) });
      });
      ops.sort(function (x, y) { return x.i - y.i; });
    }
    Object.keys(d.productivity || {}).forEach(function (mes) {
      if (!inYear(mes, year)) return; var i = monthIdx(mes); if (i < 0) return;
      var bag = {};
      ((d.productivity[mes] || {}).queues || []).forEach(function (r) {
        var slot = slotOf(r.fila), jobs = num(r.jobs), h = num(r.horas); if (!slot || !jobs || !h) return;
        var b = bag[slot] = bag[slot] || { jobs: 0, h: 0 }; b.jobs += jobs; b.h += h;
      });
      var list = Object.keys(bag).map(function (s) {
        var t = QUEUE_THRESHOLDS[s], meta = t.levels[META_LEVEL], rate = bag[s].jobs / bag[s].h;
        return { n: t.name, g: t.group, jobs: Math.round(bag[s].jobs), h: +bag[s].h.toFixed(1), rate: +rate.toFixed(2), meta: meta, pct: meta ? +(rate / meta).toFixed(3) : null, s: s };
      });
      if (list.length) q.push({ i: i, label: cap(MONTH_ORDER[i]).slice(0, 3), full: cap(MONTH_ORDER[i]), list: list });
    });
    q.sort(function (x, y) { return x.i - y.i; });
    if (!ops.length && !q.length) return null;
    return { ops: ops, q: q };
  }

  var HTML =
    '<div class="card x-card" id="xOps" style="display:none"><h2>Ops vs Não-Ops</h2><div id="xOpsIns" class="x-ins"></div><div id="xOpsChart"></div></div>' +
    '<div class="card x-card" id="xQ" style="display:none"><h2>Jobs e filas</h2><div id="xQMonths"></div><div id="xJobs"></div><div id="xBestWorst"></div><div id="xRank"></div>' +
    '<p class="x-note">% da meta = jobs/hora realizado ÷ meta da fila (início de High). Filas com metas diferentes ficam comparáveis.</p></div>';

  var CSS =
    '.x-ins{display:flex;gap:10px;flex-wrap:wrap;margin-bottom:12px}.x-pill{background:#faf8fe;border-radius:12px;padding:9px 13px;font-size:13px}.x-pill.good{background:#ecfdf3;color:#166534}.x-pill.bad{background:#fff1f2;color:#9f1239}' +
    '.x-note{font-size:11px;color:#8b84a0;margin-top:12px}.x-row{display:grid;grid-template-columns:minmax(110px,170px) 1fr 70px;gap:10px;align-items:center;margin:7px 0;font-size:12px}.x-row .nm{font-weight:700;color:#4b4560}' +
    '.x-track{position:relative;height:12px;background:#eee9f7;border-radius:99px;overflow:visible}.x-track i{display:block;height:100%;border-radius:99px}.x-track u{position:absolute;top:-3px;bottom:-3px;width:2px;background:#1c0b33;opacity:.55}' +
    '.x-row .v{text-align:right;font-weight:800}.x-tag{display:inline-block;font-size:9px;font-weight:800;padding:1px 6px;border-radius:5px;margin-right:6px;background:#dbeafe;color:#1d4ed8}.x-tag.seg{background:#fce7f3;color:#9d174d}' +
    '.x-sub{font-size:11px;font-weight:800;color:#6f6a7d;text-transform:uppercase;letter-spacing:.5px;margin:16px 0 6px}#xQMonths{display:flex;gap:7px;flex-wrap:wrap;margin-bottom:10px}';

  function runtime() {
    var X = (window.__DATA || {}).extra; if (!X) return;
    var $ = function (id) { return document.getElementById(id); };
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function fmt(n) { return Math.round(n).toLocaleString('pt-BR'); }
    function col(p) { return p == null ? '#c9c3d8' : p < .7 ? '#ef4444' : p < .9 ? '#f59e0b' : p < 1 ? '#84cc16' : '#16a34a'; }

    function opsBlock() {
      var O = X.ops || []; if (!O.length) return;
      $('xOps').style.display = '';
      var rows = O.map(function (m) { var t = m.ops + m.nops; return { m: m, t: t, p: t ? m.ops / t * 100 : 0 }; });
      var pills = '';
      if (rows.length >= 2) {
        var b = rows.reduce(function (a, r) { return r.p > a.p ? r : a; }), w = rows.reduce(function (a, r) { return r.p < a.p ? r : a; });
        if (b !== w) pills = '<div class="x-pill good">🏆 <b>Melhor mês:</b> ' + esc(b.m.full) + ' — ' + b.p.toFixed(0) + '% em Ops</div><div class="x-pill bad">⚠️ <b>Pior mês:</b> ' + esc(w.m.full) + ' — ' + w.p.toFixed(0) + '% em Ops</div>';
      }
      var tot = rows.reduce(function (s, r) { return s + r.t; }, 0), to = rows.reduce(function (s, r) { return s + r.m.ops; }, 0);
      pills += '<div class="x-pill">⏱ <b>No período:</b> ' + (tot ? (to / tot * 100).toFixed(0) : 0) + '% Ops · ' + fmt(tot) + ' h</div>';
      $('xOpsIns').innerHTML = pills;
      var W = 720, H = 240, l = 34, r = 10, t = 12, bt = 44, n = rows.length, bw = Math.min(56, (W - l - r) / n * .62);
      var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" aria-label="Ops vs Não-Ops">';
      [0, 25, 50, 75, 100].forEach(function (g) { var y = t + (1 - g / 100) * (H - t - bt); s += '<line x1="' + l + '" x2="' + (W - r) + '" y1="' + y + '" y2="' + y + '" stroke="#ece7f6"/><text x="' + (l - 6) + '" y="' + (y + 4) + '" text-anchor="end" font-size="10" fill="#8b84a0">' + g + '%</text>'; });
      rows.forEach(function (o, k) {
        var cx = l + (k + .5) * ((W - l - r) / n), hh = H - t - bt, ho = hh * o.p / 100, x = cx - bw / 2;
        s += '<rect x="' + x + '" y="' + (t + hh - ho) + '" width="' + bw + '" height="' + ho + '" rx="5" fill="#820ad1"/><rect x="' + x + '" y="' + t + '" width="' + bw + '" height="' + (hh - ho) + '" rx="5" fill="#d8b4fe"/>';
        s += '<text x="' + cx + '" y="' + (t + hh - ho / 2 + 4) + '" text-anchor="middle" font-size="11" font-weight="800" fill="#fff">' + o.p.toFixed(0) + '%</text>';
        s += '<text x="' + cx + '" y="' + (H - 24) + '" text-anchor="middle" font-size="11" font-weight="700" fill="#4b4560">' + esc(o.m.label) + '</text><text x="' + cx + '" y="' + (H - 10) + '" text-anchor="middle" font-size="10" fill="#8b84a0">' + fmt(o.t) + ' h</text>';
      });
      s += '</svg><div style="display:flex;gap:14px;font-size:11px;color:#6f6a7d;margin-top:4px"><span><i style="display:inline-block;width:10px;height:10px;border-radius:3px;background:#820ad1;margin-right:5px"></i>Ops</span><span><i style="display:inline-block;width:10px;height:10px;border-radius:3px;background:#d8b4fe;margin-right:5px"></i>Não-Ops</span></div>';
      $('xOpsChart').innerHTML = s;
    }

    var Q = X.q || [], selQ = Q.length ? Q.length - 1 : -1;
    function aggAll() {
      var bag = {};
      Q.forEach(function (m) { m.list.forEach(function (f) { var b = bag[f.s] = bag[f.s] || { n: f.n, g: f.g, jobs: 0, h: 0, meta: f.meta }; b.jobs += f.jobs; b.h += f.h; }); });
      return Object.keys(bag).map(function (k) { var b = bag[k], rate = b.h ? b.jobs / b.h : 0; return { n: b.n, g: b.g, jobs: b.jobs, h: +b.h.toFixed(1), rate: +rate.toFixed(2), meta: b.meta, pct: b.meta ? rate / b.meta : null }; });
    }
    function jobsChart() {
      var W = 720, H = 190, l = 10, r = 10, t = 22, bt = 32, n = Q.length;
      var tots = Q.map(function (m) { return m.list.reduce(function (s, f) { return s + f.jobs; }, 0); }), mx = Math.max.apply(null, tots) || 1, bw = Math.min(64, (W - l - r) / n * .6);
      var s = '<div class="x-sub">Jobs concluídos por mês</div><svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" aria-label="Jobs por mês">';
      Q.forEach(function (m, k) {
        var cx = l + (k + .5) * ((W - l - r) / n), hh = H - t - bt, h = hh * tots[k] / mx, on = k === selQ;
        s += '<rect data-qm="' + k + '" x="' + (cx - bw / 2) + '" y="' + (t + hh - h) + '" width="' + bw + '" height="' + h + '" rx="6" fill="' + (on ? '#820ad1' : '#d8b4fe') + '" style="cursor:pointer"/>';
        s += '<text x="' + cx + '" y="' + (t + hh - h - 6) + '" text-anchor="middle" font-size="12" font-weight="800" fill="#1c0b33">' + fmt(tots[k]) + '</text><text x="' + cx + '" y="' + (H - 12) + '" text-anchor="middle" font-size="11" font-weight="' + (on ? 800 : 600) + '" fill="' + (on ? '#820ad1' : '#8b84a0') + '">' + esc(m.label) + '</text>';
      });
      return s + '</svg>';
    }
    function ranking(list, title) {
      var arr = list.slice().sort(function (a, b) { return (b.pct == null ? -1 : b.pct) - (a.pct == null ? -1 : a.pct); });
      var out = '';
      if (arr.length >= 2 && arr[0].pct != null) {
        var best = arr[0], worst = arr[arr.length - 1];
        out += '<div class="x-ins" style="margin-top:14px"><div class="x-pill good">🏆 <b>Melhor fila:</b> ' + esc(best.n) + ' — ' + Math.round(best.pct * 100) + '% da meta (' + fmt(best.jobs) + ' jobs)</div>' +
          '<div class="x-pill bad">🎯 <b>Fila a melhorar:</b> ' + esc(worst.n) + ' — ' + Math.round(worst.pct * 100) + '% da meta (' + fmt(worst.jobs) + ' jobs)</div></div>';
      }
      out += '<div class="x-sub">' + esc(title) + '</div>';
      var mx = Math.max.apply(null, arr.map(function (f) { return f.pct || 0; }).concat([1.2]));
      arr.forEach(function (f) {
        var p = f.pct, w = p == null ? 0 : Math.min(100, p / mx * 100), mk = 1 / mx * 100;
        out += '<div class="x-row"><div class="nm"><span class="x-tag' + (f.g === 'BAU' ? '' : ' seg') + '">' + esc(f.g) + '</span>' + esc(f.n) + '</div>' +
          '<div class="x-track"><i style="width:' + w + '%;background:' + col(p) + '"></i><u style="left:' + mk + '%"></u></div>' +
          '<div class="v" title="' + f.rate + ' jobs/h · meta ' + f.meta + '">' + (p == null ? '–' : Math.round(p * 100) + '%') + '<div style="font-size:10px;color:#8b84a0;font-weight:600">' + fmt(f.jobs) + ' jobs</div></div></div>';
      });
      return out;
    }
    function qBlock() {
      if (!Q.length) return;
      $('xQ').style.display = '';
      var chips = Q.map(function (m, k) { return '<button class="mt' + (k === selQ ? ' on' : '') + '" data-qm="' + k + '">' + esc(m.label) + '</button>'; }).join('') +
        (Q.length > 1 ? '<button class="mt' + (selQ === -2 ? ' on' : '') + '" data-qm="-2">Ano todo</button>' : '');
      $('xQMonths').innerHTML = chips;
      $('xJobs').innerHTML = jobsChart();
      var list = selQ === -2 ? aggAll() : Q[selQ].list, title = selQ === -2 ? 'Filas — acumulado do ano (% da meta)' : 'Filas em ' + Q[selQ].full + ' (% da meta; a barra preta = 100%)';
      $('xBestWorst').innerHTML = ''; $('xRank').innerHTML = ranking(list, title);
    }
    document.body.addEventListener('click', function (ev) {
      var t = ev.target.closest('[data-qm]'); if (!t) return;
      selQ = +t.getAttribute('data-qm'); qBlock();
    });
    opsBlock(); qBlock();
  }

  window.__shareExtra = { payload: payload, html: HTML, css: CSS, runtime: runtime };
})();
