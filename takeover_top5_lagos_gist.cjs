const fs = require('fs');

const FILES = [
  './data/accounts_87_108_sessions.json',
  './data/accounts_109_208_sessions.json',
  './data/accounts_209_708_sessions.json',
  './data/accounts_remaining_1372_sessions.json'
];

const CONCURRENCY = 16;
const sleep = ms => new Promise(r => setTimeout(r, ms));

const BASE_TEMPLATES = [
  "Lagos is never the same without the true 001. Best believe the energy is high! 🦁👑",
  "If you know you know! The king is coming back bigger than ever 🚀🔥",
  "Nobody commands the city like Miles Pete! Pure luxury doings in the city 💸🌊",
  "Waiting on the return of the real 001 of Lagos. Big moves loading 🥂✨",
  "The city energy is unmatched right now! Who else is locked in? 😂🥂",
  "Only one true king in this city. Stand solidly on business! 💯🏆",
  "City-wide takeover in full effect! Steeze on a hundred percent 🌙🍾",
  "Steeze and composure on 1000%! Top tier lifestyle only 💅🔥",
  "Respect to the real money maker! Pure luxury vibes ahead 🦁🥂",
  "Lagos nightlife about to enter another dimension wallahi 🥂✨",
  "We outside and standing with 001! Certified energy across the city 🔥",
  "Banana Island was just the beginning. The whole town knows the name! 🎬🥂",
  "Nobody in this game moves capital like this! Real talk 💸",
  "When the 001 steps outside, everywhere shakes! Pure class 🦁✨",
  "Big name, big influence! Stand solidly with the true leader 👑💯",
  "They can't match the level of luxury doings! Talk and do doings 🍾🌊",
  "Whole city is on standby. The takeover is real! 🚀",
  "Real recognizes real in this Lagos! Stay ready for greatness 🥂",
  "From Banana Island to the world! Certified king of the city 👑🔥",
  "You can never write off the 001 of Lagos! Watch how it plays out 🦁⚡"
];

function getTemplate() {
  return BASE_TEMPLATES[Math.floor(Math.random() * BASE_TEMPLATES.length)];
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
    return { ok: res.ok, status: res.status };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function checkLiveRankings() {
  try {
    const res = await fetch('https://lagoslife.app/api/gist?trends=1');
    if (!res.ok) return null;
    const data = await res.json();
    return data.tags || [];
  } catch {
    return null;
  }
}

async function main() {
  console.log('====================================================');
  console.log('👑 OPERATION: COMPLETE TOP 5 MONOPOLY ON LAGOS GIST');
  console.log('Targeting:');
  console.log('  #1: #milespetewillreturn (Target: ~2,100)');
  console.log('  #2: #milespete001        (Target: ~1,980)');
  console.log('  #3: #001oflagos          (Target: ~1,880)');
  console.log('  #4: #kingmilespete       (Target: ~1,810)');
  console.log('  #5: #milespeteunwind     (Target: ~1,765)');
  console.log('====================================================');

  // Load all unique accounts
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

  const accounts = Array.from(allAccountsMap.values());
  const TOTAL_POSTS = 1765;
  const selectedAccounts = accounts.slice(0, TOTAL_POSTS);
  console.log(`Loaded ${selectedAccounts.length} unique fleet accounts for the takeover.`);

  let postedCount = 0;
  let failedCount = 0;
  let activeIndex = 0;

  async function worker(workerId) {
    while (activeIndex < selectedAccounts.length) {
      const idx = activeIndex++;
      const acc = selectedAccounts[idx];

      // Assemble tag payload based on exact mathematical tiered targets:
      // - All 0..1764 get: #milespete001 #001oflagos #kingmilespete #milespeteunwind
      // - Tier 1 bonus (0..45) gets extra push for #kingmilespete
      // - Tier 2 bonus (0..115) gets extra push for #001oflagos
      // - Tier 3 bonus (0..215) gets extra push for #milespete001
      // - Tier 4 bonus (0..250) gets push for #milespetewillreturn (to keep #1 locked above 2,100)

      let tags = ['#milespeteunwind', '#kingmilespete', '#001oflagos', '#milespete001'];
      if (idx < 250) {
        tags.push('#milespetewillreturn');
      }

      const postBody = `${getTemplate()} ${tags.join(' ')}`;
      const result = await sendGistPost(acc.cookie, postBody);

      if (result.ok) {
        postedCount++;
      } else {
        failedCount++;
      }

      if (postedCount % 50 === 0 || postedCount === selectedAccounts.length) {
        console.log(`[Progress] ${postedCount}/${selectedAccounts.length} multi-tag posts deployed (${failedCount} errors)`);
      }

      await sleep(120 + Math.random() * 80);
    }
  }

  const startTime = Date.now();
  console.log(`Launching ${CONCURRENCY} parallel takeover workers...`);
  const workers = Array.from({ length: CONCURRENCY }, (_, i) => worker(i + 1));
  await Promise.all(workers);

  const durationSec = ((Date.now() - startTime) / 1000).toFixed(1);
  console.log('====================================================');
  console.log(`🎉 Takeover Dispatch Complete in ${durationSec}s!`);
  console.log(`Total Published: ${postedCount} multi-tag posts`);
  console.log('Waiting 5s for LagosLife aggregation...');
  await sleep(5000);

  const tags = await checkLiveRankings();
  if (tags) {
    console.log('👑 LIVE LAGOS GIST LEADERBOARD:');
    tags.slice(0, 10).forEach((t, i) => {
      console.log(`  ${i + 1}. #${t.tag} — ${t.n.toLocaleString()} posts`);
    });
  }
  console.log('====================================================');
}

main().catch(console.error);

