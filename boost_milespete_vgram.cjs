const fs = require('fs');

const MILESPETE_ID = 'bc745837935d45efbf47';
const VGRAM_POST_ID = '4f70efebef5a4627beef';
const VBOOK_POST_KEY = 's:7c47bd8aede64ed69f0f';
const MILESPETE_COOKIE = 'll_dev=2l08616a3s395t0d; ll_vid=102f439367af4102b904; ll_session=5f9b10ad4378b89d9e23ca49481ebc7e271c9e90674fbce2e671de35b2168a6c; ll_pass=eyJpIjoiYmM3NDU4Mzc5MzVkNDVlZmJmNDciLCJ1IjoibWlsZXNwZXRlIiwibiI6Ik1pbGVzIFBldGVyIiwidCI6IndPSXBFME9JR0ZRcTZ0a3AiLCJlIjoxNzk0NDkyMjU4MjA4fQ.vM5LVmRBYmZgZpVD7Ls4qSiCq1IT6FAI1NuhMl018gM';

const HYPE_COMMENTS = [
  '001 of Lagos for a reason 👑🔥',
  'Chief Pilot himself! ✈️👑',
  'Nobody does it like Miles Pete 💯',
  'The biggest boss in Lagos 🔥🔥',
  'Cleanest drip on VGram 👑✨',
  '001 of Lagos! Respect the throne 🫡👑',
  'Top boy energy only ✈️💎',
  'King of the skies and the city 👑🔥',
  'Always setting the standard 💯✨',
  'Lagos belongs to Miles Pete 👑🔥',
  'Pressure! 001 of Lagos 💎🔥',
  'Untouchable aura 👑✈️',
  'The realest 001 in the game 🙌🏾🔥',
  'Big Chief Pilot moves only ✈️💼',
  'Steeze on 1000% 🔥👑'
];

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

async function postJson(url, cookie, body) {
  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: {
        'Cookie': cookie,
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/157.0.0.0 Safari/537.36',
        'Content-Type': 'application/json',
        'Origin': 'https://lagoslife.app',
        'Referer': 'https://lagoslife.app/'
      },
      body: JSON.stringify(body)
    });
    const data = await r.json().catch(() => null);
    return { status: r.status, data };
  } catch (e) {
    return { status: 0, data: null };
  }
}

(async () => {
  const fleet = loadAllFleetAccounts();
  console.log(`Loaded ${fleet.length} fleet accounts for VGram & VBook boost.`);

  // Quick test of VBook post like/react with first bot
  const testVb = await postJson('https://lagoslife.app/api/vbook', fleet[0].cookie, {
    act: 'like',
    key: VBOOK_POST_KEY
  });
  console.log('Test VBook like response:', testVb.status, JSON.stringify(testVb.data));

  let vgLikes = 0;
  let vgComments = 0;
  let vbLikes = 0;
  const BATCH_SIZE = 50;

  for (let i = 0; i < fleet.length; i += BATCH_SIZE) {
    const batch = fleet.slice(i, i + BATCH_SIZE);
    await Promise.all(batch.map(async (bot, idx) => {
      const globalIdx = i + idx;
      // 1. Like VGram post
      const rl = await postJson('https://lagoslife.app/api/vgram', bot.cookie, {
        a: 'like',
        id: VGRAM_POST_ID
      });
      if (rl.status === 200 && rl.data?.ok !== false) vgLikes++;

      // 2. Drop 60 comments from the first 60 accounts
      if (globalIdx < 60) {
        const text = HYPE_COMMENTS[globalIdx % HYPE_COMMENTS.length];
        const rc = await postJson('https://lagoslife.app/api/vgram', bot.cookie, {
          a: 'comment',
          id: VGRAM_POST_ID,
          text
        });
        if (rc.status === 200 && rc.data?.ok !== false) vgComments++;
      }

      // 3. Like VBook status post if supported
      if (testVb.status === 200 && testVb.data?.ok) {
        const rvb = await postJson('https://lagoslife.app/api/vbook', bot.cookie, {
          act: 'like',
          key: VBOOK_POST_KEY
        });
        if (rvb.status === 200 && rvb.data?.ok) vbLikes++;
      }
    }));

    if ((i + BATCH_SIZE) % 250 === 0 || i + BATCH_SIZE >= fleet.length) {
      console.log(`Progress ${Math.min(i + BATCH_SIZE, fleet.length)}/${fleet.length} | VGram Likes: ${vgLikes} | VGram Comments: ${vgComments} | VBook Post Likes: ${vbLikes}`);
    }
  }

  // Verify final VGram post state
  const checkRes = await fetch(`https://lagoslife.app/api/vgram?post=${VGRAM_POST_ID}`, {
    headers: { 'Cookie': MILESPETE_COOKIE, 'User-Agent': 'Mozilla/5.0' }
  });
  const checkData = await checkRes.json().catch(() => ({}));
  console.log('=== FINAL VGRAM POST STATE ===');
  console.log('Likes:', checkData.post?.likes, '| Comments:', checkData.post?.comments);
})();

