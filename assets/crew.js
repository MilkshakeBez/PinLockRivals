/* Daily Pin: crew service.
   One small interface, two back ends:
   - Firebase Realtime Database, when assets/config.js holds a config: friends on different phones.
   - Local, otherwise: crews live in this browser's storage and sync between tabs (for testing).
   Data shape (the same in both):
     crews/{CODE}/members/{uid}        = { name, joinedAt }
     crews/{CODE}/days/{YYYY-MM-DD}/{uid} = { name, turn, set, status, tier, f }   (f = feedback per turn, never heights)
*/
(function () {
  'use strict';
  var MAX = 3;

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
      publish: function (code, day, uid, progress) {
        var db = read(), c = crew(db, code);
        c.days[day] = c.days[day] || {}; c.days[day][uid] = progress;
        write(db); return Promise.resolve();
      }
    };
  }

  // ---------- Firebase back end ----------
  function FirebaseService(config) {
    var V = '10.12.2', base = 'https://www.gstatic.com/firebasejs/' + V + '/';
    var fb = {};
    function ref(path) { return fb.db.ref(fb.database, path); }
    return {
      mode: 'online',
      init: function () {
        return Promise.all([import(base + 'firebase-app.js'), import(base + 'firebase-auth.js'), import(base + 'firebase-database.js')])
          .then(function (m) {
            var app = m[0].initializeApp(config);
            fb.db = m[2]; fb.database = m[2].getDatabase(app);
            var auth = m[1].getAuth(app);
            return m[1].signInAnonymously(auth).then(function (cred) { return cred.user.uid; });
          });
      },
      ensureOwn: function (code, uid, name) {
        return fb.db.runTransaction(ref('crews/' + code + '/members/' + uid), function (cur) {
          return { name: name, joinedAt: (cur && cur.joinedAt) || Date.now() };
        });
      },
      join: function (code, uid, name) {
        var membersRef = ref('crews/' + code + '/members');
        return fb.db.get(membersRef).then(function (snap) {
          if (!snap.exists()) return { ok: false, reason: 'No crew with that code' };
          var m = snap.val() || {};
          if (!m[uid] && Object.keys(m).length >= MAX) return { ok: false, reason: 'That crew is full' };
          // each player only ever writes their own entry (the database rules enforce this)
          return fb.db.set(ref('crews/' + code + '/members/' + uid), { name: name, joinedAt: (m[uid] && m[uid].joinedAt) || Date.now() })
            .then(function () { return { ok: true }; });
        });
      },
      leave: function (code, uid) { return fb.db.remove(ref('crews/' + code + '/members/' + uid)); },
      rename: function (code, uid, name) { return fb.db.update(ref('crews/' + code + '/members/' + uid), { name: name }); },
      watchMembers: function (code, cb) { return fb.db.onValue(ref('crews/' + code + '/members'), function (s) { cb(s.val() || {}); }); },
      watchDay: function (code, day, cb) { return fb.db.onValue(ref('crews/' + code + '/days/' + day), function (s) { cb(s.val() || {}); }); },
      publish: function (code, day, uid, progress) { return fb.db.set(ref('crews/' + code + '/days/' + day + '/' + uid), progress); }
    };
  }

  // pick a back end; if Firebase fails to start, fall back to local so the game still plays
  window.DailyPinCrew = {
    start: function (uid) {
      var cfg = window.DAILYPIN_FIREBASE;
      if (!cfg) { var l = LocalService(); return l.init(uid).then(function (id) { return { svc: l, uid: id }; }); }
      var f = FirebaseService(cfg);
      return f.init().then(function (id) { return { svc: f, uid: id }; }, function (err) {
        console.warn('Daily Pin: online crews unavailable, playing locally.', err);
        var l = LocalService(); return l.init(uid).then(function (id) { return { svc: l, uid: id, offline: true }; });
      });
    }
  };
})();
