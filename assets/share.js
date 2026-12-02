/* ═══════════════════════════════════════════════════════════
   share.js — página de performance por analista (HTML único e autônomo).
   - Sem internet, sem bibliotecas, sem login: gráficos em SVG inline.
   - Contém SOMENTE os dados do analista (mais, se você marcar, a média
     agregada da equipe, exibida apenas em meses com 3+ analistas).
   - Pode ser enviada por e-mail/Slack ou aberta em uma 1:1.
   Depende de globais do index.html: getUsers, activeAnalysts, MONTH_ORDER,
   statusFromFinal, calcFinalScore, showToast + activeYear().
   ═══════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  function num(v) { return (v == null || v === '' || isNaN(v)) ? null : Number(v); }
  function monthIdx(mes) { return MONTH_ORDER.indexOf(String(mes).trim().split(/\s+/)[0].toUpperCase()); }
  function cap(s) { return s.charAt(0) + s.slice(1).toLowerCase(); }
  function slug(s) { return String(s || 'analista').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, ''); }
  function tenureText(str, suffix) {
    var p = String(str || '').split('/'); if (p.length !== 3) return '';
    var d = new Date(+p[2], +p[1] - 1, +p[0]), n = new Date();
    var m = (n.getFullYear() - d.getFullYear()) * 12 + (n.getMonth() - d.getMonth()); if (n.getDate() < d.getDate()) m--;
    if (isNaN(m) || m < 0) return '';
    var y = Math.floor(m / 12), r = m % 12, out = [];
    if (y) out.push(y + (y === 1 ? ' ano' : ' anos')); if (r || !y) out.push(r + (r === 1 ? ' mês' : ' meses'));
    return out.join(' e ') + ' ' + suffix;
  }

  /* ── Monta o payload de um analista ── */
  function buildPayload(email, opts) {
    var year = window.activeYear(), users = getUsers(), key = String(email).toLowerCase();
    var u = users[key] || {}, d = u.data;
    if (!d) return null;
    function monthsOf(data) {
      var out = {};
      (data.monthly || []).forEach(function (m) {
        var yy = window.yearOfMes(m.mes);
        if ((yy == null ? 2026 : yy) !== year) return;
        var i = monthIdx(m.mes); if (i < 0) return;
        var p = num(m.produtividade), q = num(m.qualidade), s = num(m.sla), f = num(m.final);
        if (f == null) { var c = calcFinalScore(p, q, s); f = c == null ? null : c; }
        if (p == null && q == null && s == null && f == null) return;
        out[i] = { i: i, label: cap(MONTH_ORDER[i]).slice(0, 3), full: cap(MONTH_ORDER[i]), prod: p, qual: q, sla: s, final: f, status: f != null ? statusFromFinal(f) : null };
      });
      return out;
    }
    var mine = monthsOf(d), idxs = Object.keys(mine).map(Number).sort(function (a, b) { return a - b; });
    if (!idxs.length) return null;
    var team = null;
    if (opts.includeTeam) {
      team = {};
      idxs.forEach(function (i) {
        var vals = [];
        activeAnalysts().forEach(function (a) {
          var du = users[a.email.toLowerCase()]; if (!du || !du.data) return;
          var mm = monthsOf(du.data)[i]; if (mm && mm.final != null) vals.push(mm.final);
        });
        team[i] = vals.length >= 3 ? +(vals.reduce(function (s, v) { return s + v; }, 0) / vals.length).toFixed(3) : null;
      });
    }
    var now = new Date();
    return {
      name: u.predefinedName || d.analystName || key.split('@')[0],
      cargo: u.cargo || d.cargo || 'Analista', year: year,
      generatedAt: now.toLocaleDateString('pt-BR'),
      admissao: tenureText(u.admissao || d.admissao, 'de casa'),
      aml: tenureText(u.entradaAml || d.entradaAml, 'em AML'),
      goal: opts.goal != null ? opts.goal : null,
      message: opts.message || '',
      months: idxs.map(function (i) { return mine[i]; }),
      team: team ? idxs.map(function (i) { return team[i]; }) : null,
      extra: (window.__shareExtra ? window.__shareExtra.payload(key, year) : null)
    };
  }

  /* ── Código que roda DENTRO da página gerada (serializado com toString) ── */
  function pageRuntime() {
    var D = window.__DATA, $ = function (id) { return document.getElementById(id); };
    var COL = { final: '#820ad1', prod: '#c026d3', qual: '#2563eb', sla: '#16a34a', team: '#6b7280', goal: '#f59e0b' };
    var NAMES = { final: 'Nota final', prod: 'Produtividade', qual: 'Qualidade', sla: 'SLA', team: 'Média da equipe' };
    var LV = { LOW: '#dc2626', MEDIUM: '#d97706', HIGH: '#16a34a', TOP: '#1d4ed8', EXCELLENCE: '#7c3aed' };
    var on = { final: true, prod: false, qual: false, sla: false, team: !!D.team };
    var M = D.months, n = M.length;
    var sel = (function () { for (var k = n - 1; k >= 0; k--) if (M[k].final != null) return k; return n - 1; })();
    function f2(v) { return v == null ? '–' : Number(v).toFixed(2); }
    function lvl(s) { return s ? s.split(' ')[0] : ''; }
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function val(k, j) { return k === 'team' ? (D.team ? D.team[j] : null) : M[j][k]; }

    function head() {
      var chips = [];
      if (D.admissao) chips.push(D.admissao); if (D.aml) chips.push(D.aml);
      $('hdr').innerHTML = '<div class="eyebrow">Performance ' + D.year + '</div><h1>' + esc(D.name) + '</h1><div class="sub">' + esc(D.cargo) + '</div>' +
        (chips.length ? '<div class="chips">' + chips.map(function (c) { return '<span>' + esc(c) + '</span>'; }).join('') + '</div>' : '');
    }
    function bar(label, v, color) {
      var w = v == null ? 0 : Math.max(0, Math.min(5, v)) / 5 * 100;
      return '<div class="pil"><div class="pt"><span>' + label + '</span><b>' + f2(v) + '</b></div><div class="bar"><i style="width:' + w + '%;background:' + color + '"></i></div></div>';
    }
    function kpi() {
      var m = M[sel], prev = null;
      for (var k = sel - 1; k >= 0; k--) if (M[k].final != null) { prev = M[k]; break; }
      var dl = (m.final != null && prev) ? m.final - prev.final : null;
      var dtxt = dl == null ? '' : '<span class="dl ' + (dl > 0.004 ? 'up' : dl < -0.004 ? 'down' : '') + '">' + (dl > 0.004 ? '▲ +' : dl < -0.004 ? '▼ ' : '● ') + dl.toFixed(2) + ' vs. ' + esc(prev.full) + '</span>';
      var pills = '';
      if (D.goal != null && m.final != null) {
        var gap = D.goal - m.final;
        pills = '<div class="goal">' + (gap <= 0 ? '🎯 Meta de ' + f2(D.goal) + ' atingida' : '🎯 Faltam ' + gap.toFixed(2) + ' para a meta de ' + f2(D.goal)) + '</div>';
      }
      $('kpi').innerHTML = '<div class="big"><div class="lab">' + esc(m.full) + ' · nota final</div><div class="num">' + f2(m.final) + '</div>' +
        (m.status ? '<span class="badge" style="background:' + LV[lvl(m.status)] + '1a;color:' + LV[lvl(m.status)] + '">' + esc(m.status) + '</span>' : '') + dtxt + pills + '</div>' +
        '<div class="pils">' + bar('Produtividade <small>(50%)</small>', m.prod, COL.prod) + bar('Qualidade <small>(40%)</small>', m.qual, COL.qual) + bar('SLA <small>(10%)</small>', m.sla, COL.sla) + '</div>';
    }
    function months() {
      $('months').innerHTML = M.map(function (m, j) { return '<button class="mt' + (j === sel ? ' on' : '') + '" data-j="' + j + '">' + m.label + '</button>'; }).join('');
    }
    function toggles() {
      var ks = ['final', 'prod', 'qual', 'sla'].concat(D.team ? ['team'] : []);
      $('tg').innerHTML = ks.map(function (k) { return '<button class="tg' + (on[k] ? ' on' : '') + '" data-k="' + k + '" style="--c:' + COL[k] + '"><i></i>' + NAMES[k] + '</button>'; }).join('');
    }
    var G = { W: 720, H: 300, l: 38, r: 14, t: 14, b: 32 };
    function X(j) { return n === 1 ? (G.l + G.W - G.r) / 2 : G.l + j * ((G.W - G.l - G.r) / (n - 1)); }
    function Y(v) { return G.t + (1 - Math.max(0, Math.min(5, v)) / 5) * (G.H - G.t - G.b); }
    var animNext = true;
    function chart() {
      var anim = animNext; animNext = false;
      var s = '<svg viewBox="0 0 ' + G.W + ' ' + G.H + '" width="100%" role="img" aria-label="Evolução mensal"><defs><linearGradient id="gF" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#820ad1" stop-opacity=".30"/><stop offset="1" stop-color="#820ad1" stop-opacity="0"/></linearGradient></defs>';
      for (var g = 0; g <= 5; g++) s += '<line x1="' + G.l + '" x2="' + (G.W - G.r) + '" y1="' + Y(g) + '" y2="' + Y(g) + '" stroke="#ece7f6"/><text x="' + (G.l - 8) + '" y="' + (Y(g) + 4) + '" text-anchor="end" font-size="11" fill="#8b84a0">' + g + '</text>';
      if (D.goal != null) s += '<line x1="' + G.l + '" x2="' + (G.W - G.r) + '" y1="' + Y(D.goal) + '" y2="' + Y(D.goal) + '" stroke="' + COL.goal + '" stroke-dasharray="6 5" stroke-width="1.6"/><text x="' + (G.W - G.r) + '" y="' + (Y(D.goal) - 5) + '" text-anchor="end" font-size="11" fill="#b45309">meta ' + f2(D.goal) + '</text>';
      M.forEach(function (m, j) { s += '<text x="' + X(j) + '" y="' + (G.H - 10) + '" text-anchor="middle" font-size="11" fill="' + (j === sel ? '#820ad1' : '#8b84a0') + '" font-weight="' + (j === sel ? 800 : 500) + '">' + m.label + '</text>'; });
      s += '<line id="selLine" x1="' + X(sel) + '" x2="' + X(sel) + '" y1="' + G.t + '" y2="' + (G.H - G.b) + '" stroke="#820ad1" stroke-opacity=".25" stroke-width="2"/>';
      s += '<line id="hvLine" x1="0" x2="0" y1="' + G.t + '" y2="' + (G.H - G.b) + '" stroke="#820ad1" stroke-width="1.5" stroke-dasharray="4 4" opacity="0"/>';
      if (on.final) {
        var fp = []; M.forEach(function (m, j) { if (m.final != null) fp.push(j); });
        if (fp.length >= 2) {
          var ar = 'M' + X(fp[0]).toFixed(1) + ' ' + (G.H - G.b);
          fp.forEach(function (j) { ar += 'L' + X(j).toFixed(1) + ' ' + Y(M[j].final).toFixed(1); });
          ar += 'L' + X(fp[fp.length - 1]).toFixed(1) + ' ' + (G.H - G.b) + 'Z';
          s += '<path d="' + ar + '" fill="url(#gF)" class="' + (anim ? 'x-fade' : '') + '" style="animation-delay:.7s"/>';
        }
        if (M[sel].final != null) s += '<circle cx="' + X(sel) + '" cy="' + Y(M[sel].final) + '" r="11" fill="#820ad1" opacity=".16"/>';
      }
      ['sla', 'qual', 'prod', 'team', 'final'].forEach(function (k) {
        if (!on[k]) return;
        var d = '', pts = [];
        M.forEach(function (m, j) { var v = val(k, j); if (v == null) return; d += (d ? 'L' : 'M') + X(j).toFixed(1) + ' ' + Y(v).toFixed(1); pts.push([j, v]); });
        if (!pts.length) return;
        s += '<path d="' + d + '" fill="none" stroke="' + COL[k] + '" stroke-width="' + (k === 'final' ? 3.4 : 2) + '" stroke-linecap="round" stroke-linejoin="round"' + (k === 'team' ? ' stroke-dasharray="5 5"' : ' pathLength="1"') + (anim && k !== 'team' ? ' class="x-draw"' : '') + '/>';
        pts.forEach(function (p, q) {
          s += '<circle class="pt' + (anim ? ' x-pop' : '') + '" data-j="' + p[0] + '" cx="' + X(p[0]) + '" cy="' + Y(p[1]) + '" r="' + (k === 'final' ? 4.8 : 3.4) + '" fill="#fff" stroke="' + COL[k] + '" stroke-width="2.4" style="animation-delay:' + (0.45 + q * 0.08).toFixed(2) + 's"/>';
          if (k === 'final') s += '<text class="' + (anim ? 'x-fade' : '') + '" x="' + X(p[0]) + '" y="' + (Y(p[1]) - 12) + '" text-anchor="middle" font-size="11" font-weight="800" fill="#820ad1" style="animation-delay:' + (0.7 + q * 0.08).toFixed(2) + 's">' + f2(p[1]) + '</text>';
        });
      });
      s += '<rect id="hit" x="0" y="0" width="' + G.W + '" height="' + G.H + '" fill="transparent"/></svg>';
      $('chart').innerHTML = s;
      var hit = $('hit'), tip = $('tip'), hv = $('hvLine'), dots = $('chart').querySelectorAll('.pt');
      function nearest(ev) {
        var r = $('chart').getBoundingClientRect(), cx = (ev.touches ? ev.touches[0].clientX : ev.clientX) - r.left;
        var u = cx / r.width * G.W, best = 0, bd = 1e9;
        M.forEach(function (m, j) { var dd = Math.abs(X(j) - u); if (dd < bd) { bd = dd; best = j; } });
        return { j: best, r: r };
      }
      function show(ev) {
        var o = nearest(ev), m = M[o.j];
        var rows = ['final', 'prod', 'qual', 'sla'].concat(D.team ? ['team'] : []).filter(function (k) { return on[k]; })
          .map(function (k) {
            var v = val(k, o.j), pv = o.j > 0 ? val(k, o.j - 1) : null, dl = '';
            if (v != null && pv != null) { var df = v - pv; dl = ' <em class="' + (df > 0.004 ? 'u' : df < -0.004 ? 'd' : '') + '">' + (df > 0.004 ? '▲' : df < -0.004 ? '▼' : '●') + Math.abs(df).toFixed(2) + '</em>'; }
            return '<div><i style="background:' + COL[k] + '"></i>' + NAMES[k] + ' <b>' + f2(v) + dl + '</b></div>';
          }).join('');
        tip.innerHTML = '<strong>' + esc(m.full) + '</strong>' + rows + (m.status ? '<div class="ts">' + esc(m.status) + '</div>' : '');
        tip.style.display = 'block';
        var x = X(o.j) / G.W * o.r.width; tip.style.left = Math.min(Math.max(x - 80, 4), o.r.width - 170) + 'px';
        hv.setAttribute('x1', X(o.j)); hv.setAttribute('x2', X(o.j)); hv.setAttribute('opacity', '1');
        for (var q = 0; q < dots.length; q++) dots[q].classList.toggle('hot', +dots[q].getAttribute('data-j') === o.j);
      }
      function hide() {
        tip.style.display = 'none'; hv.setAttribute('opacity', '0');
        for (var q = 0; q < dots.length; q++) dots[q].classList.remove('hot');
      }
      hit.addEventListener('mousemove', show); hit.addEventListener('touchstart', show, { passive: true });
      hit.addEventListener('mouseleave', hide);
      hit.addEventListener('click', function (ev) { sel = nearest(ev).j; redraw(); });
    }
    function insights() {
      var out = [], withF = M.filter(function (m) { return m.final != null; });
      if (withF.length) {
        var best = withF.reduce(function (a, b) { return b.final > a.final ? b : a; });
        out.push('🏆 <b>Melhor mês:</b> ' + esc(best.full) + ' (' + f2(best.final) + ')');
      }
      if (withF.length >= 2) {
        var a = withF[0], b = withF[withF.length - 1], dd = b.final - a.final;
        out.push((dd >= 0 ? '📈' : '📉') + ' <b>Evolução no ano:</b> ' + (dd >= 0 ? '+' : '') + dd.toFixed(2) + ' (de ' + esc(a.full) + ' para ' + esc(b.full) + ')');
      }
      var m = M[sel], ps = [['Produtividade', m.prod], ['Qualidade', m.qual], ['SLA', m.sla]].filter(function (p) { return p[1] != null; });
      if (ps.length >= 2) {
        var hi = ps.reduce(function (x, y) { return y[1] > x[1] ? y : x; }), lo = ps.reduce(function (x, y) { return y[1] < x[1] ? y : x; });
        if (hi[1] !== lo[1]) { out.push('💪 <b>Ponto forte em ' + esc(m.full) + ':</b> ' + hi[0] + ' (' + f2(hi[1]) + ')'); out.push('🎯 <b>Maior oportunidade:</b> ' + lo[0] + ' (' + f2(lo[1]) + ')'); }
      }
      var top = withF.filter(function (x) { var l = lvl(x.status); return l === 'TOP' || l === 'EXCELLENCE'; }).length;
      if (withF.length) out.push('⭐ <b>Meses em Top/Excellence:</b> ' + top + ' de ' + withF.length);
      $('ins').innerHTML = out.map(function (x) { return '<li>' + x + '</li>'; }).join('');
    }
    function table() {
      $('tbl').innerHTML = '<table><thead><tr><th>Mês</th><th>Prod.</th><th>Qual.</th><th>SLA</th><th>Final</th><th>Nível</th></tr></thead><tbody>' +
        M.map(function (m, j) {
          return '<tr class="' + (j === sel ? 'cur' : '') + '" data-j="' + j + '"><td>' + esc(m.full) + '</td><td>' + f2(m.prod) + '</td><td>' + f2(m.qual) + '</td><td>' + f2(m.sla) + '</td><td><b>' + f2(m.final) + '</b></td><td>' +
            (m.status ? '<span class="badge" style="background:' + LV[lvl(m.status)] + '1a;color:' + LV[lvl(m.status)] + '">' + lvl(m.status) + '</span>' : '–') + '</td></tr>';
        }).join('') + '</tbody></table>';
    }
    function redraw() { kpi(); months(); toggles(); chart(); insights(); table(); }
    head();
    if (D.message) { $('msg').style.display = 'block'; $('msg').innerHTML = '<div class="mh">Recado do coordenador</div>'; var p = document.createElement('div'); p.textContent = D.message; $('msg').appendChild(p); }
    $('gen').textContent = 'Gerado em ' + D.generatedAt + ' · dados até ' + M[n - 1].full + ' de ' + D.year;
    document.body.addEventListener('click', function (ev) {
      var t = ev.target.closest('[data-j],[data-k]'); if (!t) return;
      if (t.hasAttribute('data-j')) { sel = +t.getAttribute('data-j'); redraw(); }
      else { var k = t.getAttribute('data-k'); on[k] = !on[k]; animNext = true; toggles(); chart(); }
    });
    redraw();
  }

  var PAGE_CSS =
    '*{box-sizing:border-box;margin:0;padding:0}body{font-family:Inter,"Segoe UI",-apple-system,Roboto,sans-serif;background:#f6f4fb;color:#1c0b33;-webkit-font-smoothing:antialiased;line-height:1.45}' +
    '.wrap{max-width:900px;margin:0 auto;padding:18px 16px 40px}#hdr{background:linear-gradient(135deg,#2a0f4d,#820ad1);color:#fff;border-radius:22px;padding:28px 26px;box-shadow:0 18px 40px -18px rgba(130,10,209,.7)}' +
    '.eyebrow{font-size:11px;font-weight:800;letter-spacing:1.4px;text-transform:uppercase;opacity:.75}h1{font-size:30px;letter-spacing:-.02em;margin-top:6px}.sub{opacity:.85;font-size:14px;margin-top:2px}.chips{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px}.chips span{background:rgba(255,255,255,.16);border-radius:99px;padding:5px 12px;font-size:12px;font-weight:700}' +
    '.card{background:#fff;border:1px solid #e9e2f5;border-radius:18px;padding:20px;margin-top:16px;box-shadow:0 1px 2px rgba(28,11,51,.04),0 10px 28px -16px rgba(28,11,51,.16)}.card h2{font-size:15px;font-weight:800;margin-bottom:12px}' +
    '#msg{display:none;border-left:4px solid #820ad1;white-space:pre-wrap;font-size:14px}#msg .mh{font-size:11px;font-weight:800;color:#820ad1;text-transform:uppercase;letter-spacing:.6px;margin-bottom:6px}' +
    '#kpi{display:grid;grid-template-columns:1fr 1.2fr;gap:22px;align-items:center}@media(max-width:640px){#kpi{grid-template-columns:1fr}h1{font-size:25px}}' +
    '.lab{font-size:11px;font-weight:800;color:#6f6a7d;text-transform:uppercase;letter-spacing:.6px}.num{font-size:60px;font-weight:800;letter-spacing:-.04em;color:#820ad1;line-height:1.05;margin:4px 0 8px}' +
    '.badge{display:inline-block;padding:4px 12px;border-radius:99px;font-size:11px;font-weight:800;letter-spacing:.02em}.dl{display:block;font-size:12px;font-weight:800;color:#6f6a7d;margin-top:8px}.dl.up{color:#15803d}.dl.down{color:#dc2626}.goal{margin-top:10px;font-size:13px;font-weight:700;color:#92400e;background:#fff7e0;border-radius:10px;padding:8px 12px;display:inline-block}' +
    '.pil{margin-bottom:14px}.pt{display:flex;justify-content:space-between;font-size:12px;font-weight:700;color:#4b4560;margin-bottom:5px}.pt small{color:#9a94ad;font-weight:600}.bar{height:9px;background:#eee9f7;border-radius:99px;overflow:hidden}.bar i{display:block;height:100%;border-radius:99px;transition:width .5s}' +
    '#months,#tg{display:flex;gap:7px;flex-wrap:wrap}.mt,.tg{border:1.5px solid #e9e2f5;background:#fff;border-radius:99px;padding:6px 13px;font-size:12px;font-weight:800;cursor:pointer;color:#6f6a7d;font-family:inherit}.mt.on{background:#820ad1;color:#fff;border-color:#820ad1}' +
    '.tg i{display:inline-block;width:9px;height:9px;border-radius:50%;background:var(--c);margin-right:6px;opacity:.35}.tg.on{color:#1c0b33;border-color:var(--c)}.tg.on i{opacity:1}' +
    '#chartBox{position:relative;margin-top:12px}#tip{display:none;position:absolute;top:6px;background:#1c0b33;color:#fff;border-radius:12px;padding:10px 12px;font-size:12px;pointer-events:none;min-width:140px;box-shadow:0 10px 24px -8px rgba(0,0,0,.5)}#tip strong{display:block;margin-bottom:4px}#tip i{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px}#tip b{float:right;margin-left:12px}' +
    '#ins{list-style:none;display:grid;gap:9px;font-size:14px}#ins li{background:#faf8fe;border-radius:12px;padding:10px 14px}' +
    '#tbl{overflow-x:auto}table{width:100%;border-collapse:collapse;font-size:13px}th{font-size:11px;color:#6f6a7d;text-transform:uppercase;letter-spacing:.5px;text-align:left;padding:8px 10px;border-bottom:1px solid #e9e2f5}td{padding:10px;border-bottom:1px solid #f3effa}tr{cursor:pointer}tr:hover td,tr.cur td{background:#faf5ff}' +
    '.x-draw{animation:xdraw 1.1s ease-out forwards;stroke-dasharray:1;stroke-dashoffset:1}@keyframes xdraw{0%{stroke-dashoffset:1;opacity:0}6%{opacity:1}100%{stroke-dashoffset:0;opacity:1}}' +
    '.pt{transform-box:fill-box;transform-origin:center;transition:scale .15s;cursor:pointer}.pt.hot{scale:1.9}.x-pop{opacity:0;animation:xpop .4s ease-out forwards}@keyframes xpop{from{opacity:0;transform:scale(.2)}to{opacity:1;transform:scale(1)}}' +
    '.x-fade{opacity:0;animation:xfade .6s ease-out forwards}@keyframes xfade{to{opacity:1}}#tip em{font-style:normal;font-size:10px;font-weight:800;margin-left:4px;color:#a8a2b8}#tip em.u{color:#4ade80}#tip em.d{color:#f87171}#tip .ts{margin-top:6px;font-size:10px;opacity:.75;text-transform:uppercase;letter-spacing:.4px}@media(prefers-reduced-motion:reduce){.x-draw,.x-pop,.x-fade{animation:none;opacity:1;stroke-dashoffset:0}}' +
    '#gen{text-align:center;color:#8b84a0;font-size:12px;margin-top:22px}@media print{body{background:#fff}.card{box-shadow:none;break-inside:avoid}#months,#tg{display:none}}';

  function buildHtml(payload) {
    var json = JSON.stringify(payload).replace(/</g, '\\u003c').split(String.fromCharCode(8232)).join('\\u2028').split(String.fromCharCode(8233)).join('\\u2029');
    return '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<title>Performance ' + payload.year + ' · ' + payload.name.replace(/[<>&"]/g, '') + '</title><style>' + PAGE_CSS + (window.__shareExtra ? window.__shareExtra.css : '') + '</style></head><body><div class="wrap">' +
      '<div id="hdr"></div><div class="card" id="msg"></div>' +
      '<div class="card"><div id="kpi"></div></div>' +
      '<div class="card"><h2>Escolha o mês</h2><div id="months"></div></div>' +
      '<div class="card"><h2>Evolução em ' + payload.year + '</h2><div id="tg"></div><div id="chartBox"><div id="chart"></div><div id="tip"></div></div></div>' +
      '<div class="card"><h2>Destaques</h2><ul id="ins"></ul></div>' +
      '<div class="card"><h2>Mês a mês</h2><div id="tbl"></div></div>' +
      (payload.extra && window.__shareExtra ? window.__shareExtra.html : '') +
      '<div id="gen"></div></div><script>window.__DATA=' + json + ';(' + pageRuntime.toString() + ')();' +
      (payload.extra && window.__shareExtra ? '(' + window.__shareExtra.runtime.toString() + ')();' : '') + '<\/script></body></html>';
  }

  function download(name, html) {
    var b = new Blob([html], { type: 'text/html;charset=utf-8' }), a = document.createElement('a');
    a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  }

  /* ── Diálogo de opções ── */
  var dlg = null, target = null;
  function ensureDlg() {
    if (dlg) return dlg;
    dlg = document.createElement('div'); dlg.id = 'shareDlg';
    dlg.innerHTML = '<div class="sd-box"><h3>🔗 Página do analista</h3><div class="sd-sub" id="sdWho"></div>' +
      '<div style="font-size:13px;color:#6f6a7d">Gera um arquivo HTML único (funciona offline) para enviar ou abrir em uma 1:1. Contém só os dados do analista.</div>' +
      '<label class="sd-l">Meta de nota final (opcional)</label><input type="number" id="sdGoal" min="0" max="5" step="0.05" value="4">' +
      '<label class="sd-l">Recado do coordenador (opcional)</label><textarea id="sdMsg" rows="3" placeholder="Ex.: Parabéns pela evolução! Vamos conversar sobre Qualidade na 1:1."></textarea>' +
      '<label class="sd-chk"><input type="checkbox" id="sdTeam"><span>Incluir a <b>média agregada da equipe</b> no gráfico (só aparece em meses com 3+ analistas; nenhum dado individual de colegas)</span></label>' +
      '<div class="sd-act"><button class="sd-cancel" id="sdCancel">Cancelar</button><button class="sd-ok" id="sdOk">⬇ Gerar</button></div></div>';
    document.body.appendChild(dlg);
    dlg.addEventListener('click', function (e) { if (e.target === dlg) close(); });
    dlg.querySelector('#sdCancel').addEventListener('click', close);
    dlg.querySelector('#sdOk').addEventListener('click', run);
    return dlg;
  }
  function close() { if (dlg) dlg.classList.remove('open'); }

  function run() {
    var g = parseFloat(document.getElementById('sdGoal').value);
    var opts = { goal: isNaN(g) ? null : g, message: document.getElementById('sdMsg').value.trim(), includeTeam: document.getElementById('sdTeam').checked };
    var emails = target ? [target] : activeAnalysts().map(function (a) { return a.email.toLowerCase(); });
    var made = 0, skipped = [];
    emails.forEach(function (em, k) {
      var p = buildPayload(em, opts);
      if (!p) { skipped.push(em.split('@')[0]); return; }
      made++;
      setTimeout(function () { download('Performance-' + slug(p.name) + '-' + p.year + '.html', buildHtml(p)); }, k * 450);
    });
    close();
    if (typeof showToast === 'function') showToast(made ? ('✓ ' + made + ' página(s) gerada(s)' + (skipped.length ? ' · sem dados: ' + skipped.join(', ') : '')) : 'Nenhum analista com dados em ' + window.activeYear());
  }

  window.openShareDialog = function (email) {
    target = email || null; ensureDlg();
    var who = document.getElementById('sdWho');
    if (target) { var u = getUsers()[String(target).toLowerCase()] || {}; who.textContent = u.predefinedName || (u.data && u.data.analystName) || target; }
    else who.textContent = 'Todos os analistas com dados em ' + window.activeYear() + ' (um arquivo para cada)';
    dlg.classList.add('open');
  };
  /* exposto para testes */
  window.__shareBuild = { buildPayload: buildPayload, buildHtml: buildHtml };
})();
