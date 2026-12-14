import fs from 'node:fs';

const accounts = JSON.parse(fs.readFileSync('./data/accounts.json', 'utf8'));
const bigace = accounts.find(a => a.user.toLowerCase() === 'bigola2823');

async function main() {
  let data = null;
  for (const acc of accounts) {
    if (!acc.cookie) continue;
    try {
      const res = await fetch('https://lagoslife.app/api/parties?full=1', {
        headers: { cookie: acc.cookie, accept: 'application/json', 'user-agent': 'Mozilla/5.0' }
      });
      const text = await res.text();
      data = JSON.parse(text);
      if (data && data.parties) break;
    } catch {}
  }
  if (!data) {
    console.log('Could not parse /api/parties?full=1');
    return;
  }

  const partyMap = new Map();
  for (const p of (data.parties || [])) {
    partyMap.set(p.id, p);
  }

  console.log('=== 1. PARTY MEMBERSHIP STANDINGS ===');
  const sortedParties = [...(data.parties || [])].sort((a, b) => (b.members || 0) - (a.members || 0));
  for (const p of sortedParties) {
    console.log(`  • ${p.acronym} (${p.name}): ${p.members} members`);
  }

  console.log('\n=== 2. LIVE GOVERNORSHIP ELECTION RESULTS ===');
  for (const el of (data.elections || [])) {
    console.log(`\n🏛️ ${el.title} — State: ${el.state.toUpperCase()} (Total Votes: ${el.total} | Phase: ${el.phase} | Closes: ${new Date(el.closes).toLocaleString()})`);
    const primaryByParty = new Map();
    for (const pr of (el.primaries || [])) {
      primaryByParty.set(pr.partyId, pr.nominee);
    }

    const sortedBallot = [...(el.ballot || [])].sort((a, b) => (b.votes || 0) - (a.votes || 0));
    for (const b of sortedBallot) {
      const p = partyMap.get(b.partyId);
      const nom = primaryByParty.get(b.partyId);
      console.log(`  - ${p?.acronym || b.partyId} (@${nom?.username || '?'}): ${b.votes} votes`);
    }
  }

  console.log('\n=== 3. CURRENTLY ACTIVE / ONLINE PLAYERS ===');
  const onlinePlayers = new Map();
  const scenes = ['clubEko', 'shrine', 'lekki', 'beach', 'bananaIsland'];
  for (const scene of scenes) {
    try {
      const r = await fetch('https://lagoslife.app/api/world', {
        method: 'POST',
        headers: { cookie: bigace.cookie, 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ location: scene })
      });
      if (r.ok) {
        const w = await r.json();
        const list = [...(w.guests || []), ...(w.players || [])];
        console.log(`  • World Hub [${scene}]: ${list.length} live players`);
        for (const p of list) {
          const uid = p.id || p.userId || p.uid;
          if (uid) onlinePlayers.set(uid, { username: p.username || p.name, source: `world:${scene}` });
        }
      }
    } catch {}
  }

  try {
    const r = await fetch('https://lagoslife.app/api/homes?map=1', {
      headers: { cookie: bigace.cookie, accept: 'application/json' }
    });
    if (r.ok) {
      const h = await r.json();
      const homes = h.homes || [];
      let onlineHomeOwners = 0;
      for (const hm of homes) {
        const owner = hm.owner || hm;
        const id = owner.id || hm.ownerId || hm.userId;
        const u = owner.username || hm.username;
        if (owner.online || hm.online) {
          onlineHomeOwners++;
          if (id) onlinePlayers.set(id, { username: u, source: 'map:online' });
        }
      }
      console.log(`  • 3D Map Homes Total: ${homes.length} (Currently Online Flagged: ${onlineHomeOwners})`);
    }
  } catch {}

  try {
    const r = await fetch('https://lagoslife.app/api/gist', {
      headers: { cookie: bigace.cookie, accept: 'application/json' }
    });
    if (r.ok) {
      const g = await r.json();
      const posts = g.posts || g.gist || [];
      let recentAuthors = 0;
      const cutoff = Date.now() - 3600_000; // last 1 hour
      for (const p of posts) {
        const ts = p.createdAt || p.time || p.ts || 0;
        const uid = p.author?.id || p.userId || p.uid;
        const uname = p.author?.username || p.username;
        if (uid) {
          onlinePlayers.set(uid, { username: uname, source: 'gist' });
          if (ts > cutoff) recentAuthors++;
        }
        for (const c of (p.comments || [])) {
          const cuid = c.author?.id || c.userId || c.uid;
          const cuname = c.author?.username || c.username;
          if (cuid) onlinePlayers.set(cuid, { username: cuname, source: 'gist_comment' });
        }
      }
      console.log(`  • Recent Gist Feed Posts: ${posts.length} (Last 1h: ${recentAuthors})`);
    }
  } catch {}

  console.log(`  => Total Unique Active/Recent Players Found Right Now: ${onlinePlayers.size}`);
}

main().catch(console.error);
