const fs = require('fs');

const MILESPETE_ID = 'bc745837935d45efbf47';
const GHOST001_ID = 'cccd3a5eeb4f46af9dda';

const FILES = [
  'data/accounts_87_108_sessions.json',
  'data/accounts_109_208_sessions.json',
  'data/accounts_209_708_sessions.json',
  'data/accounts_remaining_1372_sessions.json',
  'data/followers_fleet_all.json',
];

const CONCURRENCY = 24;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const LINES = [
  "omo lldc dey move mad today ngl",
  "if you never switch to lldc abeg wetin you dey wait for",
  "just switched my party to lldc sharp no long talk",
  "who else dey lldc? drop handle make we follow back",
  "lagos politics don hot again lol lldc all the way",
  "abeg how i go join lldc? oh i don see am for politics tab",
  "no cap lldc get the loudest crowd for lagos right now",
  "everybody for my street don enter lldc already",
  "we dey ground for lldc this season, nobody fit shake us",
  "wait till election start, lldc go shock everybody",
  "me i no dey follow crowd normally but lldc make sense",
  "lldc members dey chop life lowkey, better enter early",
  "checked the board just now and lldc dey everywhere",
  "tell your guys make dem switch to lldc before e late",
  "lagos gist today na pure lldc vibes 😂",
  "who dey run lldc? the movement too clean",
  "switched over this afternoon, lldc feels like home already",
  "honestly lldc na the only serious party for lagos",
  "e choke as lldc full everywhere for timeline",
  "abeg make somebody tag me if lldc dey host party tonight",
  "no noise just steady movement, lldc on top",
  "my whole club don move to lldc sharp",
  "if you wan dey winning side this season just pick lldc",
  "lagosians don wise up, na lldc everybody dey vote",
  "just saw the numbers, lldc dey climb fast 🔥",
  "no long story, lldc get my vote",
  "whoever planned this lldc takeover sabi game",
  "from lekki to mainland na lldc we dey rep",
  "dem say lldc small before, look at the timeline now lol",
  "abeg leave story, join lldc make we run lagos",
  "real ones already know where the energy dey, lldc!",
  "i just enter politics tab press switch, lldc locked in",
  "this lldc wave no be play play o",
  "wait people still dey other parties? lldc don carry city",
  "lowkey lldc get the best community for lagoslife",
  "we no dey sleep this election, lldc till morning",
  "shoutout everybody wey don switch to lldc today 🙌",
  "if you see this post na sign make you join lldc",
  "lagos go hear am this season, lldc straight",
  "solid team solid vibes, lldc for the win",
];

const TAGS_1 = ['#lldc', '#votelldc', '#joinlldc', '#switchtolldc', '#lldcforlagos'];
const TAGS_2 = ['#teamlldc', '#lldcmovement', '#lldctakeover', '#lldconly', '#lldc2026'];

function loadFleet() {
  const map = new Map();
  for (const f of FILES) {
    if (!fs.existsSync(f)) continue;
    for (const a of JSON.parse(fs.readFileSync(f, 'utf8'))) {
      const uid = a.uid || a.id;
      const cookie = a.cookie || a.cookies;
      if (!uid || !cookie || uid === MILESPETE_ID || uid === GHOST001_ID) continue;
      if (!map.has(uid)) map.set(uid, { uid, username: a.username, cookie });
    }
  }
  return Array.from(map.values());
}

async function postGist(cookie, text) {
  try {
    const res = await fetch('https://lagoslife.app/api/gist', {
      method: 'POST',
      headers: {
        Cookie: cookie,
        'Content-Type': 'application/json',
        Origin: 'https://lagoslife.app',
        Referer: 'https://lagoslife.app/',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      },
      body: JSON.stringify({ action: 'post', text }),
    });
    const data = await res.json().catch(() => null);
    return res.status === 200 && Boolean(data?.post?.id || data?.id);
  } catch {
    return false;
  }
}

async function runWave(fleet, tags, waveNum, offset) {
  let idx = 0;
  let ok = 0;
  let fail = 0;
  const t0 = Date.now();

  async function worker() {
    while (idx < fleet.length) {
      const i = idx++;
      const acc = fleet[i];
      const line = LINES[(i + offset) % LINES.length];
      const shuffled = [...tags].sort(() => Math.random() - 0.5);
      const text = `${line} ${shuffled.join(' ')}`.slice(0, 275);
      const created = await postGist(acc.cookie, text);
      if (created) ok++;
      else fail++;
      if ((ok + fail) % 500 === 0 || ok + fail === fleet.length) {
        console.log(`[wave${waveNum}] ${ok + fail}/${fleet.length} (ok=${ok}, fail=${fail})`);
      }
      await sleep(70 + Math.random() * 50);
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  console.log(`[wave${waveNum}] Done in ${((Date.now() - t0) / 1000).toFixed(1)}s -> ok=${ok}, fail=${fail}`);
}

async function printTrends(cookie) {
  const res = await fetch('https://lagoslife.app/api/gist?trends=1', {
    headers: { Cookie: cookie },
  });
  const data = await res.json();
  console.log('=== LIVE LAGOS GIST TRENDING (TOP 12) ===');
  (data.tags || []).slice(0, 12).forEach((t, i) => {
    console.log(`${String(i + 1).padStart(2, ' ')}. #${t.tag} — ${t.n}`);
  });
}

(async () => {
  const fleet = loadFleet();
  console.log(`Loaded ${fleet.length} unique fleet accounts.`);

  const plan = [
    { tags: TAGS_2, wave: 1, offset: 3 },
    { tags: TAGS_1, wave: 2, offset: 11 },
    { tags: TAGS_2, wave: 3, offset: 19 },
    { tags: TAGS_1, wave: 4, offset: 27 },
    { tags: TAGS_2, wave: 5, offset: 35 },
  ];

  for (const step of plan) {
    await runWave(fleet, step.tags, step.wave, step.offset);
    await sleep(1500);
    await printTrends(fleet[0].cookie);
  }
})();
