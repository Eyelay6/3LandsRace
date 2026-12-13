/* Ekranlar ve oyun akışı: aynı cihaz, botlara karşı, online. */
(function () {
  var D = window.DATA, E = window.Engine, Bot = window.Bot;
  var app = document.getElementById('app');
  var game = null; // etkin oyun oturumu

  // Güvenli DOM yardımcısı: metinler her zaman textContent ile yazılır
  function h(tag, props) {
    var e = document.createElement(tag);
    for (var k in props || {}) {
      if (k === 'on') for (var n in props.on) e.addEventListener(n, props.on[n]);
      else if (k === 'class') e.className = props[k];
      else if (props[k] !== false && props[k] !== null && props[k] !== undefined) e.setAttribute(k, props[k]);
    }
    for (var i = 2; i < arguments.length; i++) {
      append(e, arguments[i]);
    }
    return e;
  }
  function append(e, c) {
    if (Array.isArray(c)) c.forEach(function (x) { append(e, x); });
    else if (c !== null && c !== undefined && c !== false) e.appendChild(typeof c === 'object' ? c : document.createTextNode(c));
  }
  function btn(label, fn, cls, extra) {
    return h('button', Object.assign({ type: 'button', 'class': 'btn ' + (cls || ''), on: { click: fn } }, extra), label);
  }
  function load(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function save(k, v) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* depolama kapalı olabilir */ } }
  var seed = function () { return (Math.random() * 0xFFFFFFFF) | 0; };

  /* ---------- Menü ve kurulum ---------- */
  function screen() {
    game = null;
    closeModal();
    app.textContent = '';
    var box = h.apply(null, ['div', { 'class': 'menu' }].concat([].slice.call(arguments)));
    app.appendChild(box);
    return box;
  }
  function title(sub) {
    return [h('h1', null, 'Üç Diyar Yarışı'), h('p', { 'class': 'sub' }, sub || 'Çöl · Buzul · Orman')];
  }
  function mode(name, desc, fn) {
    return h('button', { type: 'button', 'class': 'mode', on: { click: fn } }, h('b', null, name), h('span', null, desc));
  }

  function menu() {
    var saved = load('uds-local'), room = load('uds-room');
    screen(title(),
      saved && saved.state && saved.state.winner === null ? btn('Kayıtlı oyuna devam et', function () { startLocal(saved.state); }, 'primary') : null,
      room && window.Net.available() ? btn('Online odaya geri dön (' + room.code + ')', function () { enterRoom(room.code, room.name); }, 'primary') : null,
      mode('Aynı cihazda', '2–6 oyuncu, cihazı sırayla kullanın', setupSame),
      mode('Botlara karşı', 'Tek başına, 1–5 bota karşı', setupBots),
      mode('Online', 'Herkes kendi cihazından, oda koduyla', setupOnline),
      btn('Kurallar', showRules, 'ghost'));
  }

  function setupSame() {
    var list = h('div', { 'class': 'names' }), inputs = [];
    function add() {
      if (inputs.length >= 6) return;
      var i = inputs.length;
      var inp = h('input', { type: 'text', maxlength: 14, placeholder: 'Oyuncu ' + (i + 1), 'aria-label': 'Oyuncu ' + (i + 1) + ' adı' });
      inputs.push(inp);
      list.appendChild(h('label', null, h('i', { style: 'background:' + D.COLORS[i] }), inp));
    }
    add(); add();
    screen(title('Aynı cihazda'), list,
      btn('Oyuncu ekle', add, 'ghost'),
      btn('Oyunu başlat', function () {
        var players = inputs.map(function (x, i) { return { name: x.value.trim() || 'Oyuncu ' + (i + 1) }; });
        startLocal(E.newGame(players, seed()));
      }, 'primary'),
      btn('Geri', menu, 'ghost'));
  }

  function setupBots() {
    var name = h('input', { type: 'text', maxlength: 14, placeholder: 'Adın', 'aria-label': 'Adın', value: load('uds-name') || '' });
    var count = h('select', { 'aria-label': 'Bot sayısı' }, [1, 2, 3, 4, 5].map(function (n) { return h('option', { value: n, selected: n === 3 ? 'selected' : null }, n + ' bot'); }));
    var bots = ['Bedevi', 'Penguen', 'Baykuş', 'Deve', 'Ayı'];
    screen(title('Botlara karşı'), name, count,
      btn('Oyunu başlat', function () {
        var me = name.value.trim() || 'Sen';
        save('uds-name', name.value.trim());
        var players = [{ name: me }];
        for (var i = 0; i < +count.value; i++) players.push({ name: bots[i] + ' (bot)', isBot: true });
        startLocal(E.newGame(players, seed()));
      }, 'primary'),
      btn('Geri', menu, 'ghost'));
  }

  function setupOnline() {
    if (!window.Net.available()) {
      screen(title('Online'), h('p', null, window.Net.why()), btn('Geri', menu, 'ghost'));
      return;
    }
    var name = h('input', { type: 'text', maxlength: 14, placeholder: 'Adın', 'aria-label': 'Adın', value: load('uds-name') || '' });
    var code = h('input', { type: 'text', maxlength: 6, placeholder: 'Oda kodu', 'aria-label': 'Oda kodu', 'class': 'code' });
    var msg = h('p', { 'class': 'error', role: 'alert' });
    function who() { var n = name.value.trim() || 'Oyuncu'; save('uds-name', n); return n; }
    function fail(e) { msg.textContent = e.message || String(e); }
    screen(title('Online'), name,
      btn('Yeni oda kur', function () { msg.textContent = 'Bağlanıyor…'; var n = who(); window.Net.createRoom(n).then(function (c) { enterRoom(c, n); }).catch(fail); }, 'primary'),
      code,
      btn('Odaya katıl', function () {
        var c = code.value.trim().toUpperCase(), n = who();
        if (!c) return fail({ message: 'Oda kodunu yaz.' });
        msg.textContent = 'Bağlanıyor…';
        window.Net.joinRoom(c, n).then(function () { enterRoom(c, n); }).catch(fail);
      }),
      msg,
      btn('Geri', menu, 'ghost'));
  }

  function enterRoom(code, name) {
    save('uds-room', { code: code, name: name });
    screen(title('Oda ' + code), h('p', null, 'Bağlanıyor…'), btn('Vazgeç', function () { window.Net.stop(); save('uds-room', null); menu(); }, 'ghost'));
    window.Net.watch(code, function (room, uid) {
      if (!room) { window.Net.stop(); save('uds-room', null); screen(title(), h('p', null, 'Oda bulunamadı ya da kapatıldı.'), btn('Menü', menu, 'primary')); return; }
      var me = room.members.map(function (m) { return m.uid; }).indexOf(uid);
      if (room.status === 'lobby') return lobby(code, room, uid);
      var state = JSON.parse(room.state);
      if (!game) openGame({ online: code, me: me, host: room.hostUid === uid, ver: room.ver }, state);
      else { game.ver = room.ver; push(state); }
    }, function (err) {
      screen(title(), h('p', { 'class': 'error' }, 'Bağlantı hatası: ' + err.message), btn('Menü', function () { window.Net.stop(); menu(); }, 'primary'));
    });
  }

  function lobby(code, room, uid) {
    var host = room.hostUid === uid, msg = h('p', { 'class': 'error' });
    screen(title('Oda kodu'), h('div', { 'class': 'roomcode' }, code), h('p', null, 'Bu kodu arkadaşlarına gönder. (' + room.members.length + '/6)'),
      h('ul', { 'class': 'members' }, room.members.map(function (m, i) { return h('li', null, h('i', { style: 'background:' + D.COLORS[i] }), m.name + (m.uid === uid ? ' (sen)' : '')); })),
      host ? btn('Oyunu başlat', function () {
        window.Net.start(code, seed()).catch(function (e) { msg.textContent = e.message; });
      }, 'primary', { disabled: room.members.length < 2 ? 'disabled' : null }) : h('p', null, 'Kurucunun başlatması bekleniyor…'),
      msg,
      btn('Odadan çık', function () { window.Net.leave(code).catch(function () {}).then(function () { save('uds-room', null); menu(); }); }, 'ghost'));
  }

  /* ---------- Oyun ekranı ---------- */
  function startLocal(state) { openGame({ online: null }, state); }

  function openGame(opts, state) {
    closeModal();
    game = Object.assign({ state: state, seen: state.seq, viewer: null, busy: false, inbox: [], timer: null, idle: null }, opts);
    var humans = state.players.map(function (p, i) { return p.isBot ? -1 : i; }).filter(function (i) { return i >= 0; });
    game.hotseat = !game.online && humans.length > 1;
    game.viewer = game.online ? game.me : game.hotseat ? null : humans[0];

    var wrap = h('div', { 'class': 'boardwrap' });
    game.ui = { status: h('div', { 'class': 'status', 'aria-live': 'polite' }), actions: h('div', { 'class': 'actions' }), inv: h('div', { 'class': 'inv' }), players: h('div', { 'class': 'players' }), log: h('ol', { 'class': 'log' }) };
    app.textContent = '';
    app.appendChild(h('div', { 'class': 'game' },
      h('div', { 'class': 'stage' }, wrap,
        h('div', { 'class': 'zoom' },
          btn('+', function () { game.board.setZoom(game.board.getZoom() + 0.5, activePos()); }, '', { 'aria-label': 'Yakınlaştır' }),
          btn('−', function () { game.board.setZoom(game.board.getZoom() - 0.5, activePos()); }, '', { 'aria-label': 'Uzaklaştır' }))),
      h('aside', { 'class': 'panel' }, game.ui.status, game.ui.actions, game.ui.inv, game.ui.players, game.ui.log,
        h('div', { 'class': 'row' }, btn('Kurallar', showRules, 'ghost'), btn('Menüye dön', quit, 'ghost')))));
    game.board = window.Board.create(wrap);
    game.board.setPlayers(state.players);
    if (window.innerWidth < 800) game.board.setZoom(2, activePos());
    settle([]);
  }
  function activePos() { return game.state.players[E.actor(game.state)].pos; }

  function quit() {
    if (game && game.online) window.Net.stop();
    clearTimeout(game.timer); clearTimeout(game.idle);
    menu();
  }

  // Yeni durum geldi: sırayla işle
  function push(state) {
    game.inbox.push(state);
    if (!game.busy) drain();
  }
  function drain() {
    var g = game, state = g.inbox.shift();
    if (!state) return;
    g.busy = true;
    var fresh = state.events.filter(function (e) { return e.n > g.seen; });
    g.state = state;
    g.seen = state.seq;
    closeModal();
    render(true);
    g.board.move(state.players, E.actor(state), function () {
      if (game !== g) return;
      settle(fresh);
    });
  }

  function textFor(e, viewer) {
    if (e.secret && e.p === viewer && e.card) return 'Yeni eşya: ' + D.CARD[e.card].name + ' — ' + D.CARD[e.card].text;
    return e.text;
  }

  // Animasyondan sonra: olayları göster, gerekirse cihazı devret, sonra sıradakine geç
  function settle(fresh) {
    var g = game;
    g.busy = true;
    var v = g.viewer;
    var mine = fresh.filter(function (e) { return ['card', 'square', 'trap'].indexOf(e.kind) >= 0 && (e.p === v || !e.secret) && (e.p === v || e.kind === 'trap'); });
    var next = function () {
      if (game !== g) return;
      var s = g.state, a = E.actor(s);
      if (s.winner !== null) { g.busy = false; render(); return winner(); }
      if (g.hotseat && g.viewer !== a) {
        g.viewer = null; render(true); // önceki oyuncunun bilgileri arkada kalmasın
        return modal([h('h2', null, 'Cihazı ' + s.players[a].name + ' adlı oyuncuya ver'),
          fresh.length ? h('ul', { 'class': 'recap' }, fresh.map(function (e) { return h('li', null, e.text); })) : null,
          btn('Ben ' + s.players[a].name + ', hazırım', function () { closeModal(); g.viewer = a; done(); }, 'primary')], 'curtain');
      }
      done();
    };
    var done = function () {
      g.busy = false;
      if (g.inbox.length) return drain();
      render();
      prompt();
      schedule();
    };
    if (mine.length && g.viewer !== null) {
      render(true);
      modal([mine.map(function (e) {
        if (e.card) return cardFace(D.CARD[e.card], e.p === v ? 'Kart çektin' : g.state.players[e.p].name);
        return h('p', { 'class': 'event ' + e.kind }, textFor(e, v));
      }), btn('Tamam', function () { closeModal(); next(); }, 'primary')], 'news');
    } else next();
  }

  function schedule() {
    var g = game, s = g.state, a = E.actor(s);
    clearTimeout(g.timer); clearTimeout(g.idle);
    if (!g.online && s.players[a].isBot) g.timer = setTimeout(function () { if (game === g) push(E.apply(g.state, Bot.act(g.state))); }, 900);
    // Online: oyuncu uzun süre oynamazsa kurucu onun yerine botu oynatabilir
    if (g.online && g.host && a !== g.me) g.idle = setTimeout(function () {
      if (game !== g) return;
      g.ui.actions.appendChild(btn(s.players[a].name + ' yerine bot oynasın', function () { send(Bot.act(g.state), true); }, 'ghost'));
    }, 45000);
  }

  function send(action, force) {
    var g = game;
    if (!g || g.busy) return;
    if (!g.online) {
      try { push(E.apply(g.state, action)); } catch (e) { toast(e.message); }
      return;
    }
    g.busy = true;
    closeModal();
    window.Net.send(g.online, action, g.ver, force).then(function () {
      // Anlık görüntü çoktan geldiyse kuyrukta bekliyor olabilir
      if (game !== g) return;
      g.busy = false;
      if (g.inbox.length) drain();
    }).catch(function (e) { if (game !== g) return; g.busy = false; toast(e.message); if (g.inbox.length) drain(); else { render(); prompt(); } });
  }

  function render(locked) {
    var g = game, s = g.state, a = E.actor(s), v = g.viewer;
    var myTurn = !locked && s.winner === null && v === a && !s.players[a].isBot;
    var ui = g.ui;
    var lastDice = s.events.filter(function (e) { return e.kind === 'dice'; }).slice(-1)[0];
    ui.status.textContent = '';
    ui.status.appendChild(h('div', { 'class': 'turn' }, h('i', { style: 'background:' + D.COLORS[a] }),
      s.winner !== null ? s.players[s.winner].name + ' kazandı' : myTurn && !g.hotseat ? 'Sıra sende' : 'Sıra: ' + s.players[a].name));
    if (lastDice) ui.status.appendChild(h('div', { 'class': 'dice', 'aria-label': 'Son zar: ' + lastDice.dice.join(', ') }, lastDice.dice.map(die)));
    var feed = s.events.filter(function (e) { return e.kind !== 'dice'; }).slice(-1)[0];
    if (feed) ui.status.appendChild(h('p', { 'class': 'last' }, textFor(feed, v)));

    ui.actions.textContent = '';
    if (myTurn && !s.pending) {
      if (s.phase === 'roll') {
        ui.actions.appendChild(btn(s.players[a].pos ? 'Zar at' : 'Zar at (girmek için 6)', function () { send({ type: 'roll' }); }, 'primary big'));
        var armed = s.flags.cift ? 'Çift zar hazır' : s.flags.hileli ? 'Hileli zar: ' + s.flags.hileli : s.flags.tas ? 'Şans taşı hazır' : s.flags.pusula ? 'Ters pusula hazır' : null;
        if (armed) ui.actions.appendChild(h('p', { 'class': 'hint' }, armed));
      }
      if (s.phase === 'moved') {
        ui.actions.appendChild(btn('Turu bitir', function () { send({ type: 'end' }); }, 'primary big'));
        ui.actions.appendChild(h('p', { 'class': 'hint' }, 'İstersen önce bir eşya kullan.'));
      }
    }

    ui.inv.textContent = '';
    if (v !== null) {
      var me = s.players[v], use = myTurn && !s.pending ? E.usable(s) : [];
      ui.inv.appendChild(h('h3', null, (g.hotseat ? me.name + ' — envanter ' : 'Envanterin ') + me.inv.length + '/' + D.MAX_INV));
      if (!me.inv.length) ui.inv.appendChild(h('p', { 'class': 'hint' }, 'Henüz eşyan yok. Kart karelerinden kazanılır.'));
      ui.inv.appendChild(h('div', { 'class': 'slots' }, me.inv.map(function (id) {
        var c = D.CARD[id], u = use.filter(function (x) { return x.card === id; })[0];
        return h('button', { type: 'button', 'class': 'item ' + c.group + (u ? ' ready' : ''), on: { click: function () { itemSheet(c, u); } } }, h('b', null, c.name), h('span', null, u ? 'Kullanılabilir' : c.group === 'savunma' && id !== 'kure' ? 'Savunma' : c.group === 'saldiri' ? 'Saldırı' : 'Hareket'));
      })));
    }

    ui.players.textContent = '';
    s.players.forEach(function (p, i) {
      var flags = [p.skip ? 'bekliyor' : null, p.half ? 'yarım zar' : null, p.minus ? 'zar −' + p.minus : null, p.oracle ? 'kâhin' : null].filter(Boolean);
      ui.players.appendChild(h('button', { type: 'button', 'class': 'player' + (i === a ? ' on' : ''), on: { click: function () { g.board.focus(p.pos); } } },
        h('i', { style: 'background:' + D.COLORS[i] }, String(i + 1)),
        h('b', null, p.name),
        h('span', null, (p.pos === 0 ? 'Başlangıçta' : p.pos > D.LAST ? 'Bitiş' : p.pos + '. kare') + ' · ' + p.inv.length + ' eşya' + (flags.length ? ' · ' + flags.join(', ') : ''))));
    });

    ui.log.textContent = '';
    s.events.slice(-25).reverse().forEach(function (e) { ui.log.appendChild(h('li', null, textFor(e, v))); });
    g.board.setTraps(s.traps, v);
    g.board.layout(a);
    if (!g.online) save('uds-local', s.winner === null ? { state: s } : null);
    if (!locked && g.board.getZoom() > 1) g.board.focus(s.players[a].pos);
  }

  function die(n) {
    var dots = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] }[n] || [];
    var cells = [];
    for (var i = 1; i <= 9; i++) cells.push(h('s', { 'class': dots.indexOf(i) >= 0 ? 'dot' : '' }));
    return h('div', { 'class': 'die' }, cells);
  }

  function cardFace(c, over) {
    return h('div', { 'class': 'card ' + c.type }, h('small', null, over + ' · ' + (c.type === 'item' ? 'Eşya' : c.type === 'good' ? 'Ödül' : 'Ceza')), h('b', null, c.name), h('p', null, c.text));
  }

  function itemSheet(c, u) {
    var body = [cardFace(c, 'Envanter')];
    if (!u) body.push(h('p', { 'class': 'hint' }, c.group === 'savunma' && c.id !== 'kure' ? 'Tehdit geldiğinde sana sorulur.' : game.state.itemUsed ? 'Bu turda zaten bir eşya kullandın.' : 'Şu anda kullanılamaz.'));
    else if (u.targets) body.push(h('p', null, 'Hedef seç:'), u.targets.map(function (t) {
      return btn(game.state.players[t].name, function () { closeModal(); send({ type: 'use', card: c.id, target: t }); }, 'primary');
    }));
    else if (u.nums) body.push(h('p', null, 'Sayı seç:'), h('div', { 'class': 'row' }, u.nums.map(function (n) {
      return btn(String(n), function () { closeModal(); send({ type: 'use', card: c.id, num: n }); }, 'primary');
    })));
    else body.push(btn('Kullan', function () { closeModal(); send({ type: 'use', card: c.id }); }, 'primary'));
    body.push(btn('Kapat', function () { closeModal(); prompt(); }, 'ghost'));
    modal(body, 'sheet');
  }

  // Bekleyen seçim bu cihazdaki oyuncununsa sor
  function prompt() {
    var s = game.state, q = s.pending;
    if (!q || s.winner !== null || q.p !== game.viewer || s.players[q.p].isBot) return;
    modal([h('h2', null, q.title), q.options.map(function (o) {
      return btn(o.label, function () { closeModal(); send({ type: 'choose', value: o.v }); }, o.v === 'no' ? '' : 'primary');
    })], 'choice');
  }

  function winner() {
    var g = game, s = g.state;
    if (!g.online) save('uds-local', null); else save('uds-room', null);
    modal([h('h2', null, s.players[s.winner].name + ' kazandı!'), h('p', null, 'Bitiş\'e ilk ulaşan oyuncu.'),
      btn('Ana menü', quit, 'primary'), btn('Tahtaya bak', closeModal, 'ghost')], 'win');
  }

  function showRules() {
    var back = game ? function () { closeModal(); prompt(); } : closeModal;
    modal([h('h2', null, 'Kurallar'), h('ul', { 'class': 'rules' }, [
      'Oyuna girmek için 6 at; sonra bir zar daha atıp ilerle.',
      'Bitiş\'e ilk ulaşan kazanır. Tam sayı gerekmez.',
      'Mavi + kareler ileri, kırmızı − kareler geri götürür.',
      'Kart karesinde rastgele kart çekilir: ödül, ceza ya da eşya.',
      'Köprü başına gelen köprüden geçmek zorundadır. +/− ile gelindiyse köprü çalışmaz.',
      'Kart veya eşyayla gidilen karenin etkisi çalışmaz.',
      'Envanter en fazla 6 eşya alır. Kendi turunda en fazla 1 eşya kullanılır.',
      'Savunma eşyaları tehdit geldiğinde sorulur ve tur hakkından düşmez.'
    ].map(function (t) { return h('li', null, t); })), btn('Kapat', back, 'primary')], 'sheet');
  }

  function modal(children, cls) {
    closeModal();
    var box = h('div', { 'class': 'modal ' + cls, role: 'dialog', 'aria-modal': 'true' }, children);
    document.body.appendChild(h('div', { 'class': 'veil ' + cls }, box));
    var b = box.querySelector('button'); if (b) b.focus();
  }
  function closeModal() { var v = document.querySelector('.veil'); if (v) v.remove(); }
  function toast(msg) {
    var t = h('div', { 'class': 'toast', role: 'alert' }, msg);
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 3000);
  }

  menu();
})();
