const fs = require('fs');

const MILESPETE_ID = 'bc745837935d45efbf47';
const GHOST001_ID = 'cccd3a5eeb4f46af9dda';
const TAGS = '#lldc #joinlldc #switchtolldc #votelldc';

const OPENERS = [
  'Yo Lagos!',
  'Real talk right now:',
  'PSA for everyone on the timeline:',
  'Quick update before election starts:',
  'Don’t say nobody put you on:',
  'Abuja & Lagos check-in:',
  'If you’re serious this season:',
  'Big movement happening today:',
  'Listen up everybody:',
  'Just made the switch myself —',
];

const BODIES = [
  '@MilesPetes said something huge is cooking for LLDC members once election begins (not now, wait for election!).',
  'We the government wanna enter! @milespete confirmed giveaways & rewards for LLDC members when election starts.',
  'Come election time, @MilesPetes has big giveaways lined up strictly for LLDC members (not today — once election begins).',
  '@milespete is building the winning team: join LLDC early before election starts and member giveaways roll out.',
  'Nobody wants to miss what @MilesPetes has planned for LLDC members when the election officially kicks off!',
  'Switch early so you’re already verified in LLDC before election begins and @milespete’s member giveaways start.',
  'The smartest move today is locking in with @MilesPetes in LLDC ahead of election day (giveaways start then, not now).',
  'Tell your crew to move to LLDC now — @milespete says big things drop for members as soon as election begins.',
];

const GUIDES = [
  'Open Politics/Elections in-game, search LLDC & switch party!',
  'Go to the Politics tab -> find LLDC -> tap Join/Switch!',
  'Head to Politics in your menu, pick LLDC & switch over.',
  'Check the Election/Politics menu, select LLDC & join today.',
  'Open your Politics menu, look up LLDC & hit Switch Party.',
];

function buildUniquePost(index) {
  const o = OPENERS[index % OPENERS.length];
  const b = BODIES[Math.floor(index / OPENERS.length) % BODIES.length];
  const g = GUIDES[Math.floor(index / (OPENERS.length * BODIES.length)) % GUIDES.length];
  let text = `${o} ${b} ${g} ${TAGS}`;
  if (text.length > 275) {
    text = `${b} ${g} ${TAGS}`;
  }
  if (text.length > 275) {
    text = text.slice(0, 275 - TAGS.length - 1).trim() + ' ' + TAGS;
  }
  return text;
}

function loadAllFleetAccounts() {
  const files = [
    'data/accounts_87_108_sessions.json',
    'data/accounts_109_208_sessions.json',
    'data/accounts_209_708_sessions.json',
    'data/accounts_remaining_1372_sessions.json',
    'data/followers_fleet_all.json',
  ];
  const map = new Map();
  for (const f of files) {
    if (!fs.existsSync(f)) continue;
    const arr = JSON.parse(fs.readFileSync(f, 'utf8'));
    for (const acc of arr) {
      const uid = acc.uid || acc.id;
      const cookie = acc.cookie || acc.cookies;
      if (!uid || uid === MILESPETE_ID || uid === GHOST001_ID || !cookie) continue;
      if (!map.has(uid)) {
        map.set(uid, { uid, username: acc.username, cookie });
      }
    }
  }
  return Array.from(map.values());
}

async function postJson(url, cookie, body) {
  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: {
        Cookie: cookie,
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/157.0.0.0 Safari/537.36',
        Origin: 'https://lagoslife.app',
        Referer: 'https://lagoslife.app/',
      },
      body: JSON.stringify(body),
    });
    const data = await r.json().catch(() => null);
    return { status: r.status, data };
  } catch {
    return { status: 0, data: null };
  }
}

(async () => {
  const fleet = loadAllFleetAccounts();
  console.log(`Loaded ${fleet.length} fleet accounts.`);

  let postsCreated = [];
  let ghostFollows = 0;
  let ghostFriendReqs = 0;

  // Phase 1: All 2,003 accounts post unique #lldc #joinlldc #switchtolldc #votelldc posts
  // + first 1,100 follow ghost001 on Gist & send VBook friend requests to ghost001
  const BATCH = 50;
  for (let i = 0; i < fleet.length; i += BATCH) {
    const batch = fleet.slice(i, i + BATCH);
    await Promise.all(
      batch.map(async (bot, idx) => {
        const gIdx = i + idx;
        const text = buildUniquePost(gIdx);

        const rp = await postJson('https://lagoslife.app/api/gist', bot.cookie, {
          action: 'post',
          text,
        });
        const pid = rp.data?.post?.id || rp.data?.id;
        if (rp.status === 200 && pid) {
          postsCreated.push(pid);
        }

        if (gIdx < 1100) {
          const rf = await postJson('https://lagoslife.app/api/gist', bot.cookie, {
            action: 'follow',
            id: GHOST001_ID,
            on: true,
          });
          if (rf.status === 200 && rf.data?.ok) ghostFollows++;

          const rv = await postJson('https://lagoslife.app/api/vbook', bot.cookie, {
            act: 'request',
            id: GHOST001_ID,
          });
          if (rv.status === 200 && rv.data?.ok) ghostFriendReqs++;
        }
      })
    );

    if ((i + BATCH) % 500 === 0 || i + BATCH >= fleet.length) {
      console.log(
        `Phase 1 [${Math.min(i + BATCH, fleet.length)}/${fleet.length}] Posts:${postsCreated.length} | ghost001 Follows:${ghostFollows} FriendReqs:${ghostFriendReqs}`
      );
    }
  }

  // Phase 2: Cross-like and cross-regist across the newly created fleet posts!
  // Focus engagement on a 150-post pool + rolling neighbors so posts surge in Trending
  let crossLikes = 0;
  let crossRegists = 0;
  const nPosts = postsCreated.length;
  if (nPosts > 0) {
    for (let i = 0; i < fleet.length; i += BATCH) {
      const batch = fleet.slice(i, i + BATCH);
      await Promise.all(
        batch.map(async (bot, idx) => {
          const gIdx = i + idx;
          // Each account likes 4 posts and regists 2 posts from the fleet pool
          for (let k = 1; k <= 4; k++) {
            const targetId = postsCreated[(gIdx * 3 + k) % Math.min(nPosts, 250)];
            const rl = await postJson('https://lagoslife.app/api/gist', bot.cookie, {
              action: 'like',
              id: targetId,
              on: true,
            });
            if (rl.status === 200 && rl.data?.ok) crossLikes++;
            if (k <= 2) {
              const rr = await postJson('https://lagoslife.app/api/gist', bot.cookie, {
                action: 'regist',
                id: targetId,
                on: true,
              });
              if (rr.status === 200 && rr.data?.ok) crossRegists++;
            }
          }
        })
      );

      if ((i + BATCH) % 500 === 0 || i + BATCH >= fleet.length) {
        console.log(
          `Phase 2 [${Math.min(i + BATCH, fleet.length)}/${fleet.length}] CrossLikes:${crossLikes} CrossRegists:${crossRegists}`
        );
      }
    }
  }

  console.log('=== ALL DONE ===', {
    postsCreated: postsCreated.length,
    crossLikes,
    crossRegists,
    ghostFollows,
    ghostFriendReqs,
  });
})();

