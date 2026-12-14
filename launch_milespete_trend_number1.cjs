const fs = require('fs');

const HASHTAG = '#milespetewillreturn';
const TARGET_POSTS = 1850; // Needs > 1,770 to beat #npp for #1 spot
const CONCURRENCY = 15;

const FILES = [
  './data/accounts_87_108_sessions.json',
  './data/accounts_109_208_sessions.json',
  './data/accounts_209_708_sessions.json',
  './data/accounts_remaining_1372_sessions.json'
];

const TEMPLATES = [
  "Lagos is never the same without the 001. Best believe {tag} 🦁👑",
  "If you know you know! The king is coming back bigger than ever 🚀🔥 {tag}",
  "Nobody commands the city like Miles Pete! Stand on business 💸🌊 {tag}",
  "Waiting on the return of the real 001 of Lagos. Big moves coming 🥂✨ {tag}",
  "The energy is unmatched right now! They thought it was over? 😂 {tag}",
  "Only one true king in this city. We are locked in! 💯🏆 {tag}",
  "City-wide takeover loading... Stay tuned! 🌙🍾 {tag}",
  "Steeze and composure on 1000%! 001 is back soon 💅🔥 {tag}",
  "Respect to the real money maker! Pure luxury doings ahead 🦁🥂 {tag}",
  "Lagos nightlife about to enter another dimension wallahi 🥂✨ {tag}",
  "We outside and waiting on the 001! Certified vibes {tag} 🔥",
  "Banana Island unwind was just the warm up. The real movie begins! {tag} 🎬🥂",
  "Nobody in this game moves capital like Miles! Real talk {tag} 💸",
  "When the 001 steps outside, everywhere shakes! {tag} 🦁✨",
  "Big name, big influence! We stand solidly behind 001 {tag} 👑💯",
  "They can't match the level of luxury doings! Talk and do {tag} 🍾🌊",
  "Whole city is on standby. The return is inevitable! {tag} 🚀",
  "Real recognizes real in this Lagos! Stay ready {tag} 🥂",
  "From Banana Island to the world! Certified king of the city {tag} 👑🔥",
  "You can never write off the 001! Watch how it plays out {tag} 🦁⚡"
];

function getRandomPost() {
  const t = TEMPLATES[Math.floor(Math.random() * TEMPLATES.length)];
  return t.replace('{tag}', HASHTAG);
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function loginAccount(username, password) {
  try {
    const res = await fetch('https://lagoslife.app/api/auth/login', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'accept': 'application/json',
        'origin': 'https://lagoslife.app',
        'referer': 'https://lagoslife.app/',
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      },
      body: JSON.stringify({ username, password })
    });
    if (!res.ok) return null;
    const setCookies = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
    return setCookies.map(c => c.split(';')[0]).join('; ');
  } catch {
    return null;
  }
}

async function sendGistPost(cookie, text) {
  try {
    const res = await fetch('https://lagoslife.app/api/gist', {
      method: 'POST',
      headers: {
        cookie,
        'content-type': 'application/json',
        accept: 'application/json',
        origin: 'https://lagoslife.app',
        referer: 'https://lagoslife.app/',
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      },
      body: JSON.stringify({ action: 'post', text })
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function checkLiveRank() {
  try {
    const res = await fetch('https://lagoslife.app/api/gist?trends=1');
    if (!res.ok) return null;
    const data = await res.json();
    const cleanTag = HASHTAG.replace('#', '').toLowerCase();
    const tags = data.tags || [];
    const idx = tags.findIndex(t => t.tag.toLowerCase() === cleanTag);
    if (idx !== -1) {
      return { rank: idx + 1, count: tags[idx].n, leader: tags[0] };
    }
    return { rank: 'Unranked (<289)', count: 0, leader: tags[0] };
  } catch {
    return null;
  }
}

async function main() {
  console.log('====================================================');
  console.log(`🚀 OPERATION: #1 TRENDING ON LAGOS GIST`);
  console.log(`🎯 Target Hashtag: ${HASHTAG}`);
  console.log(`📊 Target Volume: ~${TARGET_POSTS} posts (to beat #npp at 1,770)`);
  console.log('====================================================');

  // Load all accounts
  const allAccountsMap = new Map();
  for (const f of FILES) {
    if (fs.existsSync(f)) {
      const list = JSON.parse(fs.readFileSync(f, 'utf8'));
      for (const a of list) {
        if (a && a.username && a.cookie) {
          allAccountsMap.set(a.username.toLowerCase(), a);
        }
      }
    }
  }

  const accounts = Array.from(allAccountsMap.values()).slice(0, TARGET_POSTS);
  console.log(`Loaded ${accounts.length} unique fleet accounts.`);

  let postedCount = 0;
  let failedCount = 0;
  let activeIndex = 0;

  async function worker(workerId) {
    while (activeIndex < accounts.length) {
      const idx = activeIndex++;
      const acc = accounts[idx];
      let cookie = acc.cookie;

      const postText = getRandomPost();
      let result = await sendGistPost(cookie, postText);

      // If cookie expired, auto-relogin
      if (result.status === 401 && acc.password) {
        const freshCookie = await loginAccount(acc.username, acc.password);
        if (freshCookie) {
          cookie = freshCookie;
          acc.cookie = freshCookie;
          result = await sendGistPost(cookie, postText);
        }
      }

      if (result.ok) {
        postedCount++;
      } else {
        failedCount++;
      }

      if (postedCount % 50 === 0 || postedCount === accounts.length) {
        console.log(`[Progress] ${postedCount}/${accounts.length} posts published (${failedCount} errors)`);
      }

      if (postedCount % 200 === 0) {
        const live = await checkLiveRank();
        if (live) {
          console.log(`🔥 [LIVE LEADERBOARD] Rank: #${live.rank} | Count: ${live.count} posts | Current #1: #${live.leader?.tag} (${live.leader?.n} posts)`);
        }
      }

      await sleep(150 + Math.random() * 100);
    }
  }

  const startTime = Date.now();
  console.log(`Deploying ${CONCURRENCY} parallel fleet workers...`);
  const workers = Array.from({ length: CONCURRENCY }, (_, i) => worker(i + 1));
  await Promise.all(workers);

  const durationSec = ((Date.now() - startTime) / 1000).toFixed(1);
  console.log('====================================================');
  console.log(`🎉 Mass Post Dispatch Complete in ${durationSec}s!`);
  console.log(`Total Published: ${postedCount} posts`);

  // Final leaderboard verification
  await sleep(2000);
  const finalRank = await checkLiveRank();
  if (finalRank) {
    console.log(`👑 FINAL TRENDING STATUS: Rank #${finalRank.rank} with ${finalRank.count} posts!`);
  }
  console.log('====================================================');
}

main().catch(console.error);

