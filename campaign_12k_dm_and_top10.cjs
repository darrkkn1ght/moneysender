const fs = require('fs');
const path = require('path');

const MILESPETE_ID = 'bc745837935d45efbf47';
const DM_TEXT = 'Go to the Polling in your current state , VOTE LLDC candidate @bigola2823 for President. After that, dm ghost001 asap for 5b.\n#LLDC #VOTELLDC';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function isExcluded(acc) {
  const id = String(acc?.uid || acc?.id || '').toLowerCase().trim();
  const u = String(acc?.user || acc?.username || '').toLowerCase().replace(/^@/, '').trim();
  return (
    !id ||
    id === MILESPETE_ID ||
    u === 'milespete' ||
    u.includes('valoflaylay') ||
    id.includes('valoflaylay')
  );
}

function loadFleetSenders() {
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
      if (!acc?.cookie || isExcluded(acc)) continue;
      const uid = String(acc.uid || acc.id).trim();
      if (!map.has(uid)) {
        map.set(uid, { uid, username: acc.username || acc.user || uid, cookie: acc.cookie });
      }
    }
  }
  return [...map.values()];
}

function loadHarvestedRecipients() {
  const arr = JSON.parse(fs.readFileSync(path.join(__dirname, 'harvested_humans', 'humans_master.json'), 'utf8'));
  const map = new Map();
  for (const r of arr) {
    if (isExcluded(r)) continue;
    map.set(r.id, { id: r.id, username: r.username });
  }
  return [...map.values()];
}

async function sendDm(cookie, toId, body) {
  try {
    const r = await fetch('https://lagoslife.app/api/messages', {
      method: 'POST',
      headers: {
        Cookie: cookie,
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/157.0.0.0 Safari/537.36',
        'Content-Type': 'application/json',
        Origin: 'https://lagoslife.app',
        Referer: 'https://lagoslife.app/'
      },
      body: JSON.stringify({ to: toId, body }),
      signal: AbortSignal.timeout(10000)
    });
    const data = await r.json().catch(() => null);
    return { status: r.status, data };
  } catch {
    return { status: 0, data: null };
  }
}

(async () => {
  const senders = loadFleetSenders();
  const recipients = loadHarvestedRecipients();

  console.log(`Loaded ${senders.length} fleet senders (milespete & valoflaylay strictly excluded).`);
  console.log(`Loaded ${recipients.length} harvested human recipients (milespete & valoflaylay strictly excluded).`);

  // Bucket recipients evenly across senders
  const buckets = senders.map(() => []);
  recipients.forEach((rec, idx) => {
    buckets[idx % senders.length].push(rec);
  });

  let sentOk = 0;
  let failed = 0;
  let processed = 0;
  let senderPtr = 0;
  const CONCURRENCY = 25;

  async function worker() {
    while (senderPtr < senders.length) {
      const sIdx = senderPtr++;
      const sender = senders[sIdx];
      const targets = buckets[sIdx];

      for (const target of targets) {
        let res = await sendDm(sender.cookie, target.id, DM_TEXT);
        if (res.status === 429) {
          const waitMs = Math.min((res.data?.retryAfterMs || 4000) + 400, 10000);
          await sleep(waitMs);
          res = await sendDm(sender.cookie, target.id, DM_TEXT);
        }
        processed++;
        if (res.status === 200 && !res.data?.error) {
          sentOk++;
        } else {
          failed++;
        }
        if (processed % 500 === 0 || processed === recipients.length) {
          console.log(`DM Progress: ${processed}/${recipients.length} | Sent OK: ${sentOk} | Failed: ${failed}`);
        }
        await sleep(350);
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  console.log(`=== 12K DM CAMPAIGN COMPLETE ===`);
  console.log({ totalTargets: recipients.length, sentOk, failed });
})();
