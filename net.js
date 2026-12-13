/* Online mod: Firebase anonim giriş + Firestore. Her oda tek bir belgedir: rooms/{KOD}. */
(function () {
  var E = window.Engine;
  var SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
  var db = null, uid = null, ready = null, unsub = null;

  function script(src) {
    return new Promise(function (ok, fail) {
      var s = document.createElement('script');
      s.src = src; s.onload = ok;
      s.onerror = function () { fail(new Error('Firebase yüklenemedi. İnternet bağlantını kontrol et.')); };
      document.head.appendChild(s);
    });
  }

  function init() {
    if (ready) return ready;
    var sdk = window.firebase ? Promise.resolve()
      : script(SDK + 'firebase-app-compat.js').then(function () { return script(SDK + 'firebase-auth-compat.js'); }).then(function () { return script(SDK + 'firebase-firestore-compat.js'); });
    ready = sdk.then(function () {
      if (!window.firebase.apps.length) window.firebase.initializeApp(window.FIREBASE_CONFIG);
      db = window.firebase.firestore();
      return window.firebase.auth().signInAnonymously();
    }).then(function (cred) { uid = cred.user.uid; });
    ready.catch(function () { ready = null; });
    return ready;
  }

  function ref(code) { return db.collection('rooms').doc(code); }
  function newCode() {
    var abc = 'ABCDEFGHJKLMNPRSTUVYZ23456789', c = '';
    var r = crypto.getRandomValues(new Uint32Array(6));
    for (var i = 0; i < 6; i++) c += abc[r[i] % abc.length];
    return c;
  }
  function transaction(code, fn) {
    return init().then(function () {
      return db.runTransaction(function (tx) {
        return tx.get(ref(code)).then(function (snap) {
          if (!snap.exists) throw new Error('Oda bulunamadı.');
          var patch = fn(snap.data());
          if (patch) tx.update(ref(code), patch);
        });
      });
    });
  }

  window.Net = {
    available: function () { return !!window.FIREBASE_CONFIG && !window.NET_DISABLED; },
    why: function () { return window.NET_DISABLED || 'Online mod için firebase-config.js dosyasına kendi Firebase ayarlarını yapıştırman gerekiyor. Adımlar README.md dosyasında.'; },

    createRoom: function (name) {
      var code = newCode();
      return init().then(function () {
        return ref(code).set({ hostUid: uid, status: 'lobby', members: [{ uid: uid, name: name }], memberUids: [uid], state: null, ver: 0, createdAt: Date.now() });
      }).then(function () { return code; });
    },

    joinRoom: function (code, name) {
      return transaction(code, function (room) {
        if (room.memberUids.indexOf(uid) >= 0) return null; // yeniden bağlanma
        if (room.status !== 'lobby') throw new Error('Bu oyun başlamış.');
        if (room.members.length >= 6) throw new Error('Oda dolu.');
        return { members: room.members.concat([{ uid: uid, name: name }]), memberUids: room.memberUids.concat([uid]) };
      });
    },

    leave: function (code) {
      window.Net.stop();
      return init().then(function () { return ref(code).get(); }).then(function (snap) {
        if (!snap.exists) return null;
        var room = snap.data();
        if (room.status !== 'lobby') return null;
        if (room.hostUid === uid) return ref(code).delete();
        return ref(code).update({
          members: room.members.filter(function (m) { return m.uid !== uid; }),
          memberUids: room.memberUids.filter(function (u) { return u !== uid; })
        });
      });
    },

    watch: function (code, onRoom, onError) {
      init().then(function () {
        window.Net.stop();
        unsub = ref(code).onSnapshot(function (snap) { onRoom(snap.exists ? snap.data() : null, uid); }, onError);
      }).catch(onError);
    },
    stop: function () { if (unsub) { unsub(); unsub = null; } },

    start: function (code, seed) {
      return transaction(code, function (room) {
        if (room.hostUid !== uid || room.status !== 'lobby') return null;
        var state = E.newGame(room.members, seed);
        return { status: 'playing', state: JSON.stringify(state), ver: room.ver + 1 };
      });
    },

    // Hamleyi işlem (transaction) içinde uygular; eski ekrandan gelen hamle reddedilir
    send: function (code, action, ver, force) {
      return transaction(code, function (room) {
        if (room.ver !== ver) throw new Error('Oyun güncellendi, tekrar dene.');
        var state = JSON.parse(room.state);
        var player = state.players[E.actor(state)];
        if (player.uid !== uid && !(force && room.hostUid === uid)) throw new Error('Sıra sende değil.');
        return { state: JSON.stringify(E.apply(state, action)), ver: room.ver + 1 };
      });
    }
  };
})();
