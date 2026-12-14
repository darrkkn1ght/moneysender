const fs = require('fs');

const TARGET_ID = '65760fef714147aaa21a';
const MILESPETE_COOKIE = 'll_hop=1; ll_dev=2l08616a3s395t0d; ll_vid=db257a1301da46278b41; ll_session=f0d51e9534ceb11bd00b2fbfbbdf733eed701be9f784599db680e3cbaee0d1aa; ll_pass=eyJpIjoiYmM3NDU4Mzc5MzVkNDVlZmJmNDciLCJ1IjoibWlsZXNwZXRlIiwibiI6Ik1pbGVzIFBldGVyIiwidCI6ImtKTk9DQnF2RXdsTXZvQUEiLCJlIjoxNzk1NDM2MTE0MTkzfQ.0rsuKLtkeg3KXoqw1GWEGpeTy-VPDErVtylhIVfm4xE';
const ADD_GOAL = 1000;

function loadAllFleetAccounts() {
  const files = [
    'data/accounts_87_108_sessions.json',
    'data/accounts_109_208_sessions.json',
    'data/accounts_209_708_sessions.json',
    'data/accounts_remaining_1372_sessions.json',
    'data/followers_fleet_all.json'
  ];
  const map = new Map();
  for (const f of files) {
    if (!fs.existsSync(f)) continue;
    const arr = JSON.parse(fs.readFileSync(f, 'utf8'));
    for (const acc of arr) {
      const uid = acc.uid || acc.id;
      if (!uid || uid === TARGET_ID || !acc.cookie) continue;
      if (!map.has(uid)) {
        map.set(uid, { uid, username: acc.username, cookie: acc.cookie });
      }
    }
  }
  return [...map.values()];
}

async function fetchJson(url, cookie, body = null) {
  try {
    const opts = {
      method: body ? 'POST' : 'GET',
      headers: {
        'Cookie': cookie,
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/157.0.0.0 Safari/537.36',
        'Origin': 'https://lagoslife.app',
        'Referer': 'https://lagoslife.app/'
      }
    };
    if (body) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }
    const r = await fetch(url, opts);
    const data = await r.json().catch(() => null);
    return { status: r.status, data };
  } catch (e) {
    return { status: 0, data: null };
  }
}

(async () => {
  const fleet = loadAllFleetAccounts();
  const initRes = await fetchJson('https://lagoslife.app/api/gist?tab=profile&user=' + TARGET_ID, MILESPETE_COOKIE);
  const initialFollowers = Number(initRes.data?.profile?.followers ?? 0);
  const goalFollowers = initialFollowers + ADD_GOAL;
  console.log(`Initial @keving Gist Followers: ${initialFollowers} | Target: ${goalFollowers} (+${ADD_GOAL})`);

  let followOk = 0;
  let currentFollowers = initialFollowers;
  const BATCH_SIZE = 50;

  for (let i = 0; i < fleet.length; i += BATCH_SIZE) {
    const batch = fleet.slice(i, i + BATCH_SIZE);
    await Promise.all(batch.map(async (bot) => {
      const rf = await fetchJson('https://lagoslife.app/api/gist', bot.cookie, {
        action: 'follow',
        id: TARGET_ID,
        on: true
      });
      if (rf.status === 200 && rf.data?.ok) followOk++;
    }));

    if ((i + BATCH_SIZE) % 200 === 0 || i + BATCH_SIZE >= fleet.length) {
      const chk = await fetchJson('https://lagoslife.app/api/gist?tab=profile&user=' + TARGET_ID, MILESPETE_COOKIE);
      currentFollowers = Number(chk.data?.profile?.followers ?? currentFollowers);
      console.log(`Processed ${Math.min(i + BATCH_SIZE, fleet.length)}/${fleet.length} | Follow OK: ${followOk} | Live Followers: ${currentFollowers}`);
      if (currentFollowers >= goalFollowers) break;
    }
  }

  const finalRes = await fetchJson('https://lagoslife.app/api/gist?tab=profile&user=' + TARGET_ID, MILESPETE_COOKIE);
  console.log('=== DONE ===');
  console.log('Initial Followers:', initialFollowers);
  console.log('Final Followers:', finalRes.data?.profile?.followers);
})();
