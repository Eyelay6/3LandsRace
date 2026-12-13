/* Kural motoru. Durum düz JSON'dur; her hamle apply(durum, hamle) ile yeni durum üretir. */
(function (root) {
  var D = root.DATA || require('./data.js');
  var SQ = D.SQUARES, LAST = D.LAST, BR = D.BRIDGES, CARD = D.CARD, MAX = D.MAX_INV;

  function rand(s) { // mulberry32: tohum durumun içinde saklanır
    s.rng = (s.rng + 0x6D2B79F5) | 0;
    var t = Math.imul(s.rng ^ (s.rng >>> 15), 1 | s.rng);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function die(s) { return 1 + Math.floor(rand(s) * 6); }
  function shuffle(s, a) {
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rand(s) * (i + 1)), x = a[i]; a[i] = a[j]; a[j] = x; }
    return a;
  }

  function newGame(players, seed) {
    var s = {
      players: players.map(function (p, i) {
        return { name: p.name, isBot: !!p.isBot, uid: p.uid || null, color: i, pos: 0, inv: [], skip: 0, half: false, minus: 0, oracle: false };
      }),
      turn: 0, phase: 'roll', itemUsed: false, extra: 0, flags: {}, traps: [], queue: [], pending: null,
      events: [], seq: 0, winner: null, rng: seed | 0, deck: [], discard: [], turnNo: 1
    };
    s.deck = shuffle(s, D.CARDS.map(function (c) { return c.id; }));
    return s;
  }

  function ev(s, p, kind, text, more) {
    var e = { n: ++s.seq, p: p, kind: kind, text: text };
    if (more) for (var k in more) e[k] = more[k];
    s.events.push(e);
    if (s.events.length > 60) s.events.shift();
  }
  function name(s, i) { return s.players[i].name; }
  function has(s, p, id) { return s.players[p].inv.indexOf(id) >= 0; }
  function spend(s, p, id) {
    var inv = s.players[p].inv, i = inv.indexOf(id);
    if (i >= 0) { inv.splice(i, 1); s.discard.push(id); }
  }
  function front(s, tasks) { s.queue = tasks.concat(s.queue); }
  function ask(s, p, kind, title, options, task) {
    s.pending = { p: p, kind: kind, title: title, options: options, task: task };
  }
  var YESNO = function (yes, no) { return [{ v: 'yes', label: yes }, { v: 'no', label: no }]; };

  function others(s, p) { // oyuna girmiş rakipler
    var r = [];
    s.players.forEach(function (o, i) { if (i !== p && o.pos > 0) r.push(i); });
    return r;
  }

  function place(s, p, pos) {
    var pl = s.players[p];
    if (pos > LAST) {
      pl.pos = LAST + 1; s.winner = p; s.phase = 'over'; s.queue = []; s.pending = null;
      ev(s, p, 'win', name(s, p) + ' Bitiş\'e ulaştı ve oyunu kazandı!');
      return;
    }
    pl.pos = Math.max(1, pos);
  }

  function drawId(s) {
    if (!s.deck.length) { s.deck = shuffle(s, s.discard); s.discard = []; }
    return s.deck.shift() || null;
  }
  function give(s, p, id) {
    s.players[p].inv.push(id);
    if (s.players[p].inv.length > MAX) front(s, [{ t: 'trim', p: p }]);
  }

  var TASKS = {
    dice: function (s, k) {
      var p = s.turn, pl = s.players[p], r;
      if (pl.pos === 0) {
        r = die(s);
        ev(s, p, 'dice', name(s, p) + ' ' + r + ' attı.', { dice: [r] });
        if (r !== 6) return;
        var r2 = die(s);
        ev(s, p, 'dice', name(s, p) + ' oyuna girdi ve ' + r2 + ' attı.', { dice: [r2] });
        front(s, [{ t: 'walk', p: p, r: r2, dir: 1 }]);
        return;
      }
      var dice;
      if (s.flags.hileli) dice = [s.flags.hileli];
      else if (s.flags.cift) dice = [die(s), die(s)];
      else dice = [die(s)];
      r = dice.reduce(function (a, b) { return a + b; }, 0);
      ev(s, p, 'dice', name(s, p) + ' ' + dice.join(' + ') + ' attı.', { dice: dice });
      s.flags.hileli = 0; s.flags.cift = false;
      front(s, [{ t: 'rolled', p: p, r: r }]);
    },
    rolled: function (s, k) {
      if (s.flags.tas) {
        if (k.answer === undefined) return ask(s, k.p, 'reroll', 'Zar ' + k.r + ' geldi. Tekrar atmak ister misin?', YESNO('Tekrar at', k.r + ' kalsın'), k);
        s.flags.tas = false;
        if (k.answer === 'yes') {
          k.r = die(s);
          ev(s, k.p, 'dice', name(s, k.p) + ' yeniden attı: ' + k.r + '.', { dice: [k.r] });
        }
        k = { t: 'rolled', p: k.p, r: k.r };
      }
      if (s.flags.pusula) {
        if (k.answer === undefined) return ask(s, k.p, 'direction', k.r + ' kare hangi yöne?', [{ v: 'fwd', label: 'İleri' }, { v: 'back', label: 'Geri' }], k);
        s.flags.pusula = false;
        front(s, [{ t: 'walk', p: k.p, r: k.r, dir: k.answer === 'back' ? -1 : 1 }]);
        return;
      }
      front(s, [{ t: 'walk', p: k.p, r: k.r, dir: 1 }]);
    },
    walk: function (s, k) {
      var pl = s.players[k.p], r = k.r;
      if (pl.half) { r = Math.ceil(r / 2); pl.half = false; ev(s, k.p, 'info', 'İnatçı deve: yalnızca ' + r + ' kare.'); }
      if (pl.minus) { r = Math.max(0, r - pl.minus); ev(s, k.p, 'info', 'Zardan ' + pl.minus + ' düşüldü: ' + r + ' kare.'); pl.minus = 0; }
      if (!r) return;
      place(s, k.p, pl.pos + r * k.dir);
      if (s.winner === null) front(s, [{ t: 'land', p: k.p }]);
    },
    // Zarla gelinen kare
    land: function (s, k) {
      var pl = s.players[k.p], to = BR[pl.pos];
      if (to) {
        ev(s, k.p, 'bridge', name(s, k.p) + ' köprüden geçti: ' + pl.pos + ' → ' + to + '.');
        pl.pos = to;
        front(s, [{ t: 'arrive', p: k.p }]);
        return;
      }
      front(s, SQ[pl.pos].delta ? [{ t: 'trap', p: k.p }, { t: 'square', p: k.p }] : [{ t: 'arrive', p: k.p }]);
    },
    // Tuzak ve kart kontrolü (+/- ve köprü sonrası da kullanılır)
    arrive: function (s, k) {
      var tasks = [{ t: 'trap', p: k.p }];
      if (SQ[s.players[k.p].pos].card) tasks.push({ t: 'draw', p: k.p });
      front(s, tasks);
    },
    trap: function (s, k) {
      var pos = s.players[k.p].pos;
      for (var i = 0; i < s.traps.length; i++) {
        var tr = s.traps[i];
        if (tr.sq !== pos || tr.owner === k.p) continue;
        s.traps.splice(i, 1);
        ev(s, k.p, 'trap', name(s, k.p) + ', ' + name(s, tr.owner) + ' adlı oyuncunun ' + CARD[tr.type].name.toLocaleLowerCase('tr') + ' tuzağına yakalandı!');
        front(s, [{ t: 'attack', from: tr.owner, to: k.p, card: tr.type }]);
        return;
      }
    },
    square: function (s, k) {
      var p = k.p, pl = s.players[p], sq = SQ[pl.pos], e = D.EVENTS[sq.n];
      if (!sq.delta) return;
      var label = (sq.delta > 0 ? '+' : '−') + Math.abs(sq.delta);
      if (!k.shown) { ev(s, p, 'square', e[0] + ' (' + label + '): ' + e[1], { sq: sq.n, delta: sq.delta }); k.shown = true; }
      if (sq.delta > 0) {
        place(s, p, pl.pos + sq.delta);
        if (s.winner === null) front(s, [{ t: 'arrive', p: p }]);
        return;
      }
      var guard = e[2] === 'zehir' && has(s, p, 'panzehir') ? 'panzehir' : sq.zone === 'buz' && has(s, p, 'kurk') ? 'kurk' : null;
      if (guard) {
        if (k.answer === undefined) return ask(s, p, 'defend', e[0] + ': ' + CARD[guard].name + ' kullanmak ister misin?', YESNO('Kullan', 'Sakla'), k);
        if (k.answer === 'yes') { spend(s, p, guard); ev(s, p, 'item', name(s, p) + ' ' + CARD[guard].name + ' kullandı, etki iptal.'); return; }
      }
      front(s, [{ t: 'back', p: p, n: -sq.delta, trigger: true }]);
    },
    back: function (s, k) {
      var p = k.p, pl = s.players[p], n = k.n;
      if (!pl.pos) return;
      if (n >= 5 && has(s, p, 'capa')) {
        if (k.answer === undefined) return ask(s, p, 'defend', n + ' kare geri gideceksin. Demir çapa ile yarıya indirilsin mi?', YESNO('Çapayı kullan', 'Sakla'), k);
        if (k.answer === 'yes') { spend(s, p, 'capa'); n = Math.ceil(n / 2); ev(s, p, 'item', name(s, p) + ' demir çapa attı: yalnızca ' + n + ' kare geri.'); }
      }
      place(s, p, pl.pos - n);
      if (k.trigger) front(s, [{ t: 'arrive', p: p }]);
    },
    fwd: function (s, k) { if (s.players[k.p].pos) place(s, k.p, s.players[k.p].pos + k.n); },
    draw: function (s, k) {
      var pl = s.players[k.p];
      if (!k.pair) {
        var id = drawId(s);
        if (!id) return;
        if (pl.oracle) {
          pl.oracle = false;
          var id2 = drawId(s);
          if (id2) {
            k.pair = [id, id2];
            return ask(s, k.p, 'oracle', 'Kâhin küresi: hangi kartı alırsın?', k.pair.map(function (c) { return { v: c, label: CARD[c].name + ': ' + CARD[c].text }; }), k);
          }
        }
        front(s, [{ t: 'card', p: k.p, id: id }]);
        return;
      }
      s.discard.push(k.pair[0] === k.answer ? k.pair[1] : k.pair[0]);
      front(s, [{ t: 'card', p: k.p, id: k.answer }]);
    },
    card: function (s, k) {
      var p = k.p, c = CARD[k.id];
      if (c.type === 'item') {
        ev(s, p, 'card', name(s, p) + ' envanterine bir eşya aldı.', { card: c.id, secret: true });
        give(s, p, c.id);
        return;
      }
      if (!k.shown) { ev(s, p, 'card', c.name + ': ' + c.text, { card: c.id }); k.shown = true; }
      if (c.type === 'bad' && has(s, p, 'nazar')) {
        if (k.answer === undefined) return ask(s, p, 'defend', c.name + ' (' + c.text + ') Nazar boncuğu ile iptal edilsin mi?', YESNO('Kullan', 'Sakla'), k);
        if (k.answer === 'yes') { spend(s, p, 'nazar'); s.discard.push(c.id); ev(s, p, 'item', name(s, p) + ' nazar boncuğuyla kartı iptal etti.'); return; }
      }
      s.discard.push(c.id);
      front(s, [{ t: 'effect', p: p, id: c.id }]);
    },
    effect: function (s, k) {
      var p = k.p, pl = s.players[p], rivals = others(s, p), r;
      var fwd = { ruzgar: 3, sansli: 4, kervan: 5, at: 6, patika: 8 }, back = { carik: 3, yanlis: 5, cig: 7 };
      if (fwd[k.id]) return front(s, [{ t: 'fwd', p: p, n: fwd[k.id] }]);
      if (back[k.id]) return front(s, [{ t: 'back', p: p, n: back[k.id] }]);
      switch (k.id) {
        case 'turdaha': s.extra++; break;
        case 'kamp': {
          var tries = s.deck.length + s.discard.length;
          while (tries-- > 0) {
            var id = drawId(s);
            if (!id) break;
            if (CARD[id].type === 'item') { ev(s, p, 'card', name(s, p) + ' kampta bir eşya buldu.', { card: id, secret: true }); give(s, p, id); break; }
            s.discard.push(id);
          }
          break;
        }
        case 'melek': {
          var behind = rivals.filter(function (i) { return s.players[i].pos < pl.pos; }).sort(function (a, b) { return s.players[a].pos - s.players[b].pos; })[0];
          var t = [{ t: 'fwd', p: p, n: 4 }];
          if (behind !== undefined) t.unshift({ t: 'fwd', p: behind, n: 4 });
          front(s, t); break;
        }
        case 'izsurucu': {
          var gaps = rivals.map(function (i) { return s.players[i].pos - pl.pos; }).filter(function (g) { return g > 0; });
          if (gaps.length) front(s, [{ t: 'fwd', p: p, n: Math.min(10, Math.floor(Math.min.apply(null, gaps) / 2)) }]);
          break;
        }
        case 'yolkesen': {
          var lead = rivals.slice().sort(function (a, b) { return s.players[b].pos - s.players[a].pos; })[0];
          if (lead !== undefined) front(s, [{ t: 'back', p: lead, n: 4 }]);
          break;
        }
        case 'deprem': front(s, rivals.map(function (i) { return { t: 'back', p: i, n: 2 }; })); break;
        case 'kasirga': front(s, rivals.concat([p]).map(function (i) { return { t: 'back', p: i, n: 3 }; })); break;
        case 'usta': r = die(s); ev(s, p, 'dice', 'Zar ustası: ' + r + ' × 2.', { dice: [r] }); front(s, [{ t: 'fwd', p: p, n: r * 2 }]); break;
        case 'kumar': r = die(s); ev(s, p, 'dice', 'Kumar borcu: ' + r + '.', { dice: [r] }); front(s, [{ t: 'back', p: p, n: r }]); break;
        case 'hafiza': r = die(s); ev(s, p, 'dice', 'Kaybolan hafıza: ' + r + '.', { dice: [r] }); if (r <= 3) front(s, [{ t: 'back', p: p, n: 6 }]); break;
        case 'uyku': pl.skip++; break;
        case 'deve': pl.half = true; break;
        case 'nezle': pl.minus += 2; break;
        case 'delik': if (pl.inv.length) front(s, [{ t: 'lose', p: p }]); break;
        case 'hediye': if (pl.inv.length && s.players.length > 1) front(s, [{ t: 'gift', p: p }]); break;
        case 'buyu': {
          var prev = rivals.filter(function (i) { return s.players[i].pos < pl.pos; }).sort(function (a, b) { return s.players[b].pos - s.players[a].pos; })[0];
          if (prev !== undefined) { var x = pl.pos; pl.pos = s.players[prev].pos; s.players[prev].pos = x; ev(s, p, 'info', name(s, p) + ' ile ' + name(s, prev) + ' yer değiştirdi.'); }
          break;
        }
      }
    },
    trim: function (s, k) {
      var inv = s.players[k.p].inv;
      if (inv.length <= MAX) return;
      if (k.answer === undefined) return ask(s, k.p, 'discard', 'Envanter en fazla ' + MAX + ' eşya alır. Hangisini atıyorsun?', itemOptions(inv), k);
      spend(s, k.p, k.answer);
      front(s, [{ t: 'trim', p: k.p }]);
    },
    lose: function (s, k) {
      if (k.answer === undefined) return ask(s, k.p, 'discard', 'Delik çanta: hangi eşyanı desteye koyuyorsun?', itemOptions(s.players[k.p].inv), k);
      spend(s, k.p, k.answer);
    },
    gift: function (s, k) {
      var p = k.p;
      if (!k.item) {
        if (k.answer === undefined) return ask(s, p, 'giftItem', 'Zoraki hediye: hangi eşyanı vereceksin?', itemOptions(s.players[p].inv), k);
        k = { t: 'gift', p: p, item: k.answer };
      }
      if (k.answer === undefined) {
        var opts = [];
        s.players.forEach(function (o, i) { if (i !== p) opts.push({ v: i, label: o.name }); });
        return ask(s, p, 'giftTarget', 'Kime vereceksin?', opts, k);
      }
      var inv = s.players[p].inv;
      inv.splice(inv.indexOf(k.item), 1);
      ev(s, p, 'info', name(s, p) + ', ' + name(s, k.answer) + ' adlı oyuncuya bir eşya verdi.');
      give(s, k.answer, k.item);
    },
    attack: function (s, k) {
      var def = [];
      if (has(s, k.to, 'kalkan')) def.push({ v: 'kalkan', label: 'Kalkan kullan' });
      if (!k.reflected && has(s, k.to, 'yansitan')) def.push({ v: 'yansitan', label: 'Yansıtan ayna kullan' });
      if (def.length) {
        if (k.answer === undefined) {
          def.push({ v: 'no', label: 'Kullanma' });
          return ask(s, k.to, 'defend', name(s, k.from) + ' sana saldırıyor: ' + CARD[k.card].name + '. Savunacak mısın?', def, k);
        }
        if (k.answer === 'kalkan') { spend(s, k.to, 'kalkan'); ev(s, k.to, 'item', name(s, k.to) + ' kalkanıyla saldırıyı engelledi.'); return; }
        if (k.answer === 'yansitan') {
          spend(s, k.to, 'yansitan'); ev(s, k.to, 'item', name(s, k.to) + ' yansıtan aynayla saldırıyı geri çevirdi!');
          if (k.card !== 'degisim') front(s, [{ t: 'attack', from: k.to, to: k.from, card: k.card, reflected: true }]);
          return;
        }
      }
      var a = s.players[k.from], b = s.players[k.to], x;
      switch (k.card) {
        case 'tufek': front(s, [{ t: 'back', p: k.to, n: 10 }]); break;
        case 'sapan': front(s, [{ t: 'back', p: k.to, n: 3 }]); break;
        case 'sepet': front(s, [{ t: 'back', p: k.to, n: 5 }]); break;
        case 'kartopu': b.minus += 2; break;
        case 'asa': case 'ag': b.skip++; break;
        case 'kement': if (a.pos && b.pos) b.pos = a.pos; break;
        case 'degisim': x = a.pos; a.pos = b.pos; b.pos = x; break;
        case 'maymun':
          if (b.inv.length) give(s, k.from, b.inv.splice(Math.floor(rand(s) * b.inv.length), 1)[0]);
          break;
      }
    },
    afterRoll: function (s) {
      if (s.extra > 0) { s.extra--; s.phase = 'roll'; return; }
      if (usable(s).length) { s.phase = 'moved'; return; }
      nextTurn(s);
    },
    endTurn: function (s) { nextTurn(s); },
    turnStart: function (s, k) {
      var p = s.turn, pl = s.players[p];
      if (!pl.skip) return;
      if (has(s, p, 'ates')) {
        if (k.answer === undefined) return ask(s, p, 'defend', 'Bu turu beklemen gerekiyor. Kamp ateşi yakılsın mı?', YESNO('Kamp ateşi kullan', 'Bekle'), k);
        if (k.answer === 'yes') { spend(s, p, 'ates'); pl.skip = 0; ev(s, p, 'item', name(s, p) + ' kamp ateşiyle beklemekten kurtuldu.'); return; }
      }
      pl.skip--;
      ev(s, p, 'info', name(s, p) + ' bu turu bekliyor.');
      nextTurn(s);
    }
  };

  function itemOptions(inv) { return inv.map(function (c) { return { v: c, label: CARD[c].name }; }); }

  function nextTurn(s) {
    s.turn = (s.turn + 1) % s.players.length;
    s.turnNo++;
    s.phase = 'roll'; s.itemUsed = false; s.extra = 0; s.flags = {};
    front(s, [{ t: 'turnStart' }]);
  }

  function run(s) {
    var guard = 0;
    while (s.queue.length && !s.pending && s.winner === null) {
      if (++guard > 500) throw new Error('Kural döngüsü');
      var k = s.queue.shift();
      TASKS[k.t](s, k);
    }
  }

  // Şu anda sırası gelen oyuncunun kullanabileceği eşyalar
  function usable(s) {
    var p = s.turn, pl = s.players[p];
    if (s.winner !== null || s.itemUsed || !pl.pos) return [];
    var out = [], seen = {};
    pl.inv.forEach(function (id) {
      if (seen[id]) return;
      seen[id] = true;
      var within = function (min, max) { return others(s, p).filter(function (i) { var d = s.players[i].pos - pl.pos; return d >= min && d <= max; }); };
      var targets = null;
      switch (id) {
        case 'tufek': targets = within(0, 0); break;
        case 'sapan': targets = within(1, 6); break;
        case 'kartopu': targets = within(-10, 10); break;
        case 'kement': targets = within(1, 12); break;
        case 'asa': targets = within(-8, 8); break;
        case 'degisim': targets = within(-15, 15).filter(function (i) { return s.players[i].pos !== pl.pos; }); break;
        case 'maymun': targets = s.players.map(function (o, i) { return i; }).filter(function (i) { return i !== p && s.players[i].inv.length; }); break;
        case 'ag': case 'sepet':
          if (s.traps.some(function (t) { return t.sq === pl.pos && t.owner === p; })) return;
          break;
        case 'kutsama': case 'hali': break;
        case 'cift': case 'hileli': case 'tas': case 'pusula': if (s.phase !== 'roll') return; break;
        case 'merdiven':
          if (ladder(pl.pos) === null) return;
          break;
        case 'kure': if (pl.oracle) return; break;
        default: return; // savunma eşyaları yalnızca tehdit anında sorulur
      }
      if (targets && !targets.length) return;
      out.push({ card: id, targets: targets, nums: id === 'hileli' ? [1, 2, 3, 4, 5, 6] : null });
    });
    return out;
  }
  function ladder(pos) {
    for (var b = pos; b <= pos + 6 && b <= LAST; b++) if (BR[b] > b) return b;
    return null;
  }

  function useItem(s, a) {
    var u = usable(s).filter(function (x) { return x.card === a.card; })[0];
    if (!u) throw new Error('Bu eşya şu anda kullanılamaz');
    if (u.targets && u.targets.indexOf(a.target) < 0) throw new Error('Hedef geçersiz');
    if (u.nums && u.nums.indexOf(a.num) < 0) throw new Error('Sayı geçersiz');
    var p = s.turn, pl = s.players[p], id = a.card;
    s.itemUsed = true;
    var hidden = id === 'ag' || id === 'sepet';
    ev(s, p, 'item', hidden ? name(s, p) + ' gizli bir şey yaptı…' : name(s, p) + ' kullandı: ' + CARD[id].name + (u.targets ? ' → ' + name(s, a.target) : '') + '.', hidden ? { card: id, secret: true } : { card: id });
    spend(s, p, id);
    if (u.targets) return front(s, [{ t: 'attack', from: p, to: a.target, card: id }]);
    switch (id) {
      case 'ag': case 'sepet': s.traps.push({ sq: pl.pos, type: id, owner: p }); break;
      case 'kutsama': front(s, [{ t: 'fwd', p: p, n: 3 }]); break;
      case 'hali': front(s, [{ t: 'fwd', p: p, n: 8 }]); break;
      case 'cift': s.flags.cift = true; break;
      case 'hileli': s.flags.hileli = a.num; break;
      case 'tas': s.flags.tas = true; break;
      case 'pusula': s.flags.pusula = true; break;
      case 'kure': pl.oracle = true; break;
      case 'merdiven': { var b = ladder(pl.pos); pl.pos = BR[b]; ev(s, p, 'bridge', name(s, p) + ' ip merdivenle ' + BR[b] + '. kareye geçti.'); break; }
    }
  }

  function actor(s) { return s.pending ? s.pending.p : s.turn; }

  function apply(state, a) {
    var s = JSON.parse(JSON.stringify(state));
    if (s.winner !== null) throw new Error('Oyun bitti');
    if (a.type === 'choose') {
      if (!s.pending) throw new Error('Bekleyen seçim yok');
      if (!s.pending.options.some(function (o) { return o.v === a.value; })) throw new Error('Geçersiz seçim');
      var k = s.pending.task;
      k.answer = a.value;
      s.pending = null;
      front(s, [k]);
    } else {
      if (s.pending) throw new Error('Önce seçim yapılmalı');
      if (a.type === 'roll') {
        if (s.phase !== 'roll') throw new Error('Zar atılamaz');
        s.phase = 'busy';
        s.queue.push({ t: 'dice' }, { t: 'afterRoll' });
      } else if (a.type === 'use') {
        var moved = s.phase === 'moved';
        useItem(s, a);
        if (moved) s.queue.push({ t: 'endTurn' });
      } else if (a.type === 'end') {
        if (s.phase !== 'moved') throw new Error('Tur bitirilemez');
        nextTurn(s);
      } else throw new Error('Bilinmeyen hamle');
    }
    run(s);
    return s;
  }

  var Engine = { newGame: newGame, apply: apply, usable: usable, actor: actor, ladder: ladder };
  root.Engine = Engine;
  if (typeof module !== 'undefined') module.exports = Engine;
})(typeof window !== 'undefined' ? window : globalThis);
