/* ═══════════════════════════════════════════════════════════
   year.js — ano de trabalho, ano de visualização e virada de ano.
   Carregado no <head>, ANTES do script principal, para que
   activeYear() já exista quando as telas forem montadas.

   Modelo (não destrutivo): todo mês já é guardado com o ano na chave
   ("JANEIRO 2027"), então 2026 e 2027 convivem nos mesmos registros.
   - ano de trabalho (kyc_active_year): o ano em que se está lançando
     dados. Fica em 2026 até a virada ser feita (só a partir de 01/01).
   - ano de visualização (kyc_view_year): o que as telas mostram.
     Se for anterior ao ano de trabalho, o sistema entra em modo arquivo
     (somente leitura).
   Nada é apagado em nenhum momento.
   ═══════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  var K_WORK = 'kyc_active_year', K_VIEW = 'kyc_view_year', K_ARCH = 'kyc_archive_';
  var LEGACY_YEAR = 2026; // meses antigos sem ano na chave pertencem a 2026

  function clampYear(v, d) {
    var n = parseInt(v, 10);
    return (n >= 2020 && n <= 2100) ? n : d;
  }
  function read(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function write(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }

  window.getWorkingYear = function () { return clampYear(read(K_WORK), LEGACY_YEAR); };
  window.activeYear = function () { return clampYear(read(K_VIEW), window.getWorkingYear()); };
  window.setViewYear = function (y) { write(K_VIEW, String(clampYear(y, window.getWorkingYear()))); };
  window.isArchiveView = function () { return window.activeYear() < window.getWorkingYear(); };

  window.yearOfMes = function (mes) {
    var m = /(\d{4})\s*$/.exec(String(mes == null ? '' : mes));
    return m ? parseInt(m[1], 10) : null;
  };

  function inYear(mes, y) {
    var my = window.yearOfMes(mes);
    return (my == null ? LEGACY_YEAR : my) === y;
  }

  /* Cópia rasa dos dados do analista contendo só o ano pedido. */
  window.yearView = function (d, y) {
    if (!d || typeof d !== 'object') return d;
    y = y || window.activeYear();
    var out = Object.assign({}, d);
    out.monthly = (d.monthly || []).filter(function (m) { return inYear(m.mes, y); });
    ['productivity', 'quality'].forEach(function (k) {
      if (d[k] && typeof d[k] === 'object') {
        out[k] = {};
        Object.keys(d[k]).forEach(function (mes) { if (inYear(mes, y)) out[k][mes] = d[k][mes]; });
      }
    });
    out.sla = (d.sla || []).filter(function (s) { return inYear(s.mes, y); });
    return out;
  };

  /* Anos que existem nos dados + ano de trabalho (+ próximo, como prévia). */
  window.availableYears = function () {
    var set = {};
    set[window.getWorkingYear()] = true;
    try {
      var users = JSON.parse(read('kyc_users') || '{}');
      Object.keys(users).forEach(function (e) {
        var d = users[e] && users[e].data;
        if (!d) return;
        (d.monthly || []).forEach(function (m) { var yy = window.yearOfMes(m.mes); set[yy == null ? LEGACY_YEAR : yy] = true; });
      });
    } catch (e) { /* ignora */ }
    var cur = Object.keys(set).map(Number).sort(function (a, b) { return a - b; });
    var next = cur[cur.length - 1] + 1;
    return { years: cur, preview: next };
  };

  /* A virada só é liberada a partir de 1º de janeiro do ano seguinte. */
  window.rolloverAvailableFrom = function () { return new Date(window.getWorkingYear() + 1, 0, 1); };
  window.canRollover = function (now) { return (now || new Date()) >= window.rolloverAvailableFrom(); };

  /* Virada: arquiva (snapshot + backup), muda o ano de trabalho. NÃO apaga nada. */
  window.performRollover = function () {
    var work = window.getWorkingYear();
    if (!window.canRollover()) return { ok: false, reason: 'before-date' };
    var users = {};
    try { users = JSON.parse(read('kyc_users') || '{}'); } catch (e) { users = {}; }
    var snap = { savedAt: new Date().toISOString(), year: work, analysts: {} };
    Object.keys(users).forEach(function (email) {
      var u = users[email];
      if (!u || !u.data) return;
      snap.analysts[email] = {
        name: u.predefinedName || u.data.analystName || email,
        cargo: u.cargo || u.data.cargo || '',
        data: window.yearView(u.data, work)
      };
    });
    var archived = write(K_ARCH + work, JSON.stringify(snap));
    write(K_WORK, String(work + 1));
    write(K_VIEW, String(work + 1));
    return { ok: true, archived: archived, from: work, to: work + 1 };
  };
})();
