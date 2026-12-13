/* Tahta: arka plan, kareler, piyonlar ve piyon animasyonu (SVG). */
(function () {
  var D = window.DATA, NS = 'http://www.w3.org/2000/svg';
  var CARD_ICON = '<rect x="6" y="9" width="17" height="24" rx="3" transform="rotate(-14 14.5 21)" fill="#CDBBEA" stroke="#2A1847" stroke-width="1.5"/><rect x="15" y="7" width="18" height="26" rx="3" transform="rotate(10 24 20)" fill="#fff" stroke="#2A1847" stroke-width="1.5"/><path d="M24 13 L26 18 L31 19 L27 22.5 L28 28 L23.6 25 L19 27.5 L20.6 22 L17 18 L22 17.8 Z" fill="#F2A900"/>';
  var BRIDGE_ICON = '<path d="M3 17 Q20 5 37 17 L37 33 L31 33 Q31 23 20 23 Q9 23 9 33 L3 33 Z" fill="#6B3F1D"/><path d="M3 12 Q20 0 37 12" fill="none" stroke="#2D1B10" stroke-width="2.5"/><path d="M5 11V17M12.5 7V13M20 6V11M27.5 7V13M35 11V17" stroke="#2D1B10" stroke-width="2"/><path d="M2 36 q4.5 -3 9 0 t9 0 t9 0 t9 0" fill="none" stroke="#1B62A8" stroke-width="2"/>';
  var ZONE = { col: '#FFF0C9', buz: '#EAF6FF', orman: '#D5EDB9' };

  function el(tag, attrs, parent) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function text(parent, x, y, str, attrs) {
    var t = el('text', Object.assign({ x: x, y: y, 'text-anchor': 'middle' }, attrs), parent);
    t.textContent = str;
    return t;
  }
  function center(pos) {
    if (pos <= 0) return [368, 168];
    if (pos > D.LAST) return [0, 375];
    var s = D.SQUARES[pos];
    return [s.x + 10, s.y + 10];
  }

  function create(container) {
    var svg = el('svg', { viewBox: '-30 140 830 775', 'class': 'board', role: 'img', 'aria-label': 'Oyun haritası' });
    svg.innerHTML = window.BOARD_ART;
    text(svg, 150, 180, 'Üç Diyar Yarışı', { 'font-size': 30, 'class': 'title', fill: '#FFF4DC' });
    text(svg, 150, 200, 'Çöl · Buzul · Orman', { 'font-size': 12, fill: '#E3F0D8' });
    var tiles = el('g', {}, svg);
    D.SQUARES.slice(1).forEach(function (s) {
      var g = el('g', {}, tiles), bg = ZONE[s.zone], fg = '#1D1A16';
      if (s.delta > 0) { bg = '#1B62A8'; fg = '#fff'; }
      else if (s.delta < 0) { bg = '#A8321F'; fg = '#fff'; }
      else if (s.card) { bg = '#5B3A8E'; fg = '#fff'; }
      else if (D.BRIDGES[s.n]) bg = '#FFC53D';
      el('rect', { x: s.x + 0.7, y: s.y + 0.7, width: 18.6, height: s.x === 60 && s.y > 525 && s.y < 640 ? 17.8 : 18.6, rx: 4, fill: bg, stroke: '#3A2A18', 'stroke-width': 0.8 }, g);
      if (s.card || D.BRIDGES[s.n]) el('g', { transform: 'translate(' + (s.x + 3) + ' ' + (s.y + 4.5) + ') scale(0.35)' }, g).innerHTML = s.card ? CARD_ICON : BRIDGE_ICON;
      if (s.delta) text(g, s.x + 10, s.y + 16, (s.delta > 0 ? '+' : '−') + Math.abs(s.delta), { 'font-size': 9.5, 'font-weight': 900, fill: fg });
      text(g, s.x + 2.2, s.y + 6.2, s.n, { 'font-size': 5.2, 'font-weight': 800, fill: fg, 'text-anchor': 'start' });
      var tip = el('title', {}, g), ev = D.EVENTS[s.n];
      tip.textContent = s.n + '. kare' + (ev ? ' — ' + ev[0] + ': ' + ev[1] : s.card ? ' — Kart' : D.BRIDGES[s.n] ? ' — Köprü: ' + D.BRIDGES[s.n] : '');
    });
    el('rect', { x: 390, y: 150, width: 80, height: 30, rx: 15, fill: '#fff', stroke: '#B4235A', 'stroke-width': 2 }, svg);
    text(svg, 430, 169, 'BAŞLANGIÇ', { 'font-size': 11, 'font-weight': 900 });
    text(svg, 0, 380, 'BİTİŞ', { 'font-size': 15, 'font-weight': 900, transform: 'rotate(-90 0 375)' });
    var trapLayer = el('g', {}, svg), pawnLayer = el('g', {}, svg);
    container.textContent = '';
    container.appendChild(svg);

    var pawns = [], shown = [];

    function layout(active) {
      var groups = {};
      shown.forEach(function (p, i) { (groups[p] = groups[p] || []).push(i); });
      pawns.forEach(function (g, i) {
        var grp = groups[shown[i]], k = grp.indexOf(i), c = center(shown[i]), dx = 0, dy = 0;
        if (grp.length > 1) { dx = ((k % 3) - (Math.min(grp.length, 3) - 1) / 2) * 9; dy = k >= 3 ? 6 : grp.length > 3 ? -6 : 0; }
        g.setAttribute('transform', 'translate(' + (c[0] + dx) + ' ' + (c[1] + dy - 3) + ')');
        g.classList.toggle('active', i === active);
      });
    }

    function setPlayers(players) {
      pawnLayer.textContent = '';
      pawns = players.map(function (p) {
        var g = el('g', { 'class': 'pawn' }, pawnLayer), col = D.COLORS[p.color];
        el('circle', { r: 11, 'class': 'halo', fill: 'none', stroke: '#fff', 'stroke-width': 2 }, g);
        el('ellipse', { cx: 0, cy: 8, rx: 7, ry: 2.5, fill: 'rgba(0,0,0,.35)' }, g);
        el('path', { d: 'M-7 8 Q-6 1 -2.6 -1 A5 5 0 1 1 2.6 -1 Q6 1 7 8 Z', fill: col, stroke: '#fff', 'stroke-width': 1.4 }, g);
        text(g, 0, 6.5, String(p.color + 1), { 'font-size': 6, 'font-weight': 900, fill: p.color === 2 ? '#111' : '#fff' });
        el('title', {}, g).textContent = p.name;
        return g;
      });
      shown = players.map(function (p) { return p.pos; });
      layout(-1);
    }

    // Piyonları yeni yerlerine götürür: kısa mesafede kare kare, uzun mesafede tek sıçrayış
    function move(players, active, done) {
      var queue = [];
      players.forEach(function (p, i) {
        var from = shown[i], to = p.pos;
        if (from === to) return;
        var d = Math.abs(to - from), step = to > from ? 1 : -1;
        if (d <= 14) for (var x = from + step; x !== to + step; x += step) queue.push([i, x]);
        else queue.push([i, to]);
      });
      var fast = document.hidden ? 0 : 130;
      (function next() {
        var q = queue.shift();
        if (!q) { layout(active); return done && done(); }
        shown[q[0]] = q[1];
        layout(active);
        setTimeout(next, fast);
      })();
    }

    function setTraps(traps, viewer) {
      trapLayer.textContent = '';
      traps.forEach(function (t) {
        if (t.owner !== viewer) return; // tuzakları yalnızca sahibi görür
        var c = center(t.sq), g = el('g', { transform: 'translate(' + (c[0] + 6) + ' ' + (c[1] + 6) + ')' }, trapLayer);
        el('circle', { r: 4.5, fill: '#111', stroke: '#FFC53D', 'stroke-width': 1 }, g);
        text(g, 0, 2.6, '!', { 'font-size': 7, 'font-weight': 900, fill: '#FFC53D' });
      });
    }

    var zoom = 1;
    function focus(pos) {
      var c = center(pos), r = svg.getBoundingClientRect();
      container.scrollTo({ left: (c[0] + 30) / 830 * r.width - container.clientWidth / 2, top: (c[1] - 140) / 775 * r.height - container.clientHeight / 2, behavior: 'smooth' });
    }
    function setZoom(z, pos) {
      zoom = Math.max(1, Math.min(3.5, z));
      svg.style.width = zoom * 100 + '%';
      if (pos !== undefined) focus(pos);
    }

    return { setPlayers: setPlayers, move: move, setTraps: setTraps, setZoom: setZoom, getZoom: function () { return zoom; }, focus: focus, layout: layout };
  }

  window.Board = { create: create, CARD_ICON: CARD_ICON };
})();
