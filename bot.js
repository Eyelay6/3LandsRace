/* Basit bot: hedefe en çok yaklaştıran ya da rakibi en çok geriletecek hamleyi seçer. */
(function (root) {
  var D = root.DATA || require('./data.js');
  var E = root.Engine || require('./engine.js');
  // Eşyaların saklanmaya değerliliği (atılacak eşya seçilirken)
  var VALUE = { kalkan: 9, yansitan: 9, hali: 8, degisim: 8, tufek: 7, merdiven: 7, nazar: 7, capa: 6, cift: 6, asa: 6, kement: 6, hileli: 6, kutsama: 5, sapan: 5, sepet: 5, maymun: 5, ag: 4, ates: 4, kartopu: 4, panzehir: 4, kurk: 4, tas: 3, pusula: 3, kure: 3 };

  // Zarla gelinecek karenin yaklaşık değeri
  function worth(pos) {
    if (pos > D.LAST) return 1000;
    pos = Math.max(1, pos);
    if (D.BRIDGES[pos]) pos = D.BRIDGES[pos];
    var sq = D.SQUARES[pos], v = pos + sq.delta;
    if (sq.card) v += 2;
    return v;
  }

  function leader(s, ids) {
    return ids.slice().sort(function (a, b) { return s.players[b].pos - s.players[a].pos; })[0];
  }

  function chooseItem(s) {
    var me = s.players[s.turn], list = E.usable(s), best = null, score = 0;
    list.forEach(function (u) {
      var sc = 0, act = { type: 'use', card: u.card }, t = u.targets ? leader(s, u.targets) : null;
      if (u.targets) act.target = t;
      var tp = t === null ? 0 : s.players[t].pos;
      switch (u.card) {
        case 'tufek': sc = 9; break;
        case 'sapan': sc = 5; break;
        case 'kartopu': sc = tp >= me.pos - 3 ? 3 : 0; break;
        case 'asa': sc = tp >= me.pos - 3 ? 5 : 0; break;
        case 'kement': sc = Math.min(8, tp - me.pos); break;
        case 'degisim': sc = tp - me.pos >= 4 ? tp - me.pos : 0; break;
        case 'maymun': sc = me.inv.length < D.MAX_INV ? 4 : 0; break;
        case 'ag': case 'sepet':
          sc = s.players.some(function (o, i) { return i !== s.turn && o.pos > 0 && o.pos < me.pos && me.pos - o.pos <= 12; }) ? 3 : 0; break;
        case 'kutsama': sc = 4; break;
        case 'hali': sc = 8; break;
        case 'cift': sc = 4; break;
        case 'merdiven': sc = 10; break;
        case 'kure': sc = 2; break;
        case 'hileli': {
          var bn = 1;
          u.nums.forEach(function (n) { if (worth(me.pos + n) > worth(me.pos + bn)) bn = n; });
          act.num = bn; sc = worth(me.pos + bn) - me.pos >= 7 || me.pos > 170 ? 7 : 0; break;
        }
        case 'tas': sc = 2; break;
        case 'pusula': sc = 0; for (var r = 1; r <= 6; r++) if (worth(me.pos - r) > me.pos + 8) sc = 3; break;
      }
      if (sc > score) { score = sc; best = act; }
    });
    return best;
  }

  function choose(s) {
    var q = s.pending, me = s.players[q.p], opts = q.options;
    switch (q.kind) {
      case 'defend': return opts[0].v === 'kalkan' || opts[0].v === 'yansitan' ? (opts.filter(function (o) { return o.v === 'yansitan'; })[0] || opts[0]).v : 'yes';
      case 'reroll': return q.task.r <= 3 ? 'yes' : 'no';
      case 'direction': return worth(me.pos - q.task.r) > worth(me.pos + q.task.r) ? 'back' : 'fwd';
      case 'oracle': {
        var rank = function (id) { var c = D.CARD[id]; return c.type === 'good' ? 6 : c.type === 'item' ? VALUE[id] : 0; };
        return rank(opts[0].v) >= rank(opts[1].v) ? opts[0].v : opts[1].v;
      }
      case 'discard': case 'giftItem':
        return opts.slice().sort(function (a, b) { return VALUE[a.v] - VALUE[b.v]; })[0].v;
      case 'giftTarget':
        return opts.slice().sort(function (a, b) { return s.players[a.v].pos - s.players[b.v].pos; })[0].v;
    }
    return opts[0].v;
  }

  function act(s) {
    if (s.pending) return { type: 'choose', value: choose(s) };
    var item = chooseItem(s);
    if (item) return item;
    return s.phase === 'roll' ? { type: 'roll' } : { type: 'end' };
  }

  var Bot = { act: act };
  root.Bot = Bot;
  if (typeof module !== 'undefined') module.exports = Bot;
})(typeof window !== 'undefined' ? window : globalThis);
