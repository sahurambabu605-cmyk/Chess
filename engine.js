// Chess rules and a small computer opponent. Board: 64 squares, index 0 = a8, 63 = h1.
(function (root) {
  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const colorOf = p => (p === p.toUpperCase() ? 'w' : 'b');
  const DIRS = {
    n: [[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]],
    b: [[1,1],[1,-1],[-1,1],[-1,-1]],
    r: [[1,0],[-1,0],[0,1],[0,-1]],
  };
  DIRS.q = DIRS.k = DIRS.b.concat(DIRS.r);
  const at = (r, c) => (r >= 0 && r < 8 && c >= 0 && c < 8 ? r * 8 + c : -1);

  function parse(fen = START) {
    const [rows, turn, castle, ep, half, full] = fen.split(' ');
    const board = [];
    for (const ch of rows.replace(/\//g, ''))
      if (/\d/.test(ch)) for (let i = 0; i < +ch; i++) board.push('');
      else board.push(ch);
    return {
      board, turn, castle: castle === '-' ? '' : castle,
      ep: ep === '-' ? -1 : (8 - +ep[1]) * 8 + ep.charCodeAt(0) - 97,
      half: +half || 0, full: +full || 1,
    };
  }

  function attacked(s, sq, by) {
    const r = sq >> 3, c = sq % 8;
    const is = (i, types) => i >= 0 && s.board[i] && colorOf(s.board[i]) === by &&
      types.includes(s.board[i].toLowerCase());
    const pr = by === 'w' ? r + 1 : r - 1;
    if (is(at(pr, c - 1), 'p') || is(at(pr, c + 1), 'p')) return true;
    if (DIRS.n.some(([dr, dc]) => is(at(r + dr, c + dc), 'n'))) return true;
    if (DIRS.k.some(([dr, dc]) => is(at(r + dr, c + dc), 'k'))) return true;
    for (const [types, dirs] of [['bq', DIRS.b], ['rq', DIRS.r]])
      for (const [dr, dc] of dirs)
        for (let i = 1; ; i++) {
          const t = at(r + dr * i, c + dc * i);
          if (t < 0) break;
          if (s.board[t]) { if (is(t, types)) return true; break; }
        }
    return false;
  }

  const inCheck = (s, color = s.turn) =>
    attacked(s, s.board.indexOf(color === 'w' ? 'K' : 'k'), color === 'w' ? 'b' : 'w');

  function pseudoMoves(s) {
    const out = [], me = s.turn, them = me === 'w' ? 'b' : 'w';
    const add = (from, to, extra) => out.push({ from, to, ...extra });
    s.board.forEach((p, from) => {
      if (!p || colorOf(p) !== me) return;
      const r = from >> 3, c = from % 8, type = p.toLowerCase();
      if (type === 'p') {
        const d = me === 'w' ? -1 : 1;
        const pawn = (to, extra) => {
          if (to >> 3 === 0 || to >> 3 === 7)
            for (const promo of 'qrbn') add(from, to, { ...extra, promo });
          else add(from, to, extra);
        };
        const one = at(r + d, c);
        if (one >= 0 && !s.board[one]) {
          pawn(one);
          const two = at(r + 2 * d, c);
          if (r === (me === 'w' ? 6 : 1) && !s.board[two]) add(from, two, { double: true });
        }
        for (const dc of [-1, 1]) {
          const to = at(r + d, c + dc);
          if (to < 0) continue;
          if (s.board[to] && colorOf(s.board[to]) === them) pawn(to);
          else if (to === s.ep) add(from, to, { enPassant: true });
        }
        return;
      }
      for (const [dr, dc] of DIRS[type])
        for (let i = 1; ; i++) {
          const to = at(r + dr * i, c + dc * i);
          if (to < 0) break;
          if (!s.board[to] || colorOf(s.board[to]) === them) add(from, to);
          if (s.board[to] || type === 'n' || type === 'k') break;
        }
      if (type === 'k') {
        const home = me === 'w' ? 60 : 4, rook = me === 'w' ? 'R' : 'r';
        if (from !== home || attacked(s, home, them)) return;
        const [ks, qs] = me === 'w' ? ['K', 'Q'] : ['k', 'q'];
        if (s.castle.includes(ks) && s.board[home + 3] === rook &&
            !s.board[home + 1] && !s.board[home + 2] && !attacked(s, home + 1, them))
          add(from, home + 2, { castle: 'k' });
        if (s.castle.includes(qs) && s.board[home - 4] === rook &&
            !s.board[home - 1] && !s.board[home - 2] && !s.board[home - 3] &&
            !attacked(s, home - 1, them))
          add(from, home - 2, { castle: 'q' });
      }
    });
    return out;
  }

  function apply(s, m) {
    const board = s.board.slice(), p = board[m.from], me = s.turn;
    const capture = !!board[m.to] || !!m.enPassant;
    board[m.to] = m.promo ? (me === 'w' ? m.promo.toUpperCase() : m.promo) : p;
    board[m.from] = '';
    if (m.enPassant) board[m.to + (me === 'w' ? 8 : -8)] = '';
    if (m.castle) {
      const rf = m.castle === 'k' ? m.from + 3 : m.from - 4;
      const rt = m.castle === 'k' ? m.from + 1 : m.from - 1;
      board[rt] = board[rf]; board[rf] = '';
    }
    let castle = s.castle;
    const lose = { 60: 'KQ', 4: 'kq', 63: 'K', 56: 'Q', 7: 'k', 0: 'q' };
    for (const sq of [m.from, m.to])
      for (const f of lose[sq] || '') castle = castle.replace(f, '');
    return {
      board, castle, turn: me === 'w' ? 'b' : 'w',
      ep: m.double ? (m.from + m.to) / 2 : -1,
      half: capture || p.toLowerCase() === 'p' ? 0 : s.half + 1,
      full: s.full + (me === 'b' ? 1 : 0),
    };
  }

  const legalMoves = s => pseudoMoves(s).filter(m => !inCheck(apply(s, m), s.turn));

  // Identifies a position for the repetition rule.
  function key(s) {
    const ep = s.ep >= 0 && legalMoves(s).some(m => m.enPassant) ? s.ep : -1;
    return s.board.map(p => p || '.').join('') + s.turn + s.castle + ep;
  }

  function status(s, history = []) {
    if (!legalMoves(s).length)
      return inCheck(s) ? 'checkmate' : 'stalemate';
    if (s.half >= 100) return 'fifty-move rule';
    const k = key(s);
    if (history.filter(h => h === k).length >= 3) return 'threefold repetition';
    const rest = s.board.map((p, i) => ({ p: p.toLowerCase(), shade: ((i >> 3) + i) % 2 }))
      .filter(x => x.p && x.p !== 'k');
    if (!rest.length || (rest.length === 1 && 'bn'.includes(rest[0].p)) ||
        rest.every(x => x.p === 'b' && x.shade === rest[0].shade))
      return 'insufficient material';
    return null;
  }

  // Computer opponent: alpha-beta search over material and piece placement.
  const VALUE = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
  function evaluate(s) {
    let score = 0;
    s.board.forEach((p, i) => {
      if (!p) return;
      const t = p.toLowerCase(), w = colorOf(p) === 'w';
      const r = i >> 3, c = i % 8, centre = 7 - Math.abs(3.5 - r) - Math.abs(3.5 - c);
      let v = VALUE[t];
      if (t === 'p') v += (w ? 6 - r : r - 1) * 8 + centre * 2;
      else if (t === 'n' || t === 'b') v += centre * 6;
      else if (t === 'k') v -= centre * 4;
      score += w ? v : -v;
    });
    return s.turn === 'w' ? score : -score;
  }
  const ordered = (s, moves) => {
    const rank = m => (s.board[m.to] ? 10 * VALUE[s.board[m.to].toLowerCase()] -
      VALUE[s.board[m.from].toLowerCase()] + 10000 : 0) + (m.promo ? VALUE[m.promo] : 0);
    return moves.sort((a, b) => rank(b) - rank(a));
  };
  // Follow captures to the end so the computer does not stop mid-exchange.
  function quiet(s, a, b, depth) {
    const stand = evaluate(s);
    if (stand >= b || depth === 0) return stand;
    a = Math.max(a, stand);
    for (const m of ordered(s, pseudoMoves(s).filter(x => s.board[x.to]))) {
      const next = apply(s, m);
      if (inCheck(next, s.turn)) continue;
      const v = -quiet(next, -b, -a, depth - 1);
      if (v >= b) return v;
      a = Math.max(a, v);
    }
    return a;
  }
  function search(s, depth, a, b, ply) {
    if (depth === 0) return quiet(s, a, b, 4);
    const moves = legalMoves(s);
    if (!moves.length) return inCheck(s) ? -100000 + ply : 0;
    if (s.half >= 100) return 0;
    for (const m of ordered(s, moves)) {
      const v = -search(apply(s, m), depth - 1, -b, -a, ply + 1);
      if (v >= b) return v;
      a = Math.max(a, v);
    }
    return a;
  }
  function bestMove(s, depth, history = []) {
    let best = null, top = -Infinity;
    const moves = ordered(s, legalMoves(s).sort(() => Math.random() - 0.5));
    for (const m of moves) {
      const next = apply(s, m);
      let v = -search(next, depth - 1, -Infinity, -top, 1);
      const k = key(next);
      if (history.filter(h => h === k).length >= 2) v = 0; // would be a draw
      if (v > top) { top = v; best = m; }
    }
    return best;
  }

  const api = { parse, legalMoves, apply, inCheck, status, key, bestMove, colorOf };
  if (typeof module !== 'undefined') module.exports = api; else root.Chess = api;
})(this);
