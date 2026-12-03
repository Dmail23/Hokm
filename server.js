// Hokm server. Run with: node server.js   (no packages to install)
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const PORT = process.env.PORT || 3000, SU = ['S', 'H', 'D', 'C'], rooms = new Map();
const sh = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const P = c => ({ s: c[0], r: +c.slice(1) });
const legal = (h, t, c) => !t.length || c[0] === t[0].card[0] || !h.some(x => x[0] === t[0].card[0]);
const winner = (tr, t) => { let b = tr[0]; for (const x of tr.slice(1)) { if (x.card[0] === b.card[0]) { if (P(x.card).r > P(b.card).r) b = x; } else if (x.card[0] === t && b.card[0] !== t) b = x; } return b.seat; };
const humans = r => r.seats.filter(s => s && !s.bot);
const seatOf = (r, id) => r.seats.findIndex(s => s && s.id === id);

function view(r, id) {
  const me = seatOf(r, id); let mine = me < 0 ? [] : r.hands[me];
  if (r.phase === 'trump') mine = me === r.hakem ? mine.slice(0, 5) : [];
  return { code: r.code, title: r.title, phase: r.phase, me, host: r.host === id,
    seats: r.seats.map((s, i) => s && { name: s.name, bot: !!s.bot, off: !!s.off, n: r.hands[i].length }),
    hakem: r.hakem, trump: r.trump, turn: r.turn, trick: r.trick, tw: r.tw, scores: r.scores, last: r.last,
    winner: r.winner, winTeam: r.winTeam, next: r.next, msg: r.msg, hand: mine };
}
function pub(r) {
  for (const [id, set] of r.conns) for (const res of set) res.write('data: ' + JSON.stringify(view(r, id)) + '\n\n');
  botStep(r);
}
function botPick(r, seat) {
  const h = r.hands[seat], tr = r.trick, t = r.trump, v = c => P(c).r;
  const ok = h.filter(c => legal(h, tr, c)), nt = ok.filter(c => c[0] !== t), cheap = nt.length ? nt : ok;
  const low = a => a.slice().sort((x, y) => v(x) - v(y))[0], high = a => a.slice().sort((x, y) => v(y) - v(x))[0];
  if (!tr.length) return high(cheap);
  const w = winner(tr, t), wc = tr.find(x => x.seat === w).card;
  if (w % 2 === seat % 2) return low(cheap);
  const win = ok.filter(c => c[0] === wc[0] ? v(c) > v(wc) : (c[0] === t && wc[0] !== t));
  return win.length ? low(win) : low(cheap);
}
function botStep(r) {
  clearTimeout(r.bt);
  if (!['trump', 'play'].includes(r.phase) || r.turn < 0) return;
  const s = r.seats[r.turn]; if (!s || !s.bot) return;
  r.bt = setTimeout(() => {
    if (!rooms.has(r.code) || r.seats[r.turn] !== s) return;
    if (r.phase === 'trump') {
      const n = {}; r.hands[r.hakem].slice(0, 5).forEach(c => n[c[0]] = (n[c[0]] || 0) + 1);
      setTrump(r, r.hakem, SU.slice().sort((a, b) => (n[b] || 0) - (n[a] || 0))[0]);
    } else playCard(r, r.turn, botPick(r, r.turn));
  }, r.phase === 'trump' ? 1300 : 1000);
}
function startGame(r) {
  r.seats = r.seats.map((s, i) => s || { bot: true, name: 'Computer ' + (i + 1) });
  const d = sh(SU.flatMap(s => Array.from({ length: 13 }, (_, i) => s + (i + 2))));
  r.hands = [0, 1, 2, 3].map(i => d.slice(i * 13, i * 13 + 13));
  r.hakem = r.next ?? Math.floor(Math.random() * 4);
  Object.assign(r, { phase: 'trump', trump: '', turn: r.hakem, tw: [0, 0], trick: [], last: null, winner: -1, winTeam: -1, msg: '' });
  pub(r);
}
function setTrump(r, seat, s) {
  if (r.phase !== 'trump' || r.turn !== seat || !SU.includes(s)) return;
  r.trump = s; r.phase = 'play'; pub(r);
}
function playCard(r, seat, card) {
  if (r.phase !== 'play' || r.turn !== seat) return;
  const h = r.hands[seat]; if (!h.includes(card) || !legal(h, r.trick, card)) return;
  r.hands[seat] = h.filter(c => c !== card); r.trick.push({ seat, card });
  if (r.trick.length < 4) { r.turn = (seat + 1) % 4; return pub(r); }
  const w = winner(r.trick, r.trump); r.turn = -1; r.winner = w; r.msg = r.seats[w].name + ' wins the trick.'; pub(r);
  setTimeout(() => {
    if (rooms.get(r.code) !== r) return;
    r.last = { cards: r.trick, w }; r.trick = []; r.winner = -1; r.msg = ''; r.tw[w % 2]++;
    if (r.tw[w % 2] >= 7) { r.phase = 'done'; r.winTeam = w % 2; r.scores[w % 2]++; r.next = w; r.turn = -1; }
    else r.turn = w;
    pub(r);
  }, 1700);
}
function leave(r, id) {
  const i = seatOf(r, id); if (i < 0) return;
  if (r.phase === 'lobby') r.seats[i] = null; else r.seats[i] = { bot: true, name: r.seats[i].name + ' (bot)' };
  const set = r.conns.get(id); if (set) { for (const res of set) { res.write('data: {"gone":true}\n\n'); res.end(); } r.conns.delete(id); }
  const hs = humans(r);
  if (!hs.length) { clearTimeout(r.bt); rooms.delete(r.code); return; }
  if (r.host === id) r.host = hs[0].id;
  pub(r);
}
const J = (s, o, c = 200) => { s.writeHead(c, { 'Content-Type': 'application/json' }); s.end(JSON.stringify(o)); };
const nm = n => String(n || 'Player').trim().slice(0, 16) || 'Player';

http.createServer((q, s) => {
  const u = new URL(q.url, 'http://x');
  if (u.pathname === '/' || u.pathname === '/index.html') {
    s.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return s.end(fs.readFileSync(path.join(__dirname, 'index.html')));
  }
  if (u.pathname === '/api/rooms') {
    return J(s, [...rooms.values()].map(r => ({ code: r.code, title: r.title, phase: r.phase, players: humans(r).length, host: (r.seats.find(x => x && x.id === r.host) || {}).name })));
  }
  if (u.pathname === '/api/events') {
    const r = rooms.get((u.searchParams.get('code') || '').toUpperCase()), id = u.searchParams.get('id');
    s.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    if (!r || seatOf(r, id) < 0) { s.write('data: {"gone":true}\n\n'); return s.end(); }
    if (!r.conns.has(id)) r.conns.set(id, new Set()); r.conns.get(id).add(s);
    r.seats[seatOf(r, id)].off = false;
    s.write('data: ' + JSON.stringify(view(r, id)) + '\n\n'); pub(r);
    const ping = setInterval(() => s.write(': ping\n\n'), 15000);
    q.on('close', () => {
      clearInterval(ping); const set = r.conns.get(id); if (set) { set.delete(s); if (set.size) return; r.conns.delete(id); }
      const i = seatOf(r, id); if (i < 0) return; r.seats[i].off = true; pub(r);
      setTimeout(() => { if (rooms.get(r.code) === r && !r.conns.has(id)) leave(r, id); }, 25000);
    });
    return;
  }
  if (q.method !== 'POST') { s.writeHead(404); return s.end(); }
  let body = ''; q.on('data', c => { body += c; if (body.length > 1e4) q.destroy(); });
  q.on('end', () => {
    let b; try { b = JSON.parse(body || '{}'); } catch (e) { return J(s, { error: 'Bad request.' }, 400); }
    const id = String(b.id || ''); if (!id) return J(s, { error: 'Missing id.' }, 400);
    if (u.pathname === '/api/create') {
      if (rooms.size > 200) return J(s, { error: 'Server is full.' });
      let code; do { code = Array.from({ length: 4 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ'[Math.floor(Math.random() * 24)]).join(''); } while (rooms.has(code));
      const name = nm(b.name);
      rooms.set(code, { code, title: String(b.title || '').trim().slice(0, 30) || name + '’s game', host: id, phase: 'lobby',
        seats: [{ id, name }, null, null, null], hands: [[], [], [], []], hakem: 0, trump: '', turn: -1, trick: [], tw: [0, 0],
        scores: [0, 0], last: null, winner: -1, winTeam: -1, msg: '', next: null, conns: new Map(), bt: null });
      return J(s, { code });
    }
    const r = rooms.get(String(b.code || '').toUpperCase());
    if (!r) return J(s, { error: 'That game doesn’t exist anymore.' });
    const me = seatOf(r, id);
    if (u.pathname === '/api/join') {
      if (me >= 0) return J(s, { code: r.code });
      if (r.phase !== 'lobby') return J(s, { error: 'That game has already started.' });
      const i = r.seats.findIndex(x => !x); if (i < 0) return J(s, { error: 'That lobby is full.' });
      r.seats[i] = { id, name: nm(b.name) }; pub(r); return J(s, { code: r.code });
    }
    if (me < 0) return J(s, { error: 'You aren’t in this game.' });
    if (u.pathname === '/api/leave') leave(r, id);
    else if (u.pathname === '/api/start' && r.host === id && r.phase === 'lobby') startGame(r);
    else if (u.pathname === '/api/next' && r.host === id && r.phase === 'done') startGame(r);
    else if (u.pathname === '/api/trump') setTrump(r, me, b.suit);
    else if (u.pathname === '/api/play') playCard(r, me, String(b.card));
    J(s, { ok: true });
  });
}).listen(PORT, '0.0.0.0', () => {
  console.log('Hokm is running.\n  On this computer: http://localhost:' + PORT);
  for (const l of Object.values(os.networkInterfaces())) for (const a of l) if (a.family === 'IPv4' && !a.internal) console.log('  Same Wi-Fi:       http://' + a.address + ':' + PORT);
});
