/* Daily Pin · Pin Tumbler
   One five-pin lock a day, the same for everyone (worked out from the UK date).
   Progress is saved on the player's device; there is no server. */
(function () {
  'use strict';

  // ---------- rules ----------
  var PINS = 5, HEIGHTS = 4, TURNS = 6, POT = 1000000;
  var LADDER = [null, 'kingpin', 'kingpin', 'elite', 'specialist', 'rookie', 'rookie']; // tier by turn cracked
  var PAY = { kingpin: 1000000, elite: 700000, specialist: 350000, rookie: 100000 };
  var EMOJI = { set: '🟧', close: '🟦', wrong: '⬜' };
  var SHARE_URL = 'milkshakebez.github.io/dailypin';

  // ---------- dates (UK time) ----------
  function ukParts(d) {
    var p = {};
    new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', day: 'numeric', month: 'numeric', year: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23' })
      .formatToParts(d || new Date()).forEach(function (x) { p[x.type] = +x.value; });
    return p;
  }
  function pad(n, w) { return String(n).padStart(w || 2, '0'); }
  function ukKey() { var p = ukParts(); return p.year + '-' + pad(p.month) + '-' + pad(p.day); }
  function ukDate() { var p = ukParts(); return pad(p.day) + '/' + pad(p.month) + '/' + p.year; }
  function dayNo() { var p = ukParts(); return pad(Math.round((Date.UTC(p.year, p.month - 1, p.day) - Date.UTC(p.year, 0, 0)) / 864e5), 3); }
  function untilMidnight() {
    var p = ukParts(), left = 86400 - (p.hour * 3600 + p.minute * 60 + p.second);
    return pad(Math.floor(left / 3600)) + ':' + pad(Math.floor(left % 3600 / 60)) + ':' + pad(left % 60);
  }

  // ---------- the daily lock ----------
  function hash(str) { var h = 2166136261; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) {
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function lockFrom(r) {
    var c;
    do { c = []; for (var i = 0; i < PINS; i++) c.push(1 + Math.floor(r() * HEIGHTS)); }
    while (c.every(function (v) { return v === c[0]; })); // never all the same height
    return c;
  }
  function grade(guess, secret) {
    return guess.map(function (v, i) { var d = Math.abs(v - secret[i]); return d === 0 ? 'set' : (d === 1 ? 'close' : 'wrong'); });
  }

  // ---------- helpers ----------
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function money(n) { return '£' + Math.round(n).toLocaleString('en-GB'); }
  function shortMoney(n) { return n >= 1e6 ? '£' + (n / 1e6) + 'M' : '£' + Math.round(n / 1000) + 'K'; }
  function $(id) { return document.getElementById(id); }
  function buzz(p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {} }

  // ---------- state ----------
  var KEY = ukKey();
  var STORE = 'dailypin:' + KEY;
  var state = {
    mode: 'daily', secret: lockFrom(rng(hash('dailypin:' + KEY))),
    rows: [], cur: [1, 1, 1, 1, 1], fb: [null, null, null, null, null],
    sel: -1, status: 'play', turning: false, keys: 0, wrongFx: false, justTurned: -1
  };
  (function load() {
    try {
      var d = JSON.parse(localStorage.getItem(STORE) || 'null');
      if (!d || !d.rows) return;
      var last = d.rows[d.rows.length - 1];
      state.rows = d.rows; state.status = d.status;
      if (last) { state.cur = last.g.slice(); state.fb = last.f.slice(); }
    } catch (e) {}
  })();
  function save() {
    if (state.mode !== 'daily') return;
    try { localStorage.setItem(STORE, JSON.stringify({ rows: state.rows, status: state.status })); } catch (e) {}
  }

  // ---------- actions ----------
  function tap(i) {
    if (state.status !== 'play' || state.turning) return;
    state.cur[i] = state.cur[i] % HEIGHTS + 1;
    state.fb[i] = null;
    state.sel = i; state.keys++; state.justTurned = -1;
    render(true);
  }
  function turn() {
    if (state.status !== 'play' || state.turning) return;
    var f = grade(state.cur, state.secret);
    var prevSet = state.rows.length ? state.rows[state.rows.length - 1].f.filter(function (x) { return x === 'set'; }).length : 0;
    var nowSet = f.filter(function (x) { return x === 'set'; }).length;
    state.rows.push({ g: state.cur.slice(), f: f });
    var status = nowSet === PINS ? 'won' : (state.rows.length >= TURNS ? 'lost' : 'play');
    state.fb = f; state.sel = -1; state.turning = true; state.justTurned = state.rows.length - 1;
    buzz(status === 'won' ? [40, 40, 120] : 30);
    render(true);
    setTimeout(function () {
      state.turning = false; state.status = status;
      state.wrongFx = status === 'play' && nowSet <= prevSet;
      save(); render(false);
      if (state.wrongFx) setTimeout(function () { state.wrongFx = false; render(false); }, 460);
    }, 380);
  }
  function practice() {
    state.mode = 'practice';
    state.secret = lockFrom(rng((Math.random() * 4294967296) >>> 0));
    state.rows = []; state.cur = [1, 1, 1, 1, 1]; state.fb = [null, null, null, null, null];
    state.sel = -1; state.status = 'play'; state.turning = false; state.justTurned = -1;
    render(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function shareText() {
    var n = state.rows.length, won = state.status === 'won', tier = won ? LADDER[n] : null;
    var grid = state.rows.map(function (r) { return r.f.map(function (x) { return EMOJI[x]; }).join(''); }).join('\n');
    return 'Daily Pin Nº ' + dayNo() + ' · ' + ukDate() + '\n' + grid + '\n' +
      (won ? 'Cracked on turn ' + n + '/6 · ' + cap(tier) + ' · ' + money(PAY[tier]) : 'Locked out · X/6 · £0') + '\n' + SHARE_URL;
  }
  function copy() {
    var text = shareText(), btn = $('copy');
    function done() { btn.textContent = 'Copied ✓'; setTimeout(function () { btn.textContent = 'Copy result'; }, 2000); }
    if (navigator.share && matchMedia('(pointer: coarse)').matches) { navigator.share({ text: text }).catch(function () {}); return; }
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, done); else done();
  }

  // ---------- render ----------
  // The lock drawing stays on the page; only its CSS variables change, so the pins animate.
  function render(rowsChanged) {
    var playing = state.status === 'play', won = state.status === 'won', n = state.rows.length;
    var setCount = state.fb.filter(function (x) { return x === 'set'; }).length;

    $('hud-left').textContent = 'Nº ' + dayNo() + ' · ' + ukDate();
    $('hud-turn').textContent = playing ? (n + 1) + ' of 6' : (won ? 'Cracked' : 'Locked');
    $('mode-label').textContent = state.mode === 'daily' ? 'Daily lock · 5 pins · 6 turns' : 'Practice lock · not saved';
    $('intro').hidden = !playing;

    // lock
    var lock = $('lock');
    for (var i = 0; i < PINS; i++) {
      var top = (state.fb[i] === 'set' || won) ? 110 : 150 - (state.cur[i] - 1) * 9;
      lock.style.setProperty('--t' + i, top + 'px');
      lock.style.setProperty('--s' + i, ((top - 54) / 96).toFixed(3));
      lock.setAttribute('data-f' + i, won ? 'set' : (state.fb[i] || 'none'));
    }
    lock.setAttribute('data-sel', playing ? state.sel : -1);
    lock.classList.toggle('is-turning', state.turning);
    lock.classList.toggle('is-open', won);
    lock.setAttribute('aria-label', 'Lock cut-away. ' + (won ? 'All five pins on the shear line.' : setCount + ' of five pins on the shear line.'));
    $('sel-text').textContent = state.sel >= 0 && playing ? 'Pin 0' + (state.sel + 1) + ' · height ' + state.cur[state.sel] : (playing ? 'Tap a pin below' : 'Combination ' + state.secret.join(' '));
    $('dwg').textContent = 'DWG ' + dayNo() + '-L';
    var os = $('overstamp'), ost = $('overstamp-text');
    os.hidden = playing;
    ost.className = 'stamp stamp--lg t-' + (won ? 'kingpin' : 'locked');
    ost.textContent = won ? 'Lock open' : 'Locked out';

    // status
    var status, cls = 'status';
    if (won) { status = 'Lock open · cracked on turn ' + n; cls += ' is-win'; }
    else if (state.status === 'lost') { status = 'Locked out · alarm raised'; cls += ' is-alarm'; }
    else if (state.turning) status = 'Turning the key…';
    else if (n === 0) status = 'Set the pins, then turn';
    else { status = setCount + ' of 5 on the shear line'; if (setCount) cls += ' is-ok'; }
    $('status').className = cls; $('status-text').textContent = status;

    // companion
    var mood = won ? 'cracked' : (state.status === 'lost' ? 'locked' : (state.wrongFx ? 'wrong' : (n === 5 ? 'tense' : 'listen tb--k-' + (state.keys % 2 ? 'a' : 'b'))));
    $('tumbler').className = 'tbw pt-tb tb--' + mood;

    // log
    if (rowsChanged) renderRows(playing, n);
    $('log-hint').textContent = playing ? 'Tap a pin to raise it' : (won ? n + ' of 6 turns used' : 'All 6 turns used');
    $('legend').hidden = !playing;

    // turn button
    var btn = $('turn');
    btn.hidden = !playing; btn.disabled = state.turning;
    $('turn-eyebrow').textContent = 'Turn ' + (n + 1) + ' of 6 · worth ' + shortMoney(PAY[LADDER[Math.min(n + 1, 6)]]);

    // result
    var res = $('result');
    var wasHidden = res.hidden;
    res.hidden = playing;
    if (!playing) {
      var tier = won ? LADDER[n] : null;
      res.className = 'receipt reg t-' + (tier || 'locked');
      $('result-head').textContent = (state.mode === 'daily' ? 'Lock report · Nº ' : 'Practice report · Nº ') + dayNo();
      $('result-date').textContent = ukDate();
      $('result-tier').textContent = won ? cap(tier) + ' · ' + Math.round(PAY[tier] / POT * 100) + '%' : 'Locked';
      $('result-pay').textContent = won ? money(PAY[tier]) : '£0';
      $('result-line').textContent = won ? 'Cracked on turn ' + n + ' of 6' : 'Code was ' + state.secret.join(' ');
      $('countdown').textContent = untilMidnight();
      if (wasHidden) res.style.animation = '';
    }
    $('foot-left').textContent = 'DAILY PIN · ' + dayNo();
    $('foot-right').textContent = playing ? 'Pot ' + money(POT) : (state.mode === 'daily' ? 'Saved on this device' : 'Practice round');
  }

  var LABEL = { set: 'set', close: 'one off', wrong: 'two or more off' };
  function renderRows(playing, n) {
    var html = '';
    for (var r = 0; r < TURNS; r++) {
      var row = state.rows[r], isCur = playing && r === n;
      html += '<div class="pt-row"><span class="pt-row__l">Turn ' + (r + 1) + '</span>';
      for (var p = 0; p < PINS; p++) {
        if (row) html += '<button type="button" class="pt-cell is-' + row.f[p] + (r === state.justTurned ? ' is-new' : '') + '" disabled aria-label="Pin ' + (p + 1) + ' height ' + row.g[p] + ', ' + LABEL[row.f[p]] + '">' + row.g[p] + '</button>';
        else if (isCur) html += '<button type="button" class="pt-cell is-cur' + (state.sel === p ? ' is-sel' : '') + '" data-pin="' + p + '" aria-label="Pin ' + (p + 1) + ' height ' + state.cur[p] + '. Tap to raise">' + state.cur[p] + '</button>';
        else html += '<button type="button" class="pt-cell is-empty" disabled aria-label="Turn ' + (r + 1) + ' not used"></button>';
      }
      html += '</div>';
    }
    $('rows').innerHTML = html;
  }

  // ---------- wire up ----------
  $('rows').addEventListener('click', function (e) {
    var b = e.target.closest('[data-pin]');
    if (b) { tap(+b.getAttribute('data-pin')); var again = $('rows').querySelector('[data-pin="' + b.getAttribute('data-pin') + '"]'); if (again) again.focus(); }
  });
  $('turn').addEventListener('click', turn);
  $('copy').addEventListener('click', copy);
  $('practice').addEventListener('click', practice);
  setInterval(function () {
    if (state.status !== 'play') $('countdown').textContent = untilMidnight();
    if (ukKey() !== KEY && state.mode === 'daily') location.reload(); // a new lock at midnight
  }, 1000);
  render(true);
})();
