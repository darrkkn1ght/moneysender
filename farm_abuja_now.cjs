const https = require('https');
const fs = require('fs');

const MILESPETE_ID = 'bc745837935d45efbf47';
const MILESPETE_COOKIE =
  'll_hop=1; ll_dev=2l08616a3s395t0d; ll_vid=db257a1301da46278b41; ll_session=f0d51e9534ceb11bd00b2fbfbbdf733eed701be9f784599db680e3cbaee0d1aa; ll_pass=eyJpIjoiYmM3NDU4Mzc5MzVkNDVlZmJmNDciLCJ1IjoibWlsZXNwZXRlIiwibiI6Ik1pbGVzIFBldGVyIiwidCI6ImtKTk9DQnF2RXdsTXZvQUEiLCJlIjoxNzk0ODQyNTk5NDY0fQ.OTbu2Trd8BzIyeWCiJwhE2g3Gselc1w5UPYO64MRFKY';

const ABJ_SETS = [
  'abjHomes',
  'abjCivil',
  'abjRides',
  'abjRain',
  'abjNight',
  'abjDistricts',
  'abjOwambe',
  'abjMarket',
  'abjCharacters',
  'abjSound',
  'abjChop',
  'abjSights',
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

async function main() {
  let st = await albumGet(MILESPETE_COOKIE);
  const beforeCount = Object.keys(st.cards || {}).length;
  let myCards = st.cards || {};
  let myDups = Object.entries(myCards)
    .filter(([, v]) => v >= 2)
    .map(([k]) => k);
  let tradesLeft = st.trades?.left || 0;

  console.log(`@milespete start: cards=${beforeCount}, tradesLeft=${tradesLeft}, dups=${myDups.join(',')}`);
  if (tradesLeft <= 0 || myDups.length === 0) {
    console.log('Cannot trade right now (no tradesLeft or no duplicates).');
    return;
  }

  const files = [
    'data/accounts_87_108_sessions.json',
    'data/accounts_109_208_sessions.json',
    'data/accounts_209_708_sessions.json',
  ];
  const fleet = [];
  for (const f of files) {
    if (fs.existsSync(f)) fleet.push(...JSON.parse(fs.readFileSync(f, 'utf8')));
  }

  const sample = fleet.slice(0, 220);
  let tradesDone = 0;
  let skippedWeekend = 0;
  let skippedFriend = 0;

  for (let i = 0; i < sample.length && tradesLeft > 0 && myDups.length > 0; i += 15) {
    const batch = sample.slice(i, i + 15);
    const results = await Promise.all(
      batch.map(async (a, idx) => {
        const ck = a.cookie || a.cookies;
        if (!ck) return null;
        const d = await albumGet(ck);
        if (d.here !== 'abuja' || (d.drops?.left || 0) <= 0) return null;

        const targetSet = ABJ_SETS[(i + idx) % ABJ_SETS.length];
        for (let k = 0; k < d.drops.left; k++) {
          await albumPost(ck, { op: 'drop', set: targetSet, k: 'hustle', id: genId() });
        }
        const after = await albumGet(ck);
        const dups = Object.entries(after.cards || {})
          .filter(([card, cnt]) => cnt >= 2 && card.startsWith('abj') && !myCards[card])
          .map(([card]) => card);
        if (dups.length > 0) {
          return { username: a.username, cookie: ck, dups, cards: after.cards };
        }
        return null;
      })
    );

    for (const hit of results.filter(Boolean)) {
      if (tradesLeft <= 0 || myDups.length === 0) break;
      for (const wantCard of hit.dups) {
        if (myCards[wantCard] || tradesLeft <= 0 || myDups.length === 0) continue;
        const giveCard = myDups.find((c) => !hit.cards[c]) || myDups[0];
        const off = await albumPost(hit.cookie, {
          op: 'offer',
          to: MILESPETE_ID,
          give: wantCard,
          get: giveCard,
        });
        if (off.ok && off.id) {
          const acc = await albumPost(MILESPETE_COOKIE, { op: 'accept', id: off.id });
          if (acc.ok) {
            tradesDone++;
            tradesLeft--;
            myCards[wantCard] = 1;
            myDups = myDups.filter((c) => c !== giveCard);
            console.log(`TRADED #${tradesDone}: ${hit.username} gave ${wantCard} <-> ${giveCard}`);
            break;
          } else {
            console.log(`Accept failed (${hit.username}):`, acc.why || acc);
          }
        } else {
          if (off.why === 'weekend') skippedWeekend++;
          else if (off.why) {
            skippedFriend++;
            if (skippedFriend <= 3) console.log(`Offer skipped (${hit.username} ${wantCard}):`, off.why);
          }
        }
      }
    }
  }

  const fin = await albumGet(MILESPETE_COOKIE);
  console.log(
    `DONE: cards ${beforeCount} -> ${Object.keys(fin.cards || {}).length}, tradesDone=${tradesDone}, skippedWeekend=${skippedWeekend}, skippedOther=${skippedFriend}`
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

