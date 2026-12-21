/* Pin Lock Rivals
   One five-pin lock a day, the same for everyone (worked out from the UK date).
   You race one rival, live: you both tap Ready, a 3-2-1 starts on both phones, and you each get
   5 attempts in 60 seconds. First to crack it wins the payout for the attempt they cracked it on.
   If neither cracks it, it's a draw and you can both vote for a rematch (a fresh lock, up to 3 a day).
   No rival online? Race a bot. Your very first game is a training race against a bot, with
   How to Play coach cards, and you go again until you beat it. */
(function () {
  'use strict';

  // ---------- rules ----------
  var PINS = 5, HEIGHTS = 6, TURNS = 5, LIMIT = 60000, MAX_VALUE = 1000000, REMATCHES = 3;
  var GRACE = 3000;        // how long to wait for a rival's crack to reach us over the network
  var COUNTDOWN = 3000;    // the 3-2-1
  var LADDER = [null, 'kingpin', 'kingpin', 'elite', 'specialist', 'rookie']; // tier by the attempt you cracked it on
  var PAY = { kingpin: 1000000, elite: 700000, specialist: 350000, rookie: 100000 };
  var LETTER = { kingpin: 'K', elite: 'E', specialist: 'S', rookie: 'R' };
  var EMOJI = { set: '🟧', close: '🟦', wrong: '⬜' };
  var SITE = 'milkshakebez.github.io/pinlockrivals';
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
  function dayBefore(key) { var d = new Date(Date.parse(key + 'T12:00:00Z') - 864e5); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); }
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
  function clockText(ms) { var s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + pad(s % 60); }
  function timeText(ms) { return (ms / 1000).toFixed(1) + 's'; }
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function buzz(p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {} }
  function load(k, d) { try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  var CODE_CHARS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  function newCode() { var s = 'CREW-'; for (var i = 0; i < 4; i++) s += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]; return s; }
  function normCode(raw) { var s = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); if (s.indexOf('CREW') === 0 && s.length === 8) s = s.slice(4); return s.length === 4 && /^[2-9A-HJKMNP-Z]{4}$/.test(s) ? 'CREW-' + s : null; }
  function showCode(code) { return String(code || '').replace(/^CREW-/, ''); }
  function now() { return Date.now(); }

  // player keys: round = you, square = your rival
  var KEYS = [
    '<path fill-rule="evenodd" d="M8 0.8 A5.2 5.2 0 1 1 7.99 0.8 Z M8 4 A2 2 0 1 0 8.01 4 Z"/><path d="M6.6 10.8 H9.4 V23.2 H6.6 Z M9.4 15 H12.2 V17 H9.4 Z M9.4 19.6 H11.2 V21.6 H9.4 Z"/>',
    '<path fill-rule="evenodd" d="M2.6 0.8 H13.4 V10.8 H2.6 Z M6.1 3.9 H9.9 V7.6 H6.1 Z"/><path d="M6.6 10.8 H9.4 V23.2 H6.6 Z M9.4 13.8 H12.6 V15.8 H9.4 Z M9.4 17.6 H10.9 V19.6 H9.4 Z M9.4 21 H12 V23 H9.4 Z"/>',
    '<path fill-rule="evenodd" d="M8 0.4 L12.9 3.2 L12.9 8.8 L8 11.6 L3.1 8.8 L3.1 3.2 Z M8 4.1 A1.9 1.9 0 1 0 8.01 4.1 Z"/><path d="M6.6 11 H9.4 V23.2 H6.6 Z M9.4 16 H11.4 V19 H9.4 Z M9.4 20.4 H12.9 V22.4 H9.4 Z"/>'
  ];
  function keyIcon(v, cls, w, h) { return '<span class="ckw ' + (cls || '') + '" style="width:' + (w || 16) + 'px;height:' + (h || 24) + 'px" aria-hidden="true"><svg class="ck" viewBox="0 0 16 24">' + KEYS[v % 3] + '</svg></span>'; }

  // ---------- profile (this device) ----------
  // ?player=2 gives a tab its own player, so races can be tested with two tabs on one device
  var SLOT = (location.search.match(/[?&]player=(\w{1,8})/) || [])[1];
  var SFX = SLOT ? ':' + SLOT : '';
  var profile = load('dailypin:profile' + SFX, null);
  if (!profile) {
    profile = { uid: 'p-' + Math.random().toString(36).slice(2, 12), name: PLAYER_NAMES[Math.floor(Math.random() * PLAYER_NAMES.length)] + ' ' + (10 + Math.floor(Math.random() * 90)), myCode: newCode() };
    profile.crew = profile.myCode;
  }
  if (location.search.indexOf('training=1') >= 0) { profile.trained = false; profile.coached = false; } // replay the training race (for testing)
  function saveProfile() { save('dailypin:profile' + SFX, profile); }
  saveProfile();

  // ---------- today ----------
  var KEY = ukKey(), STORE = 'dailypin:race:' + KEY + SFX;
  var DAILY_SECRET = lockFrom(rng(hash('dailypin:' + KEY)));
  // today = { crew, mode: 'friend' | 'bot', rival: { uid, name }, round, rounds: { r: { rows, status, clock, ms } } }
  var today = load(STORE, null);
  var record = load('dailypin:record' + SFX, { days: {}, best: 0 }); // days: { 'YYYY-MM-DD': { res: 'win'|'lose'|'draw', att, pay } }

  var S = {
    view: 'lobby',               // lobby, go (3-2-1), play, done
    training: !profile.trained,  // the first game: a practice lock against a bot
    trainLock: null, trainSeed: 0, trainTries: 0,
    goAt: 0, goRound: 0,
    cur: [1, 1, 1, 1, 1], fb: [null, null, null, null, null], sel: -1, turning: false, justTurned: -1,
    members: {}, day: {}, here: {}, svc: null, uid: profile.uid, online: false, offline: false,
    ready: null, msg: '', feed: '', copied: false, coach: -1, decided: null
  };

  function round() { return today && today.rounds ? today.rounds[today.round] : null; }
  function roundKey(r) { return r ? KEY + '.r' + r : KEY; }
  function secretFor(r) {
    if (S.training) return S.trainLock;
    if (!r) return DAILY_SECRET;
    return lockFrom(rng(hash('dailypin:' + KEY + '.r' + r + ':' + today.crew)));
  }
  function saveToday() { if (!S.training) save(STORE, today); }

  // ---------- the clock (pauses only in training, while a coach card is up) ----------
  function elapsed(c) { return c ? c.acc + (c.since ? now() - c.since : 0) : 0; }
  function pause(c) { if (c && c.since) { c.acc = elapsed(c); c.since = null; } }
  function resume(c) { if (c && !c.since) c.since = now(); }

  // ---------- bots: a run of timed attempts ----------
  var ALL = []; (function () { for (var a = 1; a <= HEIGHTS; a++) for (var b = 1; b <= HEIGHTS; b++) for (var c = 1; c <= HEIGHTS; c++) for (var d = 1; d <= HEIGHTS; d++) for (var e = 1; e <= HEIGHTS; e++) ALL.push([a, b, c, d, e]); })();
  function botRun(id, secret, training) {
    var r = rng(hash(id)), rows = [], won = false, t = 0, cands = ALL.slice();
    var sloppy = training ? 1 : 0.15 + r() * 0.35;
    for (var k = 0; k < TURNS && !won; k++) {
      t += training ? 10500 + r() * 1500 : (k === 0 ? 6000 + r() * 4000 : 8000 + r() * 6000);
      if (t > LIMIT - 400) break;
      var g = training && k === TURNS - 1 ? secret.slice()               // the training bot always cracks it on its last attempt
        : ((k === 0 || r() < sloppy) ? ALL[Math.floor(r() * ALL.length)] : cands[Math.floor(r() * cands.length)]);
      var f = grade(g, secret);
      if (training && k < TURNS - 1 && setCount(f) === PINS) { g = g.slice(); g[0] = g[0] % HEIGHTS + 1; f = grade(g, secret); }
      rows.push({ f: f, t: Math.round(t) });
      won = setCount(f) === PINS;
      cands = cands.filter(function (c) { var x = grade(g, c); return x.every(function (v, i) { return v === f[i]; }); });
    }
    return { rows: rows, won: won, name: training ? 'Rookie Bot' : AUTO_NAMES[hash(id + 'n') % AUTO_NAMES.length] };
  }
  var botCache = {};
  function currentBot() {
    var id = S.training ? 'train:' + S.trainSeed : profile.uid + '|' + KEY + '|' + today.round;
    if (!botCache[id]) botCache[id] = botRun(id, secretFor(today.round), S.training);
    return botCache[id];
  }

  // ---------- the two players ----------
  function meSide() {
    var R = round(), rows = R ? R.rows : [], n = rows.length, won = R && R.status === 'won';
    return { me: true, v: 0, name: 'You', status: R ? R.status : 'none', att: n, ms: won ? R.ms : null, tier: won ? LADDER[n] : null,
      set: n ? setCount(rows[n - 1].f) : 0, rows: rows.map(function (x) { return { f: x.f, t: x.t }; }) };
  }
  function rivalSide() {
    var R = round(), e = R ? elapsed(R.clock) : 0;
    if (!today) return { v: 1, name: 'Rival', status: 'none', att: 0, ms: null, tier: null, set: 0, rows: [] };
    if (today.mode === 'bot') {
      var b = currentBot(), seen = b.rows.filter(function (x) { return x.t <= e; }), last = seen[seen.length - 1];
      var won = b.won && seen.length === b.rows.length;
      var lost = !won && (e >= LIMIT || (seen.length === b.rows.length && b.rows.length === TURNS));
      return { bot: true, v: 1, name: b.name, status: R ? (won ? 'won' : (lost ? 'lost' : 'play')) : 'none', att: seen.length, ms: won ? last.t : null,
        tier: won ? LADDER[seen.length] : null, set: last ? setCount(last.f) : 0, rows: seen };
    }
    var rv = today.rival || {}, p = S.day[rv.uid] || {}, rows = (p.f || []).filter(function (x) { return x && x.f; });
    var lastR = rows[rows.length - 1], st = p.status || 'none';
    if (st === 'won' && lastR) return { friend: true, v: 1, name: p.name || rv.name || 'Rival', status: 'won', att: rows.length, ms: lastR.t, tier: LADDER[rows.length], set: PINS, rows: rows };
    // they never finish if they closed the app: once 60s (plus a little) have passed since the start, they're out of time
    if (st !== 'lost' && R && e >= LIMIT + GRACE) st = 'lost';
    if (st === 'none' && R) st = 'play';
    return { friend: true, v: 1, name: p.name || rv.name || 'Rival', status: st, att: rows.length, ms: null, tier: null, set: lastR ? setCount(lastR.f) : 0, rows: rows };
  }
  function isDone(s) { return s.status === 'won' || s.status === 'lost'; }
  function beats(a, b) { return a.status === 'won' && (b.status !== 'won' || a.ms < b.ms || (a.ms === b.ms && a.att < b.att)); }
  // the result, once it's certain: { res: 'win' | 'lose' | 'draw', pay }
  function decide(me, rv) {
    var R = round(); if (!R || me.status === 'play' || me.status === 'none') return null;
    var e = elapsed(R.clock);
    if (!isDone(rv)) {
      // they're still going: if we cracked it and enough time has passed for their earlier crack to reach us, they can't beat us
      if (me.status === 'won' && e >= me.ms + (today.mode === 'bot' ? 0 : GRACE)) return { res: 'win', pay: PAY[me.tier] };
      return null;
    }
    if (beats(me, rv)) return { res: 'win', pay: PAY[me.tier] };
    if (beats(rv, me)) return { res: 'lose', pay: 0 };
    return { res: 'draw', pay: 0 };
  }

  // ---------- counting plays (Supabase "plays" table: who played which race, never the pins) ----------
  function logPlay(d) {
    if (!S.svc || !S.svc.logPlay || !today) return;
    var R = round();
    S.svc.logPlay({ day: roundKey(S.training ? 0 : today.round), mode: S.training ? 'training' : today.mode, result: d ? d.res : null,
      attempts: R ? R.rows.length : 0 }).catch(function (e) { console.warn('Pin Lock Rivals: could not count this play', e); });
  }

  // ---------- record (this device) ----------
  function recordResult(d) {
    if (S.training) return;
    var att = d.res === 'win' ? round().rows.length : 0;
    var prev = record.days[KEY];
    if (prev && prev.round >= today.round) return;
    record.days[KEY] = { res: d.res, att: att, pay: d.pay, round: today.round };
    record.best = Math.max(record.best || 0, streak());
    save('dailypin:record' + SFX, record);
  }
  function streak() {
    var k = record.days[KEY] ? KEY : dayBefore(KEY), n = 0;
    while (record.days[k] && record.days[k].res === 'win') { n++; k = dayBefore(k); }
    return n;
  }

  // ---------- the room: you and your rival ----------
  function rivalMember() {
    var others = Object.keys(S.members).filter(function (u) { return u !== S.uid; })
      .map(function (u) { return { uid: u, name: S.members[u].name, at: S.members[u].joinedAt || 0 }; })
      .sort(function (a, b) { return a.at - b.at; });
    return others[0] || null;
  }
  function rivalHere() { var m = rivalMember(); return m && S.here[m.uid] ? m : null; }

  // ---------- crew service ----------
  var unwatch = [], pres = null, dayWatch = null;
  function watchRoom() {
    unwatch.forEach(function (u) { try { u(); } catch (e) {} }); unwatch = [];
    if (pres) { pres.stop(); pres = null; }
    if (!S.svc) return;
    var code = today ? today.crew : profile.crew;
    unwatch.push(S.svc.watchMembers(code, function (m) { S.members = m || {}; render(); }));
    if (S.svc.presence) {
      pres = S.svc.presence(code, S.uid, function (h) { S.here = h || {}; checkReady(); render(); });
      pres.set({ name: profile.name, ready: S.ready });
    }
    watchDay();
  }
  function watchDay() {
    if (dayWatch) { try { dayWatch(); } catch (e) {} dayWatch = null; }
    if (!S.svc || !today || today.mode !== 'friend') return;
    dayWatch = S.svc.watchDay(today.crew, roundKey(today.round), function (d) { S.day = d || {}; noticeFeed(); render(); });
  }
  function setReady(v) { S.ready = v; if (pres) pres.set({ name: profile.name, ready: v }); }
  function publish() {
    if (!S.svc || S.training || !today || today.mode !== 'friend') return;
    var R = round(); if (!R) return;
    var n = R.rows.length, last = R.rows[n - 1];
    S.svc.publish(today.crew, roundKey(today.round), S.uid, { name: profile.name, turn: n, set: last ? setCount(last.f) : 0, status: R.status, tier: R.status === 'won' ? LADDER[n] : null,
      f: R.rows.map(function (r) { return { f: r.f, t: r.t }; }) }).catch(function (e) {
        console.warn('Pin Lock Rivals: could not save progress', e);
        if (today.round) S.msg = 'Rematches need the latest database setup (see README)';
      });
  }
  var lastFeed = {};
  function noticeFeed() {
    if (!today || !round()) return;
    var rv = rivalSide(), was = lastFeed.status, wasSet = lastFeed.set || 0;
    if (rv.status === 'won' && was !== 'won') S.feed = rv.name + ' cracked it in ' + timeText(rv.ms) + ' (attempt ' + rv.att + ')';
    else if (rv.status === 'lost' && was !== 'lost') S.feed = rv.name + ' is locked out';
    else if (rv.status === 'play' && rv.set > wasSet) S.feed = rv.name + ' has ' + rv.set + ' of 5 pins set';
    lastFeed = { status: rv.status, set: rv.set };
  }
  window.DailyPinCrew.start(profile.uid).then(function (r) {
    S.svc = r.svc; S.uid = r.uid; S.online = r.svc.mode === 'online'; S.offline = !!r.offline;
    var code = today ? today.crew : profile.crew;
    var own = code === profile.myCode ? S.svc.ensureOwn(profile.myCode, S.uid, profile.name) : S.svc.join(code, S.uid, profile.name);
    return Promise.resolve(own).then(function (res) {
      if (res && res.ok === false && !today) { profile.crew = profile.myCode; saveProfile(); return S.svc.ensureOwn(profile.myCode, S.uid, profile.name); }
    });
  }).then(function () { watchRoom(); publish(); render(); }).catch(function (e) { console.warn(e); render(); });

  // ---------- starting a race ----------
  function newTraining() {
    S.trainTries++;
    S.trainSeed = Math.floor(Math.random() * 1e9);
    S.trainLock = lockFrom(rng(S.trainSeed));
    today = { crew: profile.crew, mode: 'bot', round: 0, rounds: {} };
  }
  function countdown(r) {
    today.round = r; S.day = {}; watchDay();   // the new round has no attempts yet
    S.view = 'go'; S.goRound = r; S.goAt = now() + COUNTDOWN; S.decided = null; S.feed = ''; lastFeed = {};
    render(); window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function startRound(r) {
    today.round = r;
    today.rounds[r] = { rows: [], status: 'play', clock: { acc: 0, since: now() }, ms: null };
    S.cur = [1, 1, 1, 1, 1]; S.fb = [null, null, null, null, null]; S.sel = -1; S.justTurned = -1; S.decided = null;
    S.view = 'play'; setReady(null); saveToday(); publish(); logPlay(null);
    if (S.training && !profile.coached) startCoach();
    render(true);
  }
  function breakLock() {
    if (S.view !== 'lobby') return;
    if (S.training) { newTraining(); countdown(0); return; }
    var rv = rivalHere();
    if (rv) {
      // a live race: tap Ready, and it starts when you're both ready
      setReady(S.ready === 'r0' ? null : 'r0'); checkReady(); render(); return;
    }
    raceBot();
  }
  function raceBot() {
    if (S.view !== 'lobby' || S.training) return;
    setReady(null);
    today = { crew: profile.crew, mode: 'bot', round: 0, rounds: {} };
    countdown(0);
  }
  // both ready for the same round: go
  function checkReady() {
    if (!S.ready || S.view === 'go' || S.view === 'play') return;
    var m = rivalMember(); if (!m) return;
    var them = S.here[m.uid];
    if (!them || them.ready !== S.ready) return;
    var r = +S.ready.slice(1);
    if (r === 0) today = { crew: profile.crew, mode: 'friend', rival: { uid: m.uid, name: m.name || them.name }, round: 0, rounds: {} };
    countdown(r);
  }

  // ---------- playing ----------
  function tap(i) {
    var R = round();
    if (S.view !== 'play' || !R || R.status !== 'play' || S.turning) return;
    S.cur[i] = S.cur[i] % HEIGHTS + 1; S.fb[i] = null; S.sel = i; S.justTurned = -1;
    if (S.coach >= 0 && COACH[S.coach].wait === 'pin') nextCoach();
    render(true);
  }
  function turn() {
    var R = round();
    if (S.view !== 'play' || !R || R.status !== 'play' || S.turning) return;
    var f = grade(S.cur, secretFor(today.round)), prev = R.rows.length ? setCount(R.rows[R.rows.length - 1].f) : 0, nowSet = setCount(f);
    var t = Math.round(elapsed(R.clock));
    R.rows.push({ g: S.cur.slice(), f: f, t: t });
    var status = nowSet === PINS ? 'won' : (R.rows.length >= TURNS ? 'lost' : 'play');
    S.fb = f.slice(); S.sel = -1; S.turning = true; S.justTurned = R.rows.length - 1;
    buzz(status === 'won' ? [40, 40, 120] : 30);
    render(true);
    setTimeout(function () {
      S.turning = false; R.status = status;
      if (status === 'won') R.ms = t;
      if (status !== 'play') S.view = 'done';
      saveToday(); publish(); render(true);
      if (S.coach >= 0 && COACH[S.coach].wait === 'turn') setTimeout(nextCoach, 250);
    }, 380);
  }
  function timeUp(beaten) {
    var R = round(); if (!R || R.status !== 'play') return;
    R.status = 'lost'; R.beaten = !!beaten; S.view = 'done'; S.turning = false;
    buzz([80, 60, 80]); saveToday(); publish(); render(true);
  }

  // ---------- after the race ----------
  function voteRematch() {
    var d = S.decided; if (!d || d.res !== 'draw' || today.round >= REMATCHES) return;
    var r = today.round + 1;
    if (today.mode === 'bot') { countdown(r); return; }
    setReady(S.ready === 'r' + r ? null : 'r' + r); checkReady(); render();
  }
  function trainingNext() {
    if (S.decided && S.decided.res === 'win') { S.training = false; today = load(STORE, null); S.view = today ? 'done' : 'lobby'; render(true); return; }
    newTraining(); countdown(0);
  }

  // ---------- How to Play coach ----------
  var COACH = [
    { el: ['clock'], k: 'The clock', h: '60 seconds, 5 attempts', p: 'You get 5 attempts to open the lock, and 60 seconds for all of them. The clock is paused while these cards are up.' },
    { el: ['crew-strip'], k: 'Your rival', h: 'Keep an eye on them', p: 'This is your rival. Their orange squares show how many pins they’ve set. You never see their heights, and they never see yours.' },
    { el: ['rows'], k: 'Set the pins', h: 'Tap a pin to raise it', p: 'Each pin goes 1 to 6, then back to 1. The lock drawing above moves with it. Tap one now.', wait: 'pin' },
    { el: ['log', 'turn'], k: 'Test your guess', h: 'Turn the key', p: 'Set the pins how you like, then turn the key to see how close you are.', wait: 'turn' },
    { el: ['log'], k: 'Read the pins', h: 'Orange, blue, dashed', p: '<b class="hl hl--set">Orange</b> = the right height. <b class="hl hl--close">Blue frame</b> = one away, up or down. <b class="hl hl--wrong">Dashed</b> = two or more away. Your next attempt starts from this guess, so change only what’s wrong.', go: 'Start the clock' }
  ];
  function startCoach() { S.coach = 0; pause(round().clock); }
  function nextCoach() {
    S.coach++;
    if (S.coach >= COACH.length) { S.coach = -1; profile.coached = true; saveProfile(); resume(round().clock); }
    render(false);
  }
  var lit = [];
  function renderCoach() {
    lit.forEach(function (el) { el.classList.remove('coach-on'); }); lit = [];
    var on = S.coach >= 0 && S.view === 'play';
    $('coach').hidden = !on; $('coach-dim').hidden = !on;
    if (!on) return;
    var c = COACH[S.coach];
    $('coach-k').textContent = 'How to play · ' + (S.coach + 1) + ' of ' + COACH.length;
    $('coach-h').textContent = c.h; $('coach-p').innerHTML = c.p;
    $('coach-ok').hidden = !!c.wait; $('coach-ok').textContent = c.go || 'Got it';
    c.el.forEach(function (id) { var el = $(id); if (el) { el.classList.add('coach-on'); lit.push(el); } });
    var first = lit[0]; if (!first) return;
    var box = first.getBoundingClientRect(), lastBox = lit[lit.length - 1].getBoundingClientRect();
    // cards sit at whichever end of the screen is clear of what they point at
    var mid = (box.top + lastBox.bottom) / 2;
    $('coach').classList.toggle('is-top', mid > window.innerHeight * 0.5);
  }
  function scrollCoach() {
    if (S.coach < 0 || !lit[0]) return;
    var top = lit[0].getBoundingClientRect().top + window.scrollY, bottom = lit[lit.length - 1].getBoundingClientRect().bottom + window.scrollY;
    var cardH = $('coach').offsetHeight + 24, view = window.innerHeight - cardH;
    var atTop = $('coach').classList.contains('is-top');
    var y = atTop ? bottom - window.innerHeight + 16 : top - 16;
    if (bottom - top > view) y = top - (atTop ? cardH : 16);
    window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
  }

  // ---------- room actions ----------
  function join(raw) {
    var code = normCode(raw);
    if (!code) return setMsg('Rival codes are 4 letters and numbers, like 7Q4K');
    if (code === profile.myCode) return setMsg('That’s your own code');
    if (code === profile.crew) return setMsg('You’re already in that race room');
    if (!S.svc) return setMsg('Still connecting, try again in a moment');
    S.svc.join(code, S.uid, profile.name).then(function (res) {
      if (!res.ok) return setMsg((res.reason === 'That crew is full' ? 'That rival already has an opponent' : 'No rival with that code') + (S.online ? '' : '. In test mode, codes only work between tabs on this device'));
      S.svc.leave(profile.crew, S.uid);
      profile.crew = code; saveProfile(); $('join-input').value = ''; setMsg(''); setReady(null); watchRoom();
    }, function () { setMsg('Couldn’t reach the game server, try again'); });
  }
  function leave() {
    if (!S.svc || profile.crew === profile.myCode) return;
    S.svc.leave(profile.crew, S.uid);
    profile.crew = profile.myCode; saveProfile(); setReady(null);
    S.svc.ensureOwn(profile.myCode, S.uid, profile.name).then(watchRoom);
  }
  function rename(v) {
    var name = String(v || '').replace(/\s+/g, ' ').trim().slice(0, 14);
    if (!name || name === profile.name) { $('name-input').value = profile.name; return; }
    profile.name = name; saveProfile();
    if (S.svc) S.svc.rename(profile.crew, S.uid, name);
    if (pres) pres.set({ name: name, ready: S.ready });
    setMsg('Name saved ✓');
    setTimeout(function () { if (S.msg === 'Name saved ✓') setMsg(''); }, 2000);
  }
  function setMsg(m) { S.msg = m; render(false); }
  function shareOrCopy(text, done) {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) { navigator.share({ text: text }).catch(function () {}); return; }
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, done); else done();
  }
  function shareText(me, rv, d) {
    var lines = ['Pin Lock Rivals Nº ' + dayNo() + (today.round ? ' · Rematch ' + today.round : '')];
    lines = lines.concat(round().rows.map(function (r) { return r.f.map(function (x) { return EMOJI[x]; }).join(''); }));
    lines.push('Me ' + (me.status === 'won' ? timeText(me.ms) + ' (' + me.att + '/5)' : 'X/5') + ' vs ' + rv.name + ' ' + (rv.status === 'won' ? timeText(rv.ms) + ' (' + rv.att + '/5)' : 'X/5'));
    lines.push(d.res === 'win' ? 'I won ' + money(d.pay) : (d.res === 'lose' ? rv.name + ' won it' : 'Draw'));
    lines.push(SITE);
    return lines.join('\n');
  }

  // ---------- render ----------
  function render(rowsChanged) {
    var R = round(), me = meSide(), rv = rivalSide();
    var lobby = S.view === 'lobby', go = S.view === 'go', play = S.view === 'play', done = S.view === 'done';
    if (done && !S.decided) { S.decided = decide(me, rv); if (S.decided) { recordResult(S.decided); logPlay(S.decided); setReady(null); rowsChanged = true; } }
    var d = S.decided, settled = done && !!d;
    var n = R ? R.rows.length : 0, won = me.status === 'won';
    var secret = R ? secretFor(today.round) : DAILY_SECRET;

    // header and footer
    $('hud-left').textContent = S.training ? 'Training' : 'Nº ' + dayNo() + ' · ' + ukDate() + (today && today.round ? ' · R' + today.round : '');
    var rm = rivalMember();
    $('hud-right-k').firstChild.nodeValue = lobby ? 'Rival' : (play ? 'Attempt' : 'You');
    $('hud-right').textContent = lobby ? (S.training ? 'Rookie Bot' : (rm ? rm.name : 'Bot')) : (go ? '…' : (play ? Math.min(n + 1, 5) + ' of 5' : (settled ? (d.res === 'win' ? 'Won' : (d.res === 'lose' ? 'Lost' : 'Draw')) : (won ? 'Cracked' : 'Locked'))));
    $('foot-left').textContent = S.training ? 'Training' : 'Room ' + showCode(today ? today.crew : profile.crew);
    $('foot-right').textContent = lobby ? 'New lock at midnight' : (settled ? (d.res === 'draw' ? 'Draw' : 'First to crack it wins') : 'First to crack it wins');

    // which parts show
    $('intro').hidden = !lobby; $('alt-btn').hidden = true; // the lobby shows it when a rival is online
    $('crew-card').hidden = !lobby || S.training; $('break').hidden = !lobby; $('htp-link').hidden = !lobby;
    // the race (3-2-1, playing, waiting on your rival) fits on one screen with no scrolling
    document.body.classList.toggle('is-race', go || play || (done && !settled));
    document.body.classList.toggle('is-report', settled); // wide screens lay the report out in two columns
    $('crew-strip').hidden = !(go || play || (done && !settled));
    $('clock').hidden = !(go || play || (done && !settled));
    $('go').hidden = !go;
    $('stage').hidden = settled;
    $('log').hidden = !play; $('turn').hidden = !play;
    $('waiting').hidden = !(done && !settled);
    $('report').hidden = !settled;

    // lock drawing
    var lock = $('lock'), fresh = lobby || go;
    for (var i = 0; i < PINS; i++) {
      var h = fresh ? 1 : S.cur[i];
      var top = (!fresh && (S.fb[i] === 'set' || won)) ? 110 : 150 - (h - 1) * 7; // height 6 still sits just below the shear line
      lock.style.setProperty('--t' + i, top + 'px');
      lock.style.setProperty('--s' + i, ((top - 54) / 96).toFixed(3));
      lock.setAttribute('data-f' + i, fresh ? 'none' : (won ? 'set' : (S.fb[i] || 'none')));
    }
    lock.setAttribute('data-sel', play ? S.sel : -1);
    lock.classList.toggle('is-turning', S.turning);
    lock.classList.toggle('is-open', won && done);
    var setNow = setCount(S.fb);
    $('stage-cap').textContent = S.training ? 'Practice' : (today && today.round && !lobby ? 'Rematch lock R' + today.round : 'Lock V-05') + (fresh ? '' : ' · cut-away');
    $('sel-text').textContent = fresh ? 'Heist Max. Value ' + money(MAX_VALUE) : (play ? (S.sel >= 0 ? 'Pin 0' + (S.sel + 1) + ' · height ' + S.cur[S.sel] : 'Tap a pin below') : 'Combination ' + secret.join(' '));
    $('dwg').textContent = 'DWG ' + dayNo() + '-L';
    $('overstamp').hidden = !done;
    $('overstamp-text').className = 'stamp stamp--lg t-' + (won ? (me.tier || 'kingpin') : 'locked');
    $('overstamp-text').textContent = won ? 'Lock open' : (R && R.beaten ? 'Beaten' : (R && elapsed(R.clock) >= LIMIT && n < TURNS ? 'Time’s up' : 'Locked out'));
    var status, cls = 'status';
    if (lobby) status = S.training ? 'Training race' : 'Ready when you are';
    else if (go) status = 'Get ready';
    else if (done) { status = won ? 'Cracked in ' + timeText(me.ms) : (R && R.beaten ? 'Beaten to it' : 'Locked out · alarm raised'); cls += won ? ' is-win' : ' is-alarm'; }
    else if (S.turning) status = 'Turning the key…';
    else if (n === 0) status = 'Set the pins, then turn';
    else { status = setNow + ' of 5 on the shear line'; if (setNow) cls += ' is-ok'; }
    $('status').className = cls; $('status-text').textContent = status;
    lock.setAttribute('aria-label', 'Lock cut-away. ' + status + '.');
    $('tumbler').className = 'tbw pt-tb tb--idle';

    if (lobby) renderLobby();
    if (go || play || (done && !settled)) { renderStrip(me, rv); renderClock(); }
    if (play) {
      if (rowsChanged) renderRows();
      $('turn').disabled = S.turning;
      $('turn-eyebrow').textContent = 'Attempt ' + Math.min(n + 1, 5) + ' of 5 · crack it now for ' + shortMoney(PAY[LADDER[Math.min(n + 1, 5)]]);
    }
    if (done && !settled) renderWaiting(me, rv);
    if (settled) renderReport(me, rv, d);
    if (!$('summary').hidden) renderSummary();
    renderCoach();
  }

  function renderLobby() {
    var rm = rivalMember(), here = rivalHere();
    $('intro-k').textContent = S.training ? 'Your first race · a practice lock' : 'Today’s lock · 5 pins · 5 attempts · 60 seconds';
    $('intro-h').textContent = S.training ? 'Training job' : 'Pin Lock Rivals';
    $('intro-note').hidden = !S.training;
    $('intro-note').textContent = S.training ? 'Beat the Rookie Bot to unlock the daily race. Cards will walk you through the game as you play, and the clock pauses while you read them.' : '';
    $('alt-btn').hidden = true;
    if (S.training) {
      $('break-label').textContent = 'Start training';
      $('break-eyebrow').textContent = 'You vs Rookie Bot · first to crack it wins';
      $('break').classList.remove('is-waiting');
      return;
    }
    // the race card: you, your rival (or the bot)
    var meChip = '<div class="cr-chip is-on">' + keyIcon(0, '', 14, 21) + '<span class="cr-chip__n">You</span>' + (S.ready === 'r0' ? '<span class="cr-chip__s">Ready</span>' : '') + '</div>';
    var rvChip = rm ? '<div class="cr-chip' + (here ? ' is-on' : ' is-off') + '">' + keyIcon(1, '', 14, 21) + '<span class="cr-chip__n">' + esc(rm.name || 'Rival') + '</span><span class="cr-chip__s">' + (here ? (here && S.here[rm.uid].ready === 'r0' ? 'Ready' : 'Online') : 'Offline') + '</span></div>'
      : '<div class="cr-chip is-auto">' + keyIcon(1, '', 14, 21) + '<span class="cr-chip__n">Bot</span><span class="cr-chip__s">No rival yet</span></div>';
    $('chips').innerHTML = meChip + '<span class="cr-vs">vs</span>' + rvChip;
    var own = profile.crew === profile.myCode, note;
    if (!rm) note = 'Share your code, or type in a friend’s, to race them live. No rival yet? Race a bot.';
    else if (!here) note = rm.name + ' is offline. You can both race when you’re in the game at the same time, or race a bot now.';
    else if (S.ready === 'r0') note = 'Waiting for ' + rm.name + ' to tap Ready. The race starts on both phones at once.';
    else if (S.here[rm.uid].ready === 'r0') note = rm.name + ' is ready. Tap Ready to start the race.';
    else note = rm.name + ' is here. Tap Ready, and the race starts when you’re both ready.';
    if (S.svc && !S.online) note += S.offline ? ' Online races couldn’t connect, so codes only work on this device right now.' : ' Test mode: codes only connect tabs on this device (add ?player=2 to the address for a second player).';
    $('crew-note').textContent = note;
    var ni = $('name-input'); if (document.activeElement !== ni) ni.value = profile.name;
    $('code-label').textContent = own ? 'My Rival Code' : 'Joined room';
    $('code-value').textContent = showCode(profile.crew);
    $('code-btn').textContent = own ? (S.copied ? 'Copied ✓' : 'Copy') : 'Leave';
    $('join-form').hidden = !own;
    $('crew-msg').hidden = !S.msg; $('crew-msg').textContent = S.msg;
    // the big button
    if (here) {
      var mine = S.ready === 'r0';
      $('break-label').textContent = mine ? 'Ready ✓' : 'Ready';
      $('break-eyebrow').textContent = mine ? 'Waiting for ' + here.name + ' · tap to cancel' : 'Live race vs ' + here.name + ' · first to crack it wins';
      $('break').classList.toggle('is-waiting', mine);
      $('alt-btn').hidden = false;
    } else {
      $('break-label').textContent = 'Break the lock';
      $('break-eyebrow').textContent = 'Race a bot · first to crack it wins';
      $('break').classList.remove('is-waiting');
    }
  }

  function sideLine(s) {
    if (s.status === 'none') return 'Ready';
    if (s.status === 'won') return 'Cracked · ' + timeText(s.ms);
    if (s.status === 'lost') return 'Locked out';
    return 'Attempt ' + Math.min(s.att + 1, 5) + ' · ' + s.set + ' set';
  }
  function keyState(s) {
    if (s.status === 'won') return 'is-cracked t-' + s.tier;
    if (s.status === 'lost') return 'is-locked';
    if (s.status === 'play' && s.att === TURNS - 1) return 'is-tense';
    return '';
  }
  function renderStrip(me, rv) {
    $('crew-cols').innerHTML = [me, rv].map(function (s) {
      var pins = ''; for (var k = 0; k < PINS; k++) pins += '<span class="cr-pin' + (k < s.set ? ' is-set' : '') + '"></span>';
      var tag = s.status === 'won' ? '<span class="cr-tag">' + LETTER[s.tier] + '</span>' : (s.bot ? '<span class="cr-tag cr-tag--auto">BOT</span>' : '');
      return '<div class="cr-p' + (s.me ? ' is-you' : '') + '" role="listitem"><div class="cr-name">' + keyIcon(s.v, keyState(s)) + '<span>' + esc(s.name) + '</span></div>' +
        '<div class="cr-pins" aria-hidden="true">' + pins + '</div><div class="cr-line"><span class="micro">' + sideLine(s) + '</span>' + tag + '</div></div>';
    }).join('');
    $('crew-feed').hidden = !S.feed; $('crew-feed-text').textContent = S.feed;
  }
  function renderClock() {
    var R = round(), go = S.view === 'go';
    var left = go ? LIMIT : (R ? (R.status === 'won' ? LIMIT - R.ms : LIMIT - elapsed(R.clock)) : LIMIT);
    if (R && R.status === 'lost') left = Math.max(0, LIMIT - (R.rows.length ? R.rows[R.rows.length - 1].t : LIMIT));
    if (R && R.status === 'lost' && elapsed(R.clock) >= LIMIT && R.rows.length < TURNS) left = 0;
    left = Math.max(0, left);
    $('clock-t').textContent = clockText(left);
    $('clock-fill').style.transform = 'scaleX(' + (left / LIMIT).toFixed(4) + ')';
    var hot = !go && R && R.status === 'play' && left <= 10000;
    $('clock').classList.toggle('is-hot', !!hot);
    $('clock').classList.toggle('is-paused', !!(R && !R.clock.since && R.status === 'play'));
    var n = R ? R.rows.length : 0;
    $('clock-cap').textContent = go ? 'Time left · 5 attempts' : (R && R.status === 'play' ? (R.clock.since ? 'Time left · ' + (TURNS - n) + (TURNS - n === 1 ? ' attempt' : ' attempts') + ' left' : 'Clock paused') : (R && R.status === 'won' ? 'Your time · ' + timeText(R.ms) : 'Your clock'));
    if (go) { var s = Math.ceil((S.goAt - now()) / 1000); $('go-n').textContent = s > 0 ? s : 'Go'; $('go-cap').textContent = today && today.round ? 'Rematch ' + today.round + ' · fresh lock' : (S.training ? 'Training · practice lock' : 'Race starts in'); }
  }
  function renderWaiting(me, rv) {
    var R = round(), e = elapsed(R.clock);
    $('wait-head').textContent = 'Waiting on ' + rv.name;
    $('wait-t').textContent = rv.status === 'play' ? clockText(LIMIT - e) + ' left' : '';
    $('wait-note').textContent = me.status === 'won'
      ? 'You cracked it in ' + timeText(me.ms) + '. Checking ' + rv.name + ' didn’t get there first…'
      : 'You’re locked out. If ' + rv.name + ' runs out of time too, it’s a draw and you can vote for a rematch.';
  }

  function renderReport(me, rv, d) {
    $('rep-head').textContent = (S.training ? 'Training report' : 'Race report · ' + ukDate()) + (today.round ? ' · Rematch ' + today.round : '');
    var v = $('rep-verdict');
    v.textContent = d.res === 'win' ? 'You win' : (d.res === 'lose' ? 'You lose' : 'Draw');
    v.className = 'stamp stamp--lg t-' + (d.res === 'win' ? (me.tier || 'kingpin') : 'locked');
    $('rep-rows').innerHTML = [me, rv].map(function (s) {
      // a rival who was still going when you cracked it was simply too slow
      var slow = s.status === 'play' || s.status === 'none';
      var stamp = s.status === 'won' ? '<span class="stamp t-' + s.tier + ' stamp--sm">' + cap(s.tier) + '</span>' : '<span class="stamp t-locked stamp--sm">' + (slow ? 'Too slow' : (s.me && round().beaten ? 'Beaten' : 'Locked')) + '</span>';
      return '<div class="cr-row"><span class="cr-row__who">' + keyIcon(s.v, slow ? '' : keyState(s)) + '<span class="cr-row__n">' + esc(s.name) + '</span></span>' + stamp +
        '<span class="cr-row__v">' + (s.status === 'won' ? timeText(s.ms) : '–') + '<span>' + (s.status === 'won' ? 'attempt ' + s.att + '/5' : (slow ? 'beaten to it' : 'no crack')) + '</span></span></div>';
    }).join('');
    $('rep-math').textContent = d.res === 'draw' ? 'Nobody cracked it' : 'First to crack it takes the payout';
    $('rep-bonus').textContent = '';
    $('rep-stamp').className = 'stamp t-' + (d.pay ? 'kingpin' : 'locked');
    $('rep-stamp').textContent = S.training ? 'Practice' : 'Your take';
    $('rep-cut').textContent = money(d.pay);
    $('rep-grids').innerHTML = [me, rv].map(function (s) {
      var g = s.rows.map(function (r) { return '<div class="grid__row">' + r.f.map(function (x) { return '<span class="sq is-' + x + '"></span>'; }).join('') + '</div>'; }).join('');
      return '<div class="cr-grid"><div class="grid">' + (g || '<span class="micro">No turns</span>') + '</div><span class="micro"><b>' + esc(s.name) + ' · ' + (s.status === 'won' ? s.att : 'X') + '/5</b></span></div>';
    }).join('');
    // training: go again until you beat the bot
    $('train-card').hidden = !S.training;
    if (S.training) {
      var beat = d.res === 'win';
      $('train-k').textContent = beat ? 'Training complete' : 'Training · attempt ' + S.trainTries;
      $('train-text').textContent = beat ? 'You beat the Rookie Bot, so the daily race is unlocked. Race a friend live, or a bot if nobody’s around.'
        : (d.res === 'draw' ? 'Nobody cracked it. You need to beat the bot to unlock the daily race, so go again on a new practice lock.' : 'The Rookie Bot got there first. Keep going until you beat it: you get a new practice lock each time.');
      $('train-label').textContent = beat ? 'Go to today’s race' : 'Go again';
      $('train-eyebrow').textContent = beat ? 'Daily race unlocked' : 'New lock · 60 seconds';
      if (beat && !profile.trained) { profile.trained = true; saveProfile(); }
    }
    // a draw: vote for a rematch
    var canRematch = !S.training && d.res === 'draw' && today.round < REMATCHES;
    $('rematch').hidden = !canRematch;
    if (canRematch) {
      var r = today.round + 1, mine = S.ready === 'r' + r, m = rivalMember(), them = today.mode === 'friend' && m && S.here[m.uid];
      $('rematch-left').textContent = (REMATCHES - today.round) + (REMATCHES - today.round === 1 ? ' rematch left' : ' rematches left');
      if (today.mode === 'bot') $('rematch-note').textContent = rv.name + ' is always up for a rematch. You get a fresh lock and a new 60 seconds.';
      else if (!them) $('rematch-note').textContent = rv.name + ' has left the game. If they come back, you can both vote for a rematch.';
      else if (mine) $('rematch-note').textContent = 'You voted. Waiting for ' + rv.name + ' to vote too…';
      else if (them.ready === 'r' + r) $('rematch-note').textContent = rv.name + ' voted for a rematch. Vote too and it starts straight away.';
      else $('rematch-note').textContent = 'Vote for a rematch. When you both vote, you get a fresh lock and a new 60 seconds.';
      $('rematch-label').textContent = today.mode === 'bot' ? 'Rematch' : (mine ? 'Voted ✓' : 'Vote rematch');
      $('rematch-eyebrow').textContent = mine ? 'Tap to take your vote back' : 'New lock · 60 seconds';
    } else if (!S.training && d.res === 'draw') {
      $('rep-bonus').textContent = 'No rematches left today';
    }
    $('share').hidden = S.training; $('open-summary').hidden = S.training; $('next-box').hidden = S.training; $('play-other').hidden = S.training; $('other-games').hidden = S.training;
    $('grids-card').hidden = false;
    $('countdown').textContent = untilMidnight();
    $('share-label').textContent = S.copied ? 'Copied ✓' : 'Share result';
  }

  function renderSummary() {
    var days = Object.keys(record.days), wins = days.filter(function (k) { return record.days[k].res === 'win'; });
    $('st-played').textContent = days.length;
    $('st-rate').textContent = days.length ? Math.round(wins.length / days.length * 100) + '%' : '–';
    $('st-streak').textContent = streak();
    $('st-crew').textContent = record.best || 0;
    var dist = [0, 0, 0, 0, 0], fails = days.length - wins.length;
    wins.forEach(function (k) { var a = record.days[k].att; if (a >= 1 && a <= 5) dist[a - 1]++; });
    var mx = Math.max.apply(null, dist.concat([fails, 1])), t = record.days[KEY];
    var rowsH = dist.map(function (v, i) { return distRow(String(i + 1), v, mx, t && t.res === 'win' && t.att === i + 1, false); });
    rowsH.push(distRow('×', fails, mx, t && t.res !== 'win', true));
    $('dist').innerHTML = rowsH.join('');
    var haul = days.reduce(function (s, k) { return s + (record.days[k].pay || 0); }, 0);
    $('haul-total').textContent = shortMoney(haul);
    $('haul-sub').textContent = wins.length + (wins.length === 1 ? ' race won' : ' races won');
    $('countdown2').textContent = untilMidnight();
    $('sum-share-label').textContent = S.copied ? 'Copied ✓' : 'Share result';
    $('sum-share').hidden = !(today && S.decided);
  }
  function distRow(label, v, mx, isToday, fail) {
    return '<div class="dist__row"><span class="dist__l">' + label + '</span><div class="dist__track"><div class="dist__bar' + (fail ? ' is-fail' : '') + (isToday ? ' is-today' : '') + '" style="width:' + Math.max(8, v / mx * 100) + '%">' + v + '</div></div></div>';
  }

  var LABEL = { set: 'set', close: 'one off', wrong: 'two or more off' };
  function renderRows() {
    var R = round(), rows = R ? R.rows : [], n = rows.length, html = '';
    for (var r = 0; r < TURNS; r++) {
      var row = rows[r], isCur = R && R.status === 'play' && r === n;
      html += '<div class="pt-row"><span class="pt-row__l">Try ' + (r + 1) + '</span>';
      for (var p = 0; p < PINS; p++) {
        if (row) html += '<button type="button" class="pt-cell is-' + row.f[p] + (r === S.justTurned ? ' is-new' : '') + '" disabled aria-label="Pin ' + (p + 1) + ' height ' + row.g[p] + ', ' + LABEL[row.f[p]] + '">' + row.g[p] + '</button>';
        else if (isCur) html += '<button type="button" class="pt-cell is-cur' + (S.sel === p ? ' is-sel' : '') + '" data-pin="' + p + '" aria-label="Pin ' + (p + 1) + ' height ' + S.cur[p] + '. Tap to raise">' + S.cur[p] + '</button>';
        else html += '<button type="button" class="pt-cell is-empty" disabled aria-label="Attempt ' + (r + 1) + ' not used"></button>';
      }
      html += '</div>';
    }
    $('rows').innerHTML = html;
  }

  // ---------- coming back to a race already under way today ----------
  if (today && !S.training) {
    // closed during a 3-2-1: go back to the last round that actually started
    if (!round() && today.rounds) { var ks = Object.keys(today.rounds).map(Number); if (ks.length) today.round = Math.max.apply(null, ks); }
    var R0 = round();
    if (R0) {
      S.view = R0.status === 'play' ? 'play' : 'done';
      if (R0.rows.length) { var last = R0.rows[R0.rows.length - 1]; S.cur = last.g.slice(); S.fb = last.f.slice(); }
      if (R0.status === 'play' && elapsed(R0.clock) >= LIMIT) { R0.status = 'lost'; S.view = 'done'; saveToday(); }
    } else today = null;
  }

  // ---------- wire up ----------
  $('break').addEventListener('click', breakLock);
  $('alt-btn').addEventListener('click', raceBot);
  $('rows').addEventListener('click', function (e) {
    var b = e.target.closest('[data-pin]'); if (!b) return;
    var p = b.getAttribute('data-pin'); tap(+p);
    var again = $('rows').querySelector('[data-pin="' + p + '"]'); if (again) again.focus();
  });
  $('turn').addEventListener('click', turn);
  $('coach-ok').addEventListener('click', nextCoach);
  $('rematch-btn').addEventListener('click', voteRematch);
  $('train-btn').addEventListener('click', trainingNext);
  $('code-btn').addEventListener('click', function () {
    if (profile.crew !== profile.myCode) return leave();
    shareOrCopy('Race me on Pin Lock Rivals. My rival code: ' + showCode(profile.myCode) + ' · ' + SITE, function () { S.copied = true; render(false); setTimeout(function () { S.copied = false; render(false); }, 2000); });
  });
  $('join-form').addEventListener('submit', function (e) { e.preventDefault(); join($('join-input').value); });
  $('name-input').addEventListener('change', function (e) { rename(e.target.value); });
  $('name-input').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } });
  function shareResult() {
    if (!S.decided) return;
    shareOrCopy(shareText(meSide(), rivalSide(), S.decided), function () { S.copied = true; render(false); setTimeout(function () { S.copied = false; render(false); }, 2000); });
  }
  $('share').addEventListener('click', shareResult);
  $('sum-share').addEventListener('click', shareResult);
  $('open-summary').addEventListener('click', function () { $('summary').hidden = false; renderSummary(); $('close-summary').focus(); });
  $('close-summary').addEventListener('click', function () { $('summary').hidden = true; $('open-summary').focus(); });
  function openHtp() { $('htp').hidden = false; $('close-htp').focus(); var R = round(); if (S.view === 'play' && S.training && R) pause(R.clock); }
  function closeHtp() { $('htp').hidden = true; var R = round(); if (S.view === 'play' && S.training && R && S.coach < 0) resume(R.clock); render(false); }
  $('help-btn').addEventListener('click', openHtp);
  $('htp-link').addEventListener('click', openHtp);
  $('close-htp').addEventListener('click', closeHtp);
  $('htp-ok').addEventListener('click', closeHtp);
  var lastCoach = -2;
  // the race clock: ticks ten times a second
  setInterval(function () {
    if (S.view === 'go') {
      if (now() >= S.goAt) startRound(S.goRound); else renderClock();
    } else if (S.view === 'play') {
      var R = round();
      var rvNow = R && R.status === 'play' && !S.turning ? rivalSide() : null;
      if (rvNow && elapsed(R.clock) >= LIMIT) timeUp();
      // first to crack it wins: once your rival has cracked it faster than you can now, your race is over
      else if (rvNow && rvNow.status === 'won' && elapsed(R.clock) >= rvNow.ms) { noticeFeed(); timeUp(true); }
      else if (today.mode === 'bot') { var before = lastFeed.status + ':' + lastFeed.set; noticeFeed(); if (before !== lastFeed.status + ':' + lastFeed.set) render(false); else renderClock(); }
      else renderClock();
    } else if (S.view === 'done' && !S.decided) {
      if (today.mode === 'bot') noticeFeed();
      render(false);
    }
    if (S.coach !== lastCoach) { lastCoach = S.coach; if (S.coach >= 0) setTimeout(scrollCoach, 30); }
  }, 100);
  setInterval(function () {
    if (ukKey() !== KEY && S.view !== 'play' && S.view !== 'go') { location.reload(); return; } // a new lock at midnight
    if (S.view === 'done') { $('countdown').textContent = untilMidnight(); $('countdown2').textContent = untilMidnight(); }
  }, 1000);
  window.addEventListener('resize', function () { if (S.coach >= 0) renderCoach(); });
  render(true);
})();
