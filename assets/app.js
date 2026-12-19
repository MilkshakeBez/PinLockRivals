/* Daily Lock Pin · Crew heist
   One five-pin lock a day, the same for everyone (worked out from the UK date).
   You play in a crew of three: friends who share a crew code, and auto players in any empty seat.
   Everyone who cracks the lock adds their tier payout to the crew haul; those who cracked split it.
   If all three crack, the haul is multiplied by 1.5. */
(function () {
  'use strict';

  // ---------- rules ----------
  var PINS = 5, HEIGHTS = 4, TURNS = 6, SEATS = 3, MAX_VALUE = 1000000, FULL_CREW_BONUS = 1.5;
  var LADDER = [null, 'kingpin', 'kingpin', 'elite', 'specialist', 'rookie', 'rookie']; // tier by turn cracked
  var PAY = { kingpin: 1000000, elite: 700000, specialist: 350000, rookie: 100000 };
  var LETTER = { kingpin: 'K', elite: 'E', specialist: 'S', rookie: 'R' };
  var EMOJI = { set: '🟧', close: '🟦', wrong: '⬜' };
  var SITE = 'milkshakebez.github.io/dailypin';
  var AUTO_NAMES = ['Lockjaw', 'Nightjar', 'Deadbolt', 'Ratchet', 'Shim', 'Skeleton', 'Tension', 'Warden', 'Cylinder', 'Driver', 'Latch', 'Bramah'];
  var PLAYER_NAMES = ['Magpie', 'Otter', 'Fox', 'Heron', 'Stoat', 'Raven', 'Badger', 'Lynx', 'Kestrel', 'Marten'];

  // ---------- dates (UK time) ----------
  function ukParts(d) {
    var p = {};
    new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', day: 'numeric', month: 'numeric', year: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23' })
      .formatToParts(d || new Date()).forEach(function (x) { p[x.type] = +x.value; });
    return p;
  }
  function pad(n, w) { return String(n).padStart(w || 2, '0'); }
  function keyOf(p) { return p.year + '-' + pad(p.month) + '-' + pad(p.day); }
  function ukKey() { return keyOf(ukParts()); }
  function yesterdayKey() { var p = ukParts(), d = new Date(Date.UTC(p.year, p.month - 1, p.day) - 864e5); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); }
  function ukDate() { var p = ukParts(); return pad(p.day) + '/' + pad(p.month) + '/' + p.year; }
  function dayNo() { var p = ukParts(); return pad(Math.round((Date.UTC(p.year, p.month - 1, p.day) - Date.UTC(p.year, 0, 0)) / 864e5), 3); }
  function untilMidnight() { var p = ukParts(), left = 86400 - (p.hour * 3600 + p.minute * 60 + p.second); return pad(Math.floor(left / 3600)) + ':' + pad(Math.floor(left % 3600 / 60)) + ':' + pad(left % 60); }

  // ---------- randomness that is the same for everyone ----------
  function hash(str) { var h = 2166136261; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function lockFrom(r) { var c; do { c = []; for (var i = 0; i < PINS; i++) c.push(1 + Math.floor(r() * HEIGHTS)); } while (c.every(function (v) { return v === c[0]; })); return c; }
  function grade(guess, secret) { return guess.map(function (v, i) { var d = Math.abs(v - secret[i]); return d === 0 ? 'set' : (d === 1 ? 'close' : 'wrong'); }); }
  function setCount(f) { return f ? f.filter(function (x) { return x === 'set'; }).length : 0; }

  // ---------- helpers ----------
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function money(n) { return '£' + Math.round(n).toLocaleString('en-GB'); }
  function shortMoney(n) { if (n >= 1e6) return '£' + (Math.round(n / 1e4) / 100) + 'M'; if (n >= 1000) return '£' + Math.round(n / 1000) + 'K'; return '£' + Math.round(n); }
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function buzz(p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {} }
  function load(k, d) { try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  var CODE_CHARS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  function newCode() { var s = 'CREW-'; for (var i = 0; i < 4; i++) s += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]; return s; }
  function normCode(raw) { var s = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); if (s.indexOf('CREW') === 0) s = s.slice(4); return s.length === 4 ? 'CREW-' + s : null; }

  // player keys: one key shape per seat (round = you, square, hexagon)
  var KEYS = [
    '<path fill-rule="evenodd" d="M8 0.8 A5.2 5.2 0 1 1 7.99 0.8 Z M8 4 A2 2 0 1 0 8.01 4 Z"/><path d="M6.6 10.8 H9.4 V23.2 H6.6 Z M9.4 15 H12.2 V17 H9.4 Z M9.4 19.6 H11.2 V21.6 H9.4 Z"/>',
    '<path fill-rule="evenodd" d="M2.6 0.8 H13.4 V10.8 H2.6 Z M6.1 3.9 H9.9 V7.6 H6.1 Z"/><path d="M6.6 10.8 H9.4 V23.2 H6.6 Z M9.4 13.8 H12.6 V15.8 H9.4 Z M9.4 17.6 H10.9 V19.6 H9.4 Z M9.4 21 H12 V23 H9.4 Z"/>',
    '<path fill-rule="evenodd" d="M8 0.4 L12.9 3.2 L12.9 8.8 L8 11.6 L3.1 8.8 L3.1 3.2 Z M8 4.1 A1.9 1.9 0 1 0 8.01 4.1 Z"/><path d="M6.6 11 H9.4 V23.2 H6.6 Z M9.4 16 H11.4 V19 H9.4 Z M9.4 20.4 H12.9 V22.4 H9.4 Z"/>'
  ];
  function keyIcon(v, cls, w, h) { return '<span class="ckw ' + (cls || '') + '" style="width:' + (w || 16) + 'px;height:' + (h || 24) + 'px" aria-hidden="true"><svg class="ck" viewBox="0 0 16 24">' + KEYS[v % 3] + '</svg></span>'; }

  // ---------- profile (this device) ----------
  // ?player=2 gives a tab its own player, so crews can be tested with two tabs on one device
  var SLOT = (location.search.match(/[?&]player=(\w{1,8})/) || [])[1];
  var SFX = SLOT ? ':' + SLOT : '';
  var profile = load('dailypin:profile' + SFX, null);
  if (!profile) {
    profile = { uid: 'p-' + Math.random().toString(36).slice(2, 12), name: PLAYER_NAMES[Math.floor(Math.random() * PLAYER_NAMES.length)] + ' ' + (10 + Math.floor(Math.random() * 90)), myCode: newCode() };
    profile.crew = profile.myCode;
    save('dailypin:profile' + SFX, profile);
  }
  function saveProfile() { save('dailypin:profile' + SFX, profile); }

  // ---------- today ----------
  var KEY = ukKey(), STORE = 'dailypin:' + KEY + SFX;
  var SECRET = lockFrom(rng(hash('dailypin:' + KEY)));
  var today = load(STORE, null); // { crew, rows, status }
  var S = {
    view: today ? (today.status === 'play' ? 'play' : 'done') : 'lobby',
    crew: today ? today.crew : profile.crew,      // the crew is fixed for the day once you start
    rows: today ? today.rows : [], status: today ? today.status : 'play',
    cur: [1, 1, 1, 1, 1], fb: [null, null, null, null, null], sel: -1, turning: false, keys: 0, wrongFx: false, justTurned: -1,
    members: {}, day: {}, svc: null, uid: profile.uid, online: false, offline: false, msg: '', feed: '', prev: {}, copied: false
  };
  if (S.rows.length) { var last = S.rows[S.rows.length - 1]; S.cur = last.g.slice(); S.fb = last.f.slice(); }
  function saveToday() { save(STORE, { crew: S.crew, rows: S.rows, status: S.status }); }
  var stats = load('dailypin:stats' + SFX, { played: 0, cracked: 0, dist: [0, 0, 0, 0, 0, 0], streak: 0, best: 0, haul: 0, lastKey: '', crewStreak: 0, lastCrew: '', settledKey: '' });

  // ---------- auto players: a deterministic run per crew, day and seat ----------
  var ALL = []; (function () { for (var a = 1; a <= 4; a++) for (var b = 1; b <= 4; b++) for (var c = 1; c <= 4; c++) for (var d = 1; d <= 4; d++) for (var e = 1; e <= 4; e++) ALL.push([a, b, c, d, e]); })();
  var autoCache = {};
  function autoRun(code, seat) {
    var id = code + '|' + KEY + '|' + seat;
    if (autoCache[id]) return autoCache[id];
    var r = rng(hash(id)), sloppy = 0.12 + r() * 0.3, cands = ALL.slice(), rows = [], won = false;
    for (var t = 0; t < TURNS && !won; t++) {
      var g = (t === 0 || r() < sloppy) ? ALL[Math.floor(r() * ALL.length)] : cands[Math.floor(r() * cands.length)];
      var f = grade(g, SECRET);
      rows.push(f); won = setCount(f) === PINS;
      cands = cands.filter(function (c) { var x = grade(g, c); return x.every(function (v, i) { return v === f[i]; }); });
    }
    var name = AUTO_NAMES[hash(id + 'n') % AUTO_NAMES.length];
    return (autoCache[id] = { rows: rows, won: won, name: name });
  }

  // ---------- the crew: who is on today's heist ----------
  function seats() {
    var list = Object.keys(S.members).map(function (uid) { return { uid: uid, name: S.members[uid].name, at: S.members[uid].joinedAt || 0 }; })
      .sort(function (a, b) { return a.at - b.at; });
    if (!list.some(function (m) { return m.uid === S.uid; })) list.unshift({ uid: S.uid, name: profile.name, at: 0 });
    list = [list.filter(function (m) { return m.uid === S.uid; })[0]].concat(list.filter(function (m) { return m.uid !== S.uid; })).slice(0, SEATS);
    var out = [], used = {}, autoNames = {};
    list.forEach(function (m, i) {
      if (m.uid === S.uid) out.push(meSeat(i));
      else out.push(friendSeat(m, i));
    });
    for (var i = out.length; i < SEATS; i++) {
      var a = autoRun(S.crew, i), nm = a.name;
      while (autoNames[nm] || used[nm]) nm = AUTO_NAMES[(AUTO_NAMES.indexOf(nm) + 1) % AUTO_NAMES.length];
      autoNames[nm] = 1;
      out.push(autoSeat(a, nm, i));
    }
    return out;
  }
  function meSeat(i) {
    var n = S.rows.length, last = S.rows[n - 1];
    return { me: true, uid: S.uid, v: 0, name: 'You', full: profile.name, turn: n, set: last ? setCount(last.f) : 0, status: S.view === 'lobby' ? 'none' : S.status, tier: S.status === 'won' ? LADDER[n] : null, rows: S.rows.map(function (r) { return r.f; }) };
  }
  function friendSeat(m, i) {
    var p = S.day[m.uid] || {};
    return { friend: true, uid: m.uid, v: i, name: m.name || 'Friend', turn: p.turn || 0, set: p.set || 0, status: p.status || 'none', tier: p.tier || null, rows: p.f || [] };
  }
  function autoSeat(a, name, i) {
    var mineDone = S.status !== 'play';
    var seen = S.view === 'lobby' ? 0 : (mineDone ? a.rows.length : Math.min(S.rows.length, a.rows.length));
    var done = seen === a.rows.length;
    return { auto: true, v: i, name: name, turn: seen, set: seen ? setCount(a.rows[seen - 1]) : 0, status: S.view === 'lobby' ? 'none' : (done ? (a.won ? 'won' : 'lost') : 'play'), tier: done && a.won ? LADDER[a.rows.length] : null, rows: a.rows.slice(0, seen) };
  }
  function isDone(s) { return s.status === 'won' || s.status === 'lost'; }
  function split(list) {
    var crackers = list.filter(function (s) { return s.status === 'won'; });
    var haul = crackers.reduce(function (t, s) { return t + PAY[s.tier]; }, 0);
    var bonus = crackers.length === SEATS;
    var total = haul * (bonus ? FULL_CREW_BONUS : 1);
    return { crackers: crackers.length, haul: haul, bonus: bonus, total: total, cut: crackers.length ? total / crackers.length : 0 };
  }

  // ---------- crew service ----------
  var unwatch = [];
  function watchCrew() {
    unwatch.forEach(function (u) { try { u(); } catch (e) {} }); unwatch = [];
    if (!S.svc) return;
    unwatch.push(S.svc.watchMembers(S.crew, function (m) { S.members = m || {}; render(); }));
    unwatch.push(S.svc.watchDay(S.crew, KEY, function (d) { S.day = d || {}; noticeFeed(); render(); }));
  }
  function publish() {
    if (!S.svc || S.view === 'lobby') return;
    var n = S.rows.length, last = S.rows[n - 1];
    S.svc.publish(S.crew, KEY, S.uid, { name: profile.name, turn: n, set: last ? setCount(last.f) : 0, status: S.status, tier: S.status === 'won' ? LADDER[n] : null, f: S.rows.map(function (r) { return r.f; }) }).catch(function () {});
  }
  function noticeFeed() {
    seats().forEach(function (s) {
      if (s.me) return;
      var was = S.prev[s.name];
      if (was && was !== s.status && isDone(s)) S.feed = s.status === 'won' ? s.name + ' cracked it on turn ' + s.turn + ' · ' + cap(s.tier) + ', ' + shortMoney(PAY[s.tier]) + ' to the crew haul' : s.name + ' is locked out';
      S.prev[s.name] = s.status;
    });
  }
  window.DailyPinCrew.start(profile.uid).then(function (r) {
    S.svc = r.svc; S.uid = r.uid; S.online = r.svc.mode === 'online'; S.offline = !!r.offline;
    var own = S.crew === profile.myCode ? S.svc.ensureOwn(profile.myCode, S.uid, profile.name) : S.svc.join(S.crew, S.uid, profile.name);
    return Promise.resolve(own).then(function (res) {
      if (res && res.ok === false && S.view === 'lobby') { S.crew = profile.crew = profile.myCode; saveProfile(); return S.svc.ensureOwn(profile.myCode, S.uid, profile.name); }
    });
  }).then(function () { watchCrew(); publish(); render(); }).catch(function (e) { console.warn(e); render(); });

  // ---------- actions ----------
  function breakLock() {
    if (S.view !== 'lobby') return;
    S.view = 'play'; S.status = 'play'; S.rows = []; saveToday(); publish(); render(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function tap(i) {
    if (S.view !== 'play' || S.status !== 'play' || S.turning) return;
    S.cur[i] = S.cur[i] % HEIGHTS + 1; S.fb[i] = null; S.sel = i; S.keys++; S.justTurned = -1;
    render(true);
  }
  function turn() {
    if (S.view !== 'play' || S.status !== 'play' || S.turning) return;
    var f = grade(S.cur, SECRET), prev = S.rows.length ? setCount(S.rows[S.rows.length - 1].f) : 0, now = setCount(f);
    S.rows.push({ g: S.cur.slice(), f: f });
    var status = now === PINS ? 'won' : (S.rows.length >= TURNS ? 'lost' : 'play');
    S.fb = f.slice(); S.sel = -1; S.turning = true; S.justTurned = S.rows.length - 1; // a copy: editing pins must not change the saved turn
    noticeFeed();
    buzz(status === 'won' ? [40, 40, 120] : 30);
    render(true);
    setTimeout(function () {
      S.turning = false; S.status = status; S.wrongFx = status === 'play' && now <= prev;
      if (status !== 'play') { S.view = 'done'; recordFinish(status); }
      saveToday(); publish(); noticeFeed(); render(true);
      if (S.wrongFx) setTimeout(function () { S.wrongFx = false; render(false); }, 460);
    }, 380);
  }
  function recordFinish(status) {
    if (stats.lastKey === KEY) return;
    var n = S.rows.length;
    stats.played++;
    stats.streak = status === 'won' ? (stats.lastKey === yesterdayKey() ? stats.streak + 1 : 1) : 0;
    stats.best = Math.max(stats.best, stats.streak);
    if (status === 'won') { stats.cracked++; stats.dist[n - 1]++; }
    stats.crewStreak = stats.lastCrew === S.crew && stats.lastKey === yesterdayKey() ? stats.crewStreak + 1 : 1;
    stats.lastCrew = S.crew; stats.lastKey = KEY;
    save('dailypin:stats' + SFX, stats);
  }
  function recordSettle(cut) { if (stats.settledKey === KEY) return; stats.haul += cut; stats.settledKey = KEY; save('dailypin:stats' + SFX, stats); }
  function join(raw) {
    var code = normCode(raw);
    if (!code) return setMsg('Crew codes look like CREW-7Q4K');
    if (code === profile.myCode) return setMsg('That’s your own crew code');
    if (code === S.crew) return setMsg('You’re already in that crew');
    if (!S.svc) return setMsg('Still connecting, try again in a moment');
    S.svc.join(code, S.uid, profile.name).then(function (res) {
      if (!res.ok) return setMsg(res.reason + (S.online ? '' : '. In test mode, codes only work between tabs on this device'));
      S.svc.leave(S.crew, S.uid);
      S.crew = profile.crew = code; saveProfile(); $('join-input').value = ''; setMsg(''); watchCrew();
    }, function () { setMsg('Couldn’t reach the crew service, try again'); });
  }
  function leave() {
    if (!S.svc || S.crew === profile.myCode) return;
    S.svc.leave(S.crew, S.uid);
    S.crew = profile.crew = profile.myCode; saveProfile();
    S.svc.ensureOwn(profile.myCode, S.uid, profile.name).then(watchCrew);
  }
  function rename(v) {
    var name = String(v || '').replace(/\s+/g, ' ').trim().slice(0, 14);
    if (!name || name === profile.name) { $('name-input').value = profile.name; return; }
    profile.name = name; saveProfile();
    if (S.svc) S.svc.rename(S.crew, S.uid, name);
    // a quiet confirmation, so nobody wonders whether they had to press Return
    setMsg('Name saved ✓');
    setTimeout(function () { if (S.msg === 'Name saved ✓') setMsg(''); }, 2000);
  }
  function setMsg(m) { S.msg = m; render(false); }
  function shareOrCopy(text, done) {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) { navigator.share({ text: text }).catch(function () {}); return; }
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, done); else done();
  }
  function shareText(list, sp) {
    var me = list[0], lines = ['Daily Lock Pin Nº ' + dayNo() + ' · Crew heist'];
    lines = lines.concat(S.rows.map(function (r) { return r.f.map(function (x) { return EMOJI[x]; }).join(''); }));
    list.forEach(function (s) { lines.push((s.me ? 'Me' : s.name) + ': ' + (s.status === 'won' ? s.turn + '/6 · ' + cap(s.tier) : 'X/6')); });
    lines.push('My cut ' + money(me.status === 'won' ? sp.cut : 0) + ' · crew haul ' + shortMoney(sp.total) + (sp.bonus ? ' (full crew ×1.5)' : ''));
    lines.push(SITE);
    return lines.join('\n');
  }

  // ---------- render ----------
  function render(rowsChanged) {
    var list = seats(), me = list[0], sp = split(list), n = S.rows.length, won = S.status === 'won';
    var lobby = S.view === 'lobby', play = S.view === 'play', done = S.view === 'done';
    var settled = done && list.every(isDone);
    var humans = list.filter(function (s) { return !s.auto; }).length;
    if (settled) recordSettle(me.status === 'won' ? sp.cut : 0);

    // header and footer
    $('hud-left').textContent = 'Nº ' + dayNo() + ' · ' + ukDate();
    $('hud-right-k').firstChild.nodeValue = lobby ? 'Crew' : (play ? 'Turn' : 'You');
    $('hud-right').textContent = lobby ? (humans === 1 ? 'Just you' : humans + ' of 3') : (play ? (n + 1) + ' of 6' : (won ? 'Cracked' : 'Locked'));
    $('foot-left').textContent = S.crew;
    $('foot-right').textContent = lobby ? 'New lock at midnight' : (settled ? 'Same crew tomorrow' : 'Crew haul ' + money(sp.haul));

    // which parts show
    $('intro').hidden = !lobby;
    $('crew-card').hidden = !lobby; $('break').hidden = !lobby;
    $('crew-strip').hidden = lobby || settled;
    $('stage').hidden = settled;
    $('log').hidden = !play; $('turn').hidden = !play;
    $('waiting').hidden = !(done && !settled);
    $('report').hidden = !settled;

    // lock drawing
    var lock = $('lock');
    for (var i = 0; i < PINS; i++) {
      var h = lobby ? 1 : S.cur[i];
      var top = (!lobby && (S.fb[i] === 'set' || won)) ? 110 : 150 - (h - 1) * 9;
      lock.style.setProperty('--t' + i, top + 'px');
      lock.style.setProperty('--s' + i, ((top - 54) / 96).toFixed(3));
      lock.setAttribute('data-f' + i, lobby ? 'none' : (won ? 'set' : (S.fb[i] || 'none')));
    }
    lock.setAttribute('data-sel', play ? S.sel : -1);
    lock.classList.toggle('is-turning', S.turning);
    lock.classList.toggle('is-open', won && done);
    var setNow = setCount(S.fb);
    $('stage-cap').textContent = lobby ? 'Lock V-05' : 'Lock V-05 · cut-away';
    $('sel-text').textContent = lobby ? 'Heist Max. Value ' + money(MAX_VALUE) : (play ? (S.sel >= 0 ? 'Pin 0' + (S.sel + 1) + ' · height ' + S.cur[S.sel] : 'Tap a pin below') : 'Combination ' + SECRET.join(' '));
    $('dwg').textContent = 'DWG ' + dayNo() + '-L';
    $('overstamp').hidden = !done;
    $('overstamp-text').className = 'stamp stamp--lg t-' + (won ? (me.tier || 'kingpin') : 'locked');
    $('overstamp-text').textContent = won ? 'Lock open' : 'Locked out';
    var status, cls = 'status';
    if (lobby) status = 'Ready when you are';
    else if (done) { status = won ? 'You cracked it on turn ' + n : 'Locked out · alarm raised'; cls += won ? ' is-win' : ' is-alarm'; }
    else if (S.turning) status = 'Turning the key…';
    else if (n === 0) status = 'Set the pins, then turn';
    else { status = setNow + ' of 5 on the shear line'; if (setNow) cls += ' is-ok'; }
    $('status').className = cls; $('status-text').textContent = status;
    lock.setAttribute('aria-label', 'Lock cut-away. ' + status + '.');
    $('tumbler').className = 'tbw pt-tb tb--idle';

    if (lobby) renderLobby(list, humans);
    if (!lobby && !settled) renderStrip(list);
    if (play) {
      if (rowsChanged) renderRows();
      $('legend').hidden = false;
      $('turn').disabled = S.turning;
      $('turn-eyebrow').textContent = 'Turn ' + (n + 1) + ' of 6 · crack now to add ' + shortMoney(PAY[LADDER[Math.min(n + 1, 6)]]);
    }
    if (done && !settled) renderWaiting(list, sp);
    if (settled) renderReport(list, sp);
    if (!$('summary').hidden) renderSummary();
  }

  function renderLobby(list, humans) {
    $('chips').innerHTML = list.map(function (s) {
      return '<div class="cr-chip' + (s.auto ? ' is-auto' : '') + '">' + keyIcon(s.v, '', 14, 21) + '<span class="cr-chip__n">' + esc(s.auto ? 'Auto' : s.name) + '</span></div>';
    }).join('');
    var own = S.crew === profile.myCode;
    var friends = list.filter(function (s) { return s.friend; }).map(function (s) { return s.name; });
    var note;
    if (own && !friends.length) note = 'Share your code to bring friends in. Dashed seats fill with auto players when you start. Your crew stays together every day until someone leaves.';
    else if (own) note = friends.join(' and ') + (friends.length > 1 ? ' are' : ' is') + ' in your crew. ' + (humans < SEATS ? 'The dashed seat fills with an auto player when you start.' : 'Your crew is full.');
    else note = 'You’re in ' + (friends[0] ? friends[0] + '’s' : 'a friend’s') + ' crew, and you stay in it every day until you leave.' + (humans < SEATS ? ' Dashed seats fill with auto players.' : '');
    if (S.svc && !S.online) note += S.offline ? ' Online crews couldn’t connect, so codes only work on this device right now.' : ' Test mode: crew codes only connect tabs on this device (add ?player=2 to the address for a second player) until online crews are switched on.';
    $('crew-note').textContent = note;
    var ni = $('name-input'); if (document.activeElement !== ni) ni.value = profile.name;
    $('code-label').textContent = own ? 'My Crew Code' : 'Joined';
    $('code-value').textContent = S.crew;
    $('code-btn').textContent = own ? (S.copied ? 'Copied ✓' : 'Copy') : 'Leave';
    $('join-form').hidden = !own;
    $('crew-msg').hidden = !S.msg; $('crew-msg').textContent = S.msg;
  }

  function seatLine(s) {
    if (s.status === 'none') return 'Not started';
    if (s.status === 'won') return 'Cracked · T' + s.turn;
    if (s.status === 'lost') return 'Locked out';
    return 'Turn ' + Math.min(s.turn + 1, 6) + ' · ' + s.set + ' set';
  }
  function keyState(s) {
    if (s.status === 'won') return 'is-cracked t-' + s.tier;
    if (s.status === 'lost') return 'is-locked';
    if (s.status === 'play' && s.turn === 5) return 'is-tense';
    return '';
  }
  function renderStrip(list) {
    $('crew-cols').innerHTML = list.map(function (s) {
      var pins = ''; for (var k = 0; k < PINS; k++) pins += '<span class="cr-pin' + (k < s.set ? ' is-set' : '') + '"></span>';
      var tag = s.status === 'won' ? '<span class="cr-tag">' + LETTER[s.tier] + '</span>' : (s.auto ? '<span class="cr-tag cr-tag--auto">AUTO</span>' : '');
      return '<div class="cr-p' + (s.me ? ' is-you' : '') + '" role="listitem"><div class="cr-name">' + keyIcon(s.v, keyState(s)) + '<span>' + esc(s.name) + '</span></div>' +
        '<div class="cr-pins" aria-hidden="true">' + pins + '</div><div class="cr-line"><span class="micro">' + seatLine(s) + '</span>' + tag + '</div></div>';
    }).join('');
    $('crew-feed').hidden = !S.feed; $('crew-feed-text').textContent = S.feed;
  }

  function renderWaiting(list, sp) {
    var pending = list.filter(function (s) { return !isDone(s); });
    var names = pending.map(function (s) { return s.name; }).join(' and ');
    $('wait-head').textContent = 'Split forecast · waiting on ' + names;
    $('wait-haul').textContent = 'Crew haul ' + shortMoney(sp.haul);
    var me = list[0], lines = [];
    function scenario(label, extraTiers) {
      var test = list.map(function (s) { return s; }).filter(isDone).concat(extraTiers.map(function (t) { return { status: 'won', tier: t }; }));
      while (test.length < SEATS) test.push({ status: 'lost' });
      var r = split(test), cut = me.status === 'won' ? r.cut : 0;
      return '<div class="fc"><span class="fc__k">' + label + '</span><span class="fc__v">' + shortMoney(r.haul) + (r.bonus ? ' ×1.5' : '') + ' ÷ ' + r.crackers + ' = <b>' + shortMoney(cut) + (me.status === 'won' ? ' each' : ' for you') + '</b></span></div>';
    }
    var best = pending.map(function (s) { return LADDER[Math.min(s.turn + 1, 6)]; });
    lines.push(scenario('If ' + names + (pending.length > 1 ? ' all crack' : ' cracks') + ' next turn', best));
    lines.push(scenario('If ' + names + (pending.length > 1 ? ' are' : ' is') + ' locked out', []));
    if (me.status !== 'won') lines.push('<p class="note">You were locked out, so you don’t take a cut today. You can still cheer your crew on.</p>');
    $('forecast').innerHTML = lines.join('');
  }

  function renderReport(list, sp) {
    var me = list[0];
    $('rep-head').textContent = 'Crew report · ' + S.crew + ' · ' + ukDate();
    $('rep-rows').innerHTML = list.map(function (s) {
      var stamp = s.status === 'won' ? '<span class="stamp t-' + s.tier + ' stamp--sm">' + cap(s.tier) + ' · T' + s.turn + '</span>' : '<span class="stamp t-locked stamp--sm">Locked</span>';
      return '<div class="cr-row"><span class="cr-row__who">' + keyIcon(s.v, keyState(s)) + '<span class="cr-row__n">' + esc(s.name) + '</span></span>' + stamp +
        '<span class="cr-row__v">' + (s.status === 'won' ? shortMoney(PAY[s.tier]) : '£0') + '<span>' + (s.status === 'won' ? 'into haul' : 'no cut') + '</span></span></div>';
    }).join('');
    $('rep-math').textContent = 'Crew haul ' + shortMoney(sp.haul) + (sp.bonus ? ' ×1.5' : '') + ' ÷ ' + sp.crackers + ' who cracked';
    $('rep-bonus').textContent = sp.bonus ? 'Full crew bonus' : (sp.crackers ? '' : 'Nobody cracked it today');
    var mine = me.status === 'won' ? sp.cut : 0;
    $('rep-stamp').className = 'stamp t-' + (mine ? 'kingpin' : 'locked');
    $('rep-cut').textContent = money(mine);
    $('rep-grids').innerHTML = list.map(function (s) {
      var g = s.rows.map(function (f) { return '<div class="grid__row">' + f.map(function (x) { return '<span class="sq is-' + x + '"></span>'; }).join('') + '</div>'; }).join('');
      return '<div class="cr-grid"><div class="grid">' + (g || '<span class="micro">No turns</span>') + '</div><span class="micro"><b>' + esc(s.name) + ' · ' + (s.status === 'won' ? s.turn : 'X') + '/6</b></span></div>';
    }).join('');
    $('countdown').textContent = untilMidnight();
    $('share-label').textContent = S.copied ? 'Copied ✓' : 'Share crew result';
  }

  function renderSummary() {
    $('st-played').textContent = stats.played;
    $('st-rate').textContent = stats.played ? Math.round(stats.cracked / stats.played * 100) + '%' : '–';
    $('st-streak').textContent = stats.streak;
    $('st-crew').textContent = stats.crewStreak;
    var fails = stats.played - stats.cracked, mx = Math.max.apply(null, stats.dist.concat([fails, 1])), n = S.rows.length, won = S.status === 'won';
    var rowsH = stats.dist.map(function (v, i) { return distRow(String(i + 1), v, mx, won && S.view === 'done' && n === i + 1, false); });
    rowsH.push(distRow('×', fails, mx, S.status === 'lost', true));
    $('dist').innerHTML = rowsH.join('');
    $('haul-total').textContent = shortMoney(stats.haul);
    $('haul-sub').textContent = stats.cracked + (stats.cracked === 1 ? ' lock cracked' : ' locks cracked');
    $('countdown2').textContent = untilMidnight();
    $('sum-share-label').textContent = S.copied ? 'Copied ✓' : 'Share crew result';
  }
  function distRow(label, v, mx, today, fail) {
    return '<div class="dist__row"><span class="dist__l">' + label + '</span><div class="dist__track"><div class="dist__bar' + (fail ? ' is-fail' : '') + (today ? ' is-today' : '') + '" style="width:' + Math.max(8, v / mx * 100) + '%">' + v + '</div></div></div>';
  }

  var LABEL = { set: 'set', close: 'one off', wrong: 'two or more off' };
  function renderRows() {
    var n = S.rows.length, html = '';
    for (var r = 0; r < TURNS; r++) {
      var row = S.rows[r], isCur = S.status === 'play' && r === n;
      html += '<div class="pt-row"><span class="pt-row__l">Turn ' + (r + 1) + '</span>';
      for (var p = 0; p < PINS; p++) {
        if (row) html += '<button type="button" class="pt-cell is-' + row.f[p] + (r === S.justTurned ? ' is-new' : '') + '" disabled aria-label="Pin ' + (p + 1) + ' height ' + row.g[p] + ', ' + LABEL[row.f[p]] + '">' + row.g[p] + '</button>';
        else if (isCur) html += '<button type="button" class="pt-cell is-cur' + (S.sel === p ? ' is-sel' : '') + '" data-pin="' + p + '" aria-label="Pin ' + (p + 1) + ' height ' + S.cur[p] + '. Tap to raise">' + S.cur[p] + '</button>';
        else html += '<button type="button" class="pt-cell is-empty" disabled aria-label="Turn ' + (r + 1) + ' not used"></button>';
      }
      html += '</div>';
    }
    $('rows').innerHTML = html;
  }

  // ---------- wire up ----------
  $('break').addEventListener('click', breakLock);
  $('rows').addEventListener('click', function (e) {
    var b = e.target.closest('[data-pin]'); if (!b) return;
    var p = b.getAttribute('data-pin'); tap(+p);
    var again = $('rows').querySelector('[data-pin="' + p + '"]'); if (again) again.focus();
  });
  $('turn').addEventListener('click', turn);
  $('code-btn').addEventListener('click', function () {
    if (S.crew !== profile.myCode) return leave();
    shareOrCopy('Join my Daily Lock Pin crew: ' + profile.myCode + ' · ' + SITE, function () { S.copied = true; render(false); setTimeout(function () { S.copied = false; render(false); }, 2000); });
  });
  $('join-form').addEventListener('submit', function (e) { e.preventDefault(); join($('join-input').value); });
  $('name-input').addEventListener('change', function (e) { rename(e.target.value); });
  // Done on the keyboard closes it (the name saves as the box loses focus), so Break the lock is back in view
  $('name-input').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } });
  function shareResult() {
    var list = seats();
    shareOrCopy(shareText(list, split(list)), function () { S.copied = true; render(false); setTimeout(function () { S.copied = false; render(false); }, 2000); });
  }
  $('share').addEventListener('click', shareResult);
  $('sum-share').addEventListener('click', shareResult);   // the same share, from inside My summary
  $('open-summary').addEventListener('click', function () { $('summary').hidden = false; renderSummary(); $('close-summary').focus(); });
  $('close-summary').addEventListener('click', function () { $('summary').hidden = true; $('open-summary').focus(); });
  setInterval(function () {
    if (ukKey() !== KEY) { location.reload(); return; } // a new lock at midnight
    if (S.view === 'done') { $('countdown').textContent = untilMidnight(); $('countdown2').textContent = untilMidnight(); }
  }, 1000);
  render(true);
})();
