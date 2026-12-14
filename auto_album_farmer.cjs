const https = require('https');
const fs = require('fs');

const MILESPETE_ID = 'bc745837935d45efbf47';
const MILESPETE_COOKIE =
  'll_hop=1; ll_dev=2l08616a3s395t0d; ll_vid=db257a1301da46278b41; ll_session=f0d51e9534ceb11bd00b2fbfbbdf733eed701be9f784599db680e3cbaee0d1aa; ll_pass=eyJpIjoiYmM3NDU4Mzc5MzVkNDVlZmJmNDciLCJ1IjoibWlsZXNwZXRlIiwibiI6Ik1pbGVzIFBldGVyIiwidCI6ImtKTk9DQnF2RXdsTXZvQUEiLCJlIjoxNzk0ODQyNTk5NDY0fQ.OTbu2Trd8BzIyeWCiJwhE2g3Gselc1w5UPYO64MRFKY';

// Lagos sets ordered from closest-to-complete to furthest
const LAGOS_SET_PRIORITY = [
  { set: 'owambe', k: 'party', cards: ['owambe.canopy'] },
  { set: 'deals', k: 'hustle', cards: ['deals.chopper'] },
  { set: 'mainland', k: 'hustle', cards: ['mainland.jibowu', 'mainland.herbert'] },
  { set: 'buka', k: 'hustle', cards: ['buka.zobo', 'buka.partyJollof'] },
  { set: 'homes', k: 'hustle', cards: ['homes.penthouse', 'homes.mansion'] },
  { set: 'island', k: 'hustle', cards: ['island.bridge', 'island.barBeach'] },
  { set: 'night', k: 'hustle', cards: ['night.vipTable', 'night.rooftop2am'] },
  { set: 'market', k: 'hustle', cards: ['market.alaba', 'market.balogun', 'market.oyingbo'] },
  { set: 'tools', k: 'hustle', cards: ['tools.pos', 'tools.goldenKey', 'tools.clippers'] },
  { set: 'rain', k: 'hustle', cards: ['rain.flood', 'rain.soaked', 'rain.bucket'] },
  { set: 'sound', k: 'hustle', cards: ['sound.highlife', 'sound.danfoRadio', 'sound.talkingDrum', 'sound.shekere', 'sound.fuji'] },
];

function req(url, opts = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const r = https.request(
      {
        hostname: u.hostname,
        path: u.pathname + u.search,
        method: opts.method || 'GET',
        headers: opts.headers || {},
      },
      (res) => {
        let data = '';
        res.on('data', (c) => (data += c));
        res.on('end', () => resolve({ status: res.statusCode, data }));
      }
    );
    r.on('error', reject);
    if (opts.body) r.write(opts.body);
    r.end();
  });
}

async function albumPost(cookie, body) {
  const r = await req('https://lagoslife.app/api/gl/album', {
    method: 'POST',
    headers: { Cookie: cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  try {
    return JSON.parse(r.data);
  } catch {
    return { ok: false, status: r.status };
  }
}

async function albumGet(cookie, query = '') {
  const r = await req('https://lagoslife.app/api/gl/album' + query, {
    headers: { Cookie: cookie },
  });
  try {
    return JSON.parse(r.data);
  } catch {
    return { ok: false, status: r.status };
  }
}

const genId = () =>
  Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10);

function getMissingCards(cards) {
  const missing = new Set();
  for (const s of LAGOS_SET_PRIORITY) {
    for (const c of s.cards) {
      if (!cards[c]) missing.add(c);
    }
  }
  return missing;
}

function nextTargetSet(cards) {
  for (const s of LAGOS_SET_PRIORITY) {
    if (s.cards.some((c) => !cards[c])) return s;
  }
  return LAGOS_SET_PRIORITY[0];
}

async function main() {
  console.log('=== Auto Album Farmer Started ===', new Date().toISOString());

  // 1. Sync & check @milespete
  let st = await albumPost(MILESPETE_COOKIE, { op: 'sync' });
  if (!st.cards) st = await albumGet(MILESPETE_COOKIE);

  const beforeCount = Object.keys(st.cards || {}).length;
  console.log(`Initial state: here=${st.here}, cards=${beforeCount}, dropsLeft=${st.drops?.left}, tradesLeft=${st.trades?.left}, stars=${st.stars}`);

  // 2. Pull @milespete's daily drops if in Lagos
  if (st.here === 'lagos' && (st.drops?.left || 0) > 0) {
    const dropsToPull = st.drops.left;
    for (let i = 0; i < dropsToPull; i++) {
      const target = nextTargetSet(st.cards || {});
      const dr = await albumPost(MILESPETE_COOKIE, {
        op: 'drop',
        set: target.set,
        k: target.k,
        id: genId(),
      });
      console.log(`@milespete drop #${i + 1} (${target.set}):`, JSON.stringify(dr.got || dr.why || dr));
      if (dr.ok && Array.isArray(dr.got)) {
        for (const g of dr.got) {
          const cid = typeof g === 'string' ? g : g.card;
          if (cid) st.cards[cid] = (st.cards[cid] || 0) + 1;
        }
      }
    }
  } else {
    console.log(`Skipping @milespete drops (here=${st.here}, dropsLeft=${st.drops?.left}).`);
  }

  // Refresh state
  st = await albumGet(MILESPETE_COOKIE);
  let missing = getMissingCards(st.cards || {});
  let myDups = Object.entries(st.cards || {})
    .filter(([, v]) => v >= 2)
    .map(([k]) => k);

  // 3. Scan & farm all Lagos fleet accounts
  const files = [
    'data/accounts_87_108_sessions.json',
    'data/accounts_109_208_sessions.json',
    'data/accounts_209_708_sessions.json',
    'data/accounts_remaining_1372_sessions.json',
  ];
  const all = [];
  for (const f of files) {
    if (fs.existsSync(f)) all.push(...JSON.parse(fs.readFileSync(f, 'utf8')));
  }

  const lagosFleet = [];
  for (let i = 0; i < all.length; i += 50) {
    const batch = all.slice(i, i + 50);
    await Promise.all(
      batch.map(async (a) => {
        const ck = a.cookie || a.cookies;
        if (!ck) return;
        const d = await albumGet(ck);
        if (d.here === 'lagos') {
          lagosFleet.push({ username: a.username, cookie: ck, dropsLeft: d.drops?.left || 0 });
        }
      })
    );
  }
  console.log(`Found ${lagosFleet.length} Lagos fleet accounts.`);

  const tradableHits = [];
  for (let i = 0; i < lagosFleet.length; i += 10) {
    const batch = lagosFleet.slice(i, i + 10);
    await Promise.all(
      batch.map(async (acc) => {
        const target = nextTargetSet(st.cards || {});
        for (let d = 0; d < acc.dropsLeft; d++) {
          await albumPost(acc.cookie, {
            op: 'drop',
            set: target.set,
            k: target.k,
            id: genId(),
          });
        }
        const after = await albumGet(acc.cookie);
        const dups = Object.entries(after.cards || {}).filter(
          ([k, v]) => v >= 2 && missing.has(k)
        );
        if (dups.length > 0) {
          tradableHits.push({ username: acc.username, cookie: acc.cookie, dups: dups.map(([k]) => k), cards: after.cards });
        }
      })
    );
  }
  console.log(`Lagos fleet accounts with tradable missing duplicates: ${tradableHits.length}`);

  // 4. Auto-trade from fleet accounts -> @milespete
  let tradesCompleted = 0;
  for (const hit of tradableHits) {
    if ((st.trades?.left || 0) <= 0 || myDups.length === 0) break;
    for (const wantCard of hit.dups) {
      if (!missing.has(wantCard)) continue;
      // Pick a dup from @milespete that the fleet account doesn't have (or any dup)
      const giveCard = myDups.find((d) => !hit.cards[d]) || myDups[0];
      if (!giveCard) break;

      const off = await albumPost(hit.cookie, {
        op: 'offer',
        to: MILESPETE_ID,
        give: wantCard,
        get: giveCard,
      });
      if (off.ok && off.id) {
        const acc = await albumPost(MILESPETE_COOKIE, { op: 'accept', id: off.id });
        console.log(`Fleet trade ${hit.username} (${wantCard} <-> ${giveCard}):`, acc.ok ? 'ACCEPTED' : acc.why);
        if (acc.ok) {
          tradesCompleted++;
          missing.delete(wantCard);
          st = await albumGet(MILESPETE_COOKIE);
          myDups = Object.entries(st.cards || {}).filter(([, v]) => v >= 2).map(([k]) => k);
          break;
        }
      } else {
        console.log(`Fleet offer ${hit.username} (${wantCard}) skipped:`, off.why || off);
      }
    }
  }

  // 5. Check helpers=1 for mutual 1-3* trades
  if ((st.trades?.left || 0) > 0 && myDups.length > 0) {
    const hRes = await albumGet(MILESPETE_COOKIE, '?helpers=1');
    for (const h of hRes.helpers || []) {
      if ((st.trades?.left || 0) <= 0) break;
      const ofD = await albumGet(MILESPETE_COOKIE, `?of=${h.id}`);
      if (!(ofD.canGive || []).length || !(ofD.need || []).length) continue;
      for (const wantCard of ofD.need) {
        if (!missing.has(wantCard)) continue;
        const off = await albumPost(MILESPETE_COOKIE, {
          op: 'offer',
          to: h.id,
          give: ofD.canGive[0],
          get: wantCard,
        });
        if (off.ok) {
          console.log(`Helper offer sent to @${h.username}: ${ofD.canGive[0]} -> ${wantCard} (id: ${off.id})`);
          st.trades.left--;
          break;
        }
      }
    }
  }

  // 6. Convert excess duplicates & open 400-star chest if ready
  const conv = await albumPost(MILESPETE_COOKIE, { op: 'convert' });
  if (conv.ok && conv.added) {
    console.log(`Converted duplicates: +${conv.added} stars (total: ${conv.stars})`);
  }
  if ((conv.stars || st.stars || 0) >= 400 && (conv.opened || st.opened || 0) < 2) {
    const ch = await albumPost(MILESPETE_COOKIE, { op: 'chest', notch: 400 });
    console.log('Opened 400-Star Chest:', JSON.stringify(ch.got || ch.why || ch));
  }

  const fin = await albumGet(MILESPETE_COOKIE);
  const afterCount = Object.keys(fin.cards || {}).length;
  console.log(
    `=== Done! Cards: ${beforeCount} -> ${afterCount}, Stars: ${fin.stars}, Trades completed: ${tradesCompleted}, Done sets: ${JSON.stringify(fin.done)} ===`
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

