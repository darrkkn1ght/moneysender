const fs = require('fs');

const MILESPETE_ID = 'bc745837935d45efbf47';
const MILESPETE_COOKIE = 'll_dev=2l08616a3s395t0d; ll_vid=102f439367af4102b904; ll_session=5f9b10ad4378b89d9e23ca49481ebc7e271c9e90674fbce2e671de35b2168a6c; ll_pass=eyJpIjoiYmM3NDU4Mzc5MzVkNDVlZmJmNDciLCJ1IjoibWlsZXNwZXRlIiwibiI6Ik1pbGVzIFBldGVyIiwidCI6IndPSXBFME9JR0ZRcTZ0a3AiLCJlIjoxNzk0NDkyMjU4MjA4fQ.vM5LVmRBYmZgZpVD7Ls4qSiCq1IT6FAI1NuhMl018gM';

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
      if (!uid || uid === MILESPETE_ID || !acc.cookie) continue;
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
    return { status: 0, data: null, err: e.message };
  }
}

(async () => {
  const fleet = loadAllFleetAccounts();
  console.log(`Loaded ${fleet.length} unique fleet accounts.`);

  // 1. Check initial VBook & Gist profile state for @milespete
  const vbInit = await fetchJson('https://lagoslife.app/api/vbook?view=home', MILESPETE_COOKIE);
  const vbFriendsInit = await fetchJson('https://lagoslife.app/api/vbook?view=friends', MILESPETE_COOKIE);
  const gistInit = await fetchJson('https://lagoslife.app/api/gist?tab=profile&user=' + MILESPETE_ID, MILESPETE_COOKIE);

  const existingFriends = new Set(((vbFriendsInit.data && vbFriendsInit.data.friends) || []).map(f => f.id));
  const pendingIn = new Set(((vbFriendsInit.data && vbFriendsInit.data.requests) || []).map(f => f.id));

  console.log(`Initial VBook Friends: ${vbInit.data?.count ?? existingFriends.size} (pending incoming: ${pendingIn.size})`);
  console.log(`Initial Gist Followers: ${gistInit.data?.profile?.followers ?? 'unknown'}`);

  // First accept any already-pending incoming requests on @milespete
  let acceptedCount = 0;
  for (const reqId of pendingIn) {
    const r = await fetchJson('https://lagoslife.app/api/vbook', MILESPETE_COOKIE, { act: 'accept', id: reqId });
    if (r.status === 200 && r.data?.ok) {
      acceptedCount++;
      existingFriends.add(reqId);
    }
  }

  let followSuccess = 0;
  let vbookReqSent = 0;
  let vbookAccepted = acceptedCount;
  const BATCH_SIZE = 35;

  for (let i = 0; i < fleet.length; i += BATCH_SIZE) {
    const batch = fleet.slice(i, i + BATCH_SIZE);
    const newlyRequestedIds = [];

    await Promise.all(batch.map(async (bot) => {
      // A) Ensure Gist Follow on @milespete
      const rf = await fetchJson('https://lagoslife.app/api/gist', bot.cookie, {
        action: 'follow',
        id: MILESPETE_ID,
        on: true
      });
      if (rf.status === 200 && rf.data?.ok) followSuccess++;

      // B) Send VBook Friend Request if not already friends
      if (!existingFriends.has(bot.uid)) {
        const rv = await fetchJson('https://lagoslife.app/api/vbook', bot.cookie, {
          act: 'request',
          id: MILESPETE_ID
        });
        if (rv.status === 200 && rv.data?.ok) {
          vbookReqSent++;
          if (rv.data.tie === 'sent') {
            newlyRequestedIds.push(bot.uid);
          } else if (rv.data.tie === 'friends') {
            vbookAccepted++;
            existingFriends.add(bot.uid);
          }
        }
      }
    }));

    // C) Have @milespete accept the newly sent friend requests in small parallel chunks
    const ACCEPT_CONCURRENCY = 12;
    for (let j = 0; j < newlyRequestedIds.length; j += ACCEPT_CONCURRENCY) {
      const slice = newlyRequestedIds.slice(j, j + ACCEPT_CONCURRENCY);
      await Promise.all(slice.map(async (botId) => {
        const ra = await fetchJson('https://lagoslife.app/api/vbook', MILESPETE_COOKIE, {
          act: 'accept',
          id: botId
        });
        if (ra.status === 200 && ra.data?.ok && ra.data.tie === 'friends') {
          vbookAccepted++;
          existingFriends.add(botId);
        }
      }));
    }

    if ((i + BATCH_SIZE) % 210 === 0 || i + BATCH_SIZE >= fleet.length) {
      console.log(`Progress ${Math.min(i + BATCH_SIZE, fleet.length)}/${fleet.length} | Gist Follows OK: ${followSuccess} | VBook Req Sent: ${vbookReqSent} | VBook Accepted: ${vbookAccepted}`);
    }
  }

  // Final check
  const vbFinal = await fetchJson('https://lagoslife.app/api/vbook?view=home', MILESPETE_COOKIE);
  const gistFinal = await fetchJson('https://lagoslife.app/api/gist?tab=profile&user=' + MILESPETE_ID, MILESPETE_COOKIE);
  console.log('=== FINAL RESULTS ===');
  console.log('Final VBook Friends Count:', vbFinal.data?.count, '| RequestsIn:', vbFinal.data?.requestsIn);
  console.log('Final Gist Followers Count:', gistFinal.data?.profile?.followers);
})();

