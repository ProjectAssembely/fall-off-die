// Online play for ordinary web hosting (GitHub Pages): browsers connect straight to each other with PeerJS.
// It offers the same few calls as the room used on claude.ai, so game.js does not care which one it has.
// One player claims a well-known id and becomes the host; everyone else connects to that player.
// window.PEER_OPTIONS can point at your own PeerServer; the default is PeerJS's free public one.
const directRoom = (() => {
  const PREFIX = 'fall-off-die-v1-', ENDS = ['', '-b', '-c', '-d'], MAX_GUESTS = 9, SILENT = 5000;
  let loading;
  const loadPeer = () => loading ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'lib/peerjs.min.js'; s.onload = ok; s.onerror = () => { loading = null; no(new Error('peerjs did not load')); }; document.head.append(s); });
  const once = (thing, good, ms) => new Promise((ok, no) => { const t = setTimeout(() => no(new Error('timeout')), ms); thing.on(good, v => { clearTimeout(t); ok(v); }); thing.on('error', e => { clearTimeout(t); no(e); }); });

  // mustExist: only join a game that is already open, never start one. Fails with why = 'none' or 'full'
  async function join(name, mustExist) {
    const self = {peer: 'p' + Math.random().toString(36).slice(2, 12), presence: {}, sameTab: true, kind: 'viewer'};
    const links = new Map(); let peer = null, notify = null, left = false, seq = 0;
    const changed = () => notify?.();
    const drop = conn => { if (links.delete(conn)) changed(); try { conn.close(); } catch {} };
    const post = conn => { if (conn.open && (conn.dataChannel?.bufferedAmount || 0) < 60000) try { conn.send({i: self.peer, n: ++seq, p: self.presence}); } catch {} };
    function link(conn) {
      const q = {peer: '', presence: {}, sameTab: false, kind: 'viewer', n: 0, heard: Date.now()}; links.set(conn, q);
      conn.on('data', m => {
        if (!m || typeof m !== 'object') return; if (m.full) { drop(conn); return; }
        if (typeof m.i !== 'string' || typeof m.p !== 'object' || !m.p || !(m.n > q.n)) return;
        q.peer = m.i.slice(0, 20); q.n = m.n; q.presence = m.p; q.heard = Date.now(); changed();
      });
      conn.on('close', () => drop(conn)); conn.on('error', () => drop(conn)); post(conn);
    }
    const room = {
      boss: false,
      peers: () => [self, ...[...links.values()].filter(q => q.peer)],
      onPeers(f) { notify = f; return () => { notify = null; }; },
      async presence(patch) { for (const k in patch) if (patch[k] === null) delete self.presence[k]; else self.presence[k] = patch[k]; for (const c of links.keys()) post(c); },
      async leave() { left = true; clearInterval(tidy); removeEventListener('pagehide', bye); links.clear(); peer?.destroy(); },
      async findGame() {            // join a game that must already be open: ask for all its possible ids at once
        const guest = new Peer(window.PEER_OPTIONS || {}); await once(guest, 'open', 7000);
        let missing = 0, full = false; const tries = ENDS.map(end => guest.connect(PREFIX + name + end, {serialization: 'json', reliable: false}));
        const conn = await new Promise(ok => {
          setTimeout(ok, 9000); guest.on('error', e => { if (e.type !== 'peer-unavailable' || ++missing === ENDS.length) ok(); });
          for (const c of tries) c.on('data', m => { if (m?.full) { full = true; ok(); } else ok(c); });
        });
        for (const c of tries) if (c !== conn) c.close();
        if (!conn || left) { guest.destroy(); throw Object.assign(new Error('no game'), {why: full ? 'full' : 'none'}); }
        peer = guest; link(conn);
      },
      async elect() {               // become the host, or find them. true when we are the host
        for (const c of [...links.keys()]) drop(c); peer?.destroy(); peer = null; room.boss = false;
        for (const end of ENDS) for (let go = 0; go < 2 && !left; go++) {
          const id = PREFIX + name + end, own = new Peer(id, window.PEER_OPTIONS || {});
          try { await once(own, 'open', 7000); } catch (e) {
            own.destroy(); if (e.type !== 'unavailable-id') throw e;
            const guest = new Peer(window.PEER_OPTIONS || {});
            try {
              await once(guest, 'open', 7000);
              const conn = guest.connect(id, {serialization: 'json', reliable: false});
              await Promise.race([once(conn, 'open', 8000), new Promise((_, no) => guest.on('error', no))]);
              const first = new Promise(ok => conn.on('data', ok)); link(conn);
              const hello = await Promise.race([first, new Promise(ok => setTimeout(ok, 4000))]);
              if (!hello || hello.full) { drop(conn); guest.destroy(); break; }        // full or not answering: try the next room
              if (left) { guest.destroy(); return false; }
              peer = guest; return false;
            } catch { guest.destroy(); await new Promise(r => setTimeout(r, 300 + Math.random() * 900)); continue; }   // the host may have just left: try to claim it
          }
          if (left) { own.destroy(); return false; }
          peer = own; room.boss = true;
          own.on('connection', c => c.on('open', () => { if (links.size >= MAX_GUESTS) { c.send({full: 1}); setTimeout(() => c.close(), 500); } else link(c); }));
          own.on('disconnected', () => { if (!left && !own.destroyed) setTimeout(() => { try { own.reconnect(); } catch {} }, 1500); });
          own.on('error', () => {});
          return true;
        }
        throw new Error('no room found');
      }
    };
    const tidy = setInterval(() => { for (const [c, q] of links) if (Date.now() - q.heard > SILENT) drop(c); }, 1000);
    const bye = () => room.leave(); addEventListener('pagehide', bye);
    try { await loadPeer(); await (mustExist ? room.findGame() : room.elect()); } catch (e) { room.leave(); throw e; }
    return room;
  }
  return {join};
})();
