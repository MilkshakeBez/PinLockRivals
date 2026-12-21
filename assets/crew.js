/* Pin Lock Rivals: crew service.
   One small interface, two back ends:
   - Supabase, when assets/config.js holds your project URL and key: friends on different phones.
   - Local, otherwise: crews live in this browser's storage and sync between tabs (for testing).
   What the game sees (the same from both):
     members of a crew:        { uid: { name, joinedAt } }
     a crew's progress today:  { uid: { name, turn, set, status, tier, f } }   (f = [{ f: feedback, t: ms }] per attempt, never heights)
     who is here right now:    presence(code, uid, cb) -> { set({ name, ready }), stop() }, cb({ uid: { name, ready } })
   A "crew" is now a room of two rivals. The code format (CREW-XXXX) is unchanged so saved codes keep working.
*/
(function () {
  'use strict';
  var MAX = 2;

  // ---------- local back end ----------
  function LocalService() {
    var KEY = 'dailypin:svc';
    var listeners = [];
    function read() { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { return {}; } }
    function write(db) { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {} notify(); }
    function notify() { listeners.forEach(function (l) { l(); }); }
    window.addEventListener('storage', function (e) { if (e.key === KEY) notify(); });
    function crew(db, code) { db.crews = db.crews || {}; db.crews[code] = db.crews[code] || { members: {}, days: {} }; return db.crews[code]; }
    function watch(fn) { listeners.push(fn); fn(); return function () { listeners = listeners.filter(function (l) { return l !== fn; }); }; }
    return {
      mode: 'local',
      init: function (uid) { return Promise.resolve(uid); },
      ensureOwn: function (code, uid, name) {
        var db = read(), c = crew(db, code);
        c.members[uid] = { name: name, joinedAt: (c.members[uid] && c.members[uid].joinedAt) || Date.now() };
        write(db); return Promise.resolve();
      },
      join: function (code, uid, name) {
        var db = read();
        if (!db.crews || !db.crews[code]) return Promise.resolve({ ok: false, reason: 'No crew with that code' });
        var c = db.crews[code];
        if (!c.members[uid] && Object.keys(c.members).length >= MAX) return Promise.resolve({ ok: false, reason: 'That crew is full' });
        c.members[uid] = { name: name, joinedAt: (c.members[uid] && c.members[uid].joinedAt) || Date.now() };
        write(db); return Promise.resolve({ ok: true });
      },
      leave: function (code, uid) {
        var db = read();
        if (db.crews && db.crews[code]) { delete db.crews[code].members[uid]; write(db); }
        return Promise.resolve();
      },
      rename: function (code, uid, name) {
        var db = read(), c = crew(db, code);
        if (c.members[uid]) { c.members[uid].name = name; write(db); }
        return Promise.resolve();
      },
      watchMembers: function (code, cb) {
        return watch(function () { var db = read(); cb((db.crews && db.crews[code] && db.crews[code].members) || {}); });
      },
      watchDay: function (code, day, cb) {
        return watch(function () { var db = read(); cb((db.crews && db.crews[code] && db.crews[code].days && db.crews[code].days[day]) || {}); });
      },
      logPlay: function () { return Promise.resolve(); }, // play counts only go to Supabase
      publish: function (code, day, uid, progress) {
        var db = read(), c = crew(db, code);
        c.days[day] = c.days[day] || {}; c.days[day][uid] = progress;
        write(db); return Promise.resolve();
      },
      // presence between tabs: each tab writes a heartbeat every 2s; anyone silent for 6s has gone
      presence: function (code, uid, cb) {
        var PK = 'dailypin:presence:' + code, mine = null, stopped = false;
        function readP() { try { return JSON.parse(localStorage.getItem(PK) || '{}'); } catch (e) { return {}; } }
        function beat() {
          if (stopped || !mine) return;
          var p = readP(); p[uid] = { name: mine.name, ready: mine.ready || null, at: Date.now() };
          try { localStorage.setItem(PK, JSON.stringify(p)); } catch (e) {}
        }
        function emit() {
          if (stopped) return;
          var p = readP(), out = {}, now = Date.now();
          Object.keys(p).forEach(function (k) { if (now - p[k].at < 6000) out[k] = { name: p[k].name, ready: p[k].ready || null }; });
          cb(out);
        }
        function onStorage(e) { if (e.key === PK) emit(); }
        window.addEventListener('storage', onStorage);
        var t1 = setInterval(beat, 2000), t2 = setInterval(emit, 1000);
        return {
          set: function (payload) { mine = payload; beat(); emit(); },
          stop: function () {
            stopped = true; clearInterval(t1); clearInterval(t2); window.removeEventListener('storage', onStorage);
            var p = readP(); delete p[uid]; try { localStorage.setItem(PK, JSON.stringify(p)); } catch (e) {}
          }
        };
      }
    };
  }

  // ---------- Supabase back end ----------
  // Tables, rules and live updates come from supabase/setup.sql.
  function SupabaseService(config) {
    var sb = null, me = null;
    var player = new URLSearchParams(location.search).get('player');
    function clip(name) { return String(name || 'Player').slice(0, 16) || 'Player'; }
    function fail(res) { if (res.error) throw res.error; return res.data; }
    // live: refetch on any change in this crew, plus every 15s as a safety net (someone leaving isn't always announced)
    function live(table, code, load) {
      var stopped = false;
      function run() { if (!stopped) load().catch(function (e) { console.warn('Pin Lock Rivals:', e.message || e); }); }
      var ch = sb.channel(table + ':' + code + ':' + Math.random().toString(36).slice(2))
        .on('postgres_changes', { event: '*', schema: 'public', table: table, filter: 'code=eq.' + code }, run)
        .subscribe();
      var timer = setInterval(run, 15000);
      run();
      return function () { stopped = true; clearInterval(timer); sb.removeChannel(ch); };
    }
    function upsertMe(code, name) {
      return sb.from('crew_members').upsert({ code: code, uid: me, name: clip(name) }, { onConflict: 'code,uid' }).then(fail);
    }
    return {
      mode: 'online',
      init: function () {
        return import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm').then(function (m) {
          sb = m.createClient(config.url, config.key, {
            auth: { persistSession: true, autoRefreshToken: true, storageKey: 'dailypin:auth' + (player ? ':' + player : '') }
          });
          return sb.auth.getSession();
        }).then(function (r) {
          if (r.data && r.data.session) return r.data.session.user;
          return sb.auth.signInAnonymously().then(function (r2) { return fail(r2).user; });
        }).then(function (user) { me = user.id; return me; });
      },
      ensureOwn: function (code, uid, name) { return upsertMe(code, name); },
      join: function (code, uid, name) {
        return sb.rpc('crew_size', { c: code }).then(fail).then(function (size) {
          if (!size) return { ok: false, reason: 'No crew with that code' };
          return upsertMe(code, name).then(function () { return { ok: true }; }, function (e) {
            if (/crew full/i.test(e.message || '')) return { ok: false, reason: 'That crew is full' };
            throw e;
          });
        });
      },
      leave: function (code) { return sb.from('crew_members').delete().eq('code', code).eq('uid', me).then(fail); },
      rename: function (code, uid, name) { return sb.from('crew_members').update({ name: clip(name) }).eq('code', code).eq('uid', me).then(fail); },
      watchMembers: function (code, cb) {
        return live('crew_members', code, function () {
          return sb.from('crew_members').select('uid,name,joined_at').eq('code', code).then(fail).then(function (rows) {
            var out = {};
            rows.forEach(function (r) { out[r.uid] = { name: r.name, joinedAt: Date.parse(r.joined_at) }; });
            cb(out);
          });
        });
      },
      watchDay: function (code, day, cb) {
        return live('crew_days', code, function () {
          return sb.from('crew_days').select('uid,name,turn,set,status,tier,f').eq('code', code).eq('day', day).then(fail).then(function (rows) {
            var out = {};
            rows.forEach(function (r) { out[r.uid] = { name: r.name, turn: r.turn, set: r.set, status: r.status, tier: r.tier, f: r.f || [] }; });
            cb(out);
          });
        });
      },
      // who is in the race room right now, and who has tapped Ready (Supabase Realtime presence, nothing stored)
      presence: function (code, uid, cb) {
        var mine = null, joined = false;
        var ch = sb.channel('race:' + code, { config: { presence: { key: me } } });
        ch.on('presence', { event: 'sync' }, function () {
          var st = ch.presenceState(), out = {};
          Object.keys(st).forEach(function (k) { var last = st[k][st[k].length - 1]; if (last) out[k] = { name: last.name, ready: last.ready || null }; });
          cb(out);
        });
        ch.subscribe(function (status) { if (status === 'SUBSCRIBED') { joined = true; if (mine) ch.track(mine); } });
        return {
          set: function (payload) { mine = { name: clip(payload.name), ready: payload.ready || null }; if (joined) ch.track(mine); },
          stop: function () { try { ch.untrack(); } catch (e) {} sb.removeChannel(ch); }
        };
      },
      // one row per player per race, bot races and training included, for the "players per day" chart
      logPlay: function (p) {
        return sb.from('plays').upsert({ uid: me, day: p.day, mode: p.mode, result: p.result || null, attempts: p.attempts || 0, updated_at: new Date().toISOString() },
          { onConflict: 'uid,day,mode' }).then(fail);
      },
      publish: function (code, day, uid, p) {
        return sb.from('crew_days').upsert({
          code: code, day: day, uid: me, name: clip(p.name), turn: p.turn || 0, set: p.set || 0,
          status: p.status || 'play', tier: p.tier || null, f: p.f || [], updated_at: new Date().toISOString()
        }, { onConflict: 'code,day,uid' }).then(fail);
      }
    };
  }

  // pick a back end; if Supabase can't start (offline, wrong key, 8s timeout), fall back to local so the game still plays
  window.DailyPinCrew = {
    start: function (uid) {
      var cfg = window.DAILYPIN_SUPABASE;
      if (!cfg || !cfg.url || !cfg.key) { var l = LocalService(); return l.init(uid).then(function (id) { return { svc: l, uid: id }; }); }
      var f = SupabaseService(cfg);
      var timeout = new Promise(function (_, no) { setTimeout(function () { no(new Error('timed out')); }, 8000); });
      return Promise.race([f.init(), timeout]).then(function (id) { return { svc: f, uid: id }; }, function (err) {
        console.warn('Pin Lock Rivals: online crews unavailable, playing locally.', err);
        var l = LocalService(); return l.init(uid).then(function (id) { return { svc: l, uid: id, offline: true }; });
      });
    }
  };
})();
