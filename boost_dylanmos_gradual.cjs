const https = require('https');
const fs = require('fs');

const POST_ID = '76a0d3b2e4194daf961b';
const TARGET_LIKES = 734;
const TARGET_REGISTS = 150;

const MILESPETE_COOKIE =
  'll_dev=2l08616a3s395t0d; ll_vid=102f439367af4102b904; ll_session=5f9b10ad4378b89d9e23ca49481ebc7e271c9e90674fbce2e671de35b2168a6c; ll_pass=eyJpIjoiYmM3NDU4Mzc5MzVkNDVlZmJmNDciLCJ1IjoibWlsZXNwZXRlIiwibiI6Ik1pbGVzIFBldGVyIiwidCI6IndPSXBFME9JR0ZRcTZ0a3AiLCJlIjoxNzk0NDkyMjU4MjA4fQ.vM5LVmRBYmZgZpVD7Ls4qSiCq1IT6FAI1NuhMl018gM';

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

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rand = (min, max) => min + Math.floor(Math.random() * (max - min + 1));

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

async function getPostStats() {
  let before = '';
  for (let p = 0; p < 12; p++) {
    const url = 'https://lagoslife.app/api/gist?limit=50' + (before ? '&before=' + encodeURIComponent(before) : '');
    const r = await req(url, { headers: { Cookie: MILESPETE_COOKIE } });
    if (r.status !== 200) return null;
    const d = JSON.parse(r.data);
    const posts = d.posts || [];
    const hit = posts.find((x) => x.id === POST_ID);
    if (hit) return { likes: hit.likes ?? 0, regists: hit.regists ?? 0, comments: hit.comments ?? 0 };
    if (!posts.length) break;
    before = posts[posts.length - 1].at || posts[posts.length - 1].id;
  }
  return null;
}

async function main() {
  const files = [
    'data/accounts_87_108_sessions.json',
    'data/accounts_109_208_sessions.json',
    'data/accounts_209_708_sessions.json',
    'data/accounts_remaining_1372_sessions.json',
  ];

  const firstFile = JSON.parse(fs.readFileSync(files[0], 'utf8'));
  const firstUsername = firstFile[0]?.username;

  const seen = new Set([firstUsername]);
  const fleet = [];
  for (const f of files) {
    const arr = JSON.parse(fs.readFileSync(f, 'utf8'));
    for (const a of arr) {
      const ck = a.cookie || a.cookies;
      if (!ck || seen.has(a.username)) continue;
      seen.add(a.username);
      fleet.push({ username: a.username, cookie: ck });
    }
  }
  shuffle(fleet);

  const initial = (await getPostStats()) || { likes: 1, regists: 1 };
  console.log(`Initial post ${POST_ID} stats:`, initial);

  let needLikes = Math.max(0, TARGET_LIKES - initial.likes);
  let needRegists = Math.max(0, TARGET_REGISTS - initial.regists);
  let likesDone = 0;
  let registsDone = 0;
  let idx = 0;

  // 4 gradual waves (~10 min total)
  const waves = [
    { name: 'Wave 1 (warm-up)', share: 0.11, minDelay: 1100, maxDelay: 1700 },
    { name: 'Wave 2 (traction)', share: 0.27, minDelay: 650, maxDelay: 1050 },
    { name: 'Wave 3 (peak)', share: 0.37, minDelay: 450, maxDelay: 800 },
    { name: 'Wave 4 (taper)', share: 1.0, minDelay: 750, maxDelay: 1300 },
  ];

  for (let w = 0; w < waves.length; w++) {
    const wave = waves[w];
    const waveTargetLikes =
      w === waves.length - 1 ? needLikes - likesDone : Math.round(needLikes * wave.share);
    const waveTargetRegists =
      w === waves.length - 1 ? needRegists - registsDone : Math.round(needRegists * wave.share);

    console.log(
      `Starting ${wave.name}: +${waveTargetLikes} likes, +${waveTargetRegists} regists (delay ${wave.minDelay}-${wave.maxDelay}ms)`
    );

    let wLikes = 0;
    let wRegists = 0;
    const registEvery = waveTargetRegists > 0 ? Math.max(1, Math.floor(waveTargetLikes / waveTargetRegists)) : 999999;

    while ((wLikes < waveTargetLikes || wRegists < waveTargetRegists) && idx < fleet.length) {
      const bot = fleet[idx++];
      if (wLikes < waveTargetLikes && likesDone < needLikes) {
        try {
          const r = await req('https://lagoslife.app/api/gist', {
            method: 'POST',
            headers: { Cookie: bot.cookie, 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'like', id: POST_ID, on: true }),
          });
          if (r.status === 200) {
            const d = JSON.parse(r.data);
            if (d.ok) {
              wLikes++;
              likesDone++;
            }
          }
        } catch {}
      }

      if (wRegists < waveTargetRegists && registsDone < needRegists && (wLikes % registEvery === 0 || wLikes >= waveTargetLikes)) {
        try {
          const r = await req('https://lagoslife.app/api/gist', {
            method: 'POST',
            headers: { Cookie: bot.cookie, 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'regist', id: POST_ID, on: true }),
          });
          if (r.status === 200) {
            const d = JSON.parse(r.data);
            if (d.ok) {
              wRegists++;
              registsDone++;
            }
          }
        } catch {}
      }

      if ((likesDone + registsDone) % 50 === 0) {
        console.log(`Progress: +${likesDone}/${needLikes} likes, +${registsDone}/${needRegists} regists`);
      }
      await sleep(rand(wave.minDelay, wave.maxDelay));
    }

    // Re-sync with live stats between waves so organic traffic doesn't cause overshoot
    const live = await getPostStats();
    if (live) {
      console.log(`After ${wave.name} live stats:`, live);
      if (live.likes >= TARGET_LIKES && live.regists >= TARGET_REGISTS) break;
    }
  }

  const finalStats = await getPostStats();
  console.log('FINAL POST STATS:', finalStats);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

