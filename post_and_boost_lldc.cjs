const fs = require('fs');
const crypto = require('crypto');

const MILESPETE_ID = 'bc745837935d45efbf47';
const MILESPETE_COOKIE =
  'll_dev=2l08616a3s395t0d; ll_vid=102f439367af4102b904; ll_session=5f9b10ad4378b89d9e23ca49481ebc7e271c9e90674fbce2e671de35b2168a6c; ll_pass=eyJpIjoiYmM3NDU4Mzc5MzVkNDVlZmJmNDciLCJ1IjoibWlsZXNwZXRlIiwibiI6Ik1pbGVzIFBldGVyIiwidCI6IndPSXBFME9JR0ZRcTZ0a3AiLCJlIjoxNzk0NDkyMjU4MjA4fQ.vM5LVmRBYmZgZpVD7Ls4qSiCq1IT6FAI1NuhMl018gM';

const POST_TEXT =
  "Switch your party to LLDC now! Milespete says something big is cooking for LLDC members when the election begins — giveaways for members & more (NOT now, once election starts!). We the government wanna enter! 🏛️👑 #LLDC #MilesPete";

const HYPE_REPLIES = [
  'Just switched to LLDC!! When election starts it’s going to be a movie 🏛️🔥 #LLDC #MilesPete',
  'Milespete said something is cooking for LLDC members when election begins — I’m locked in! 👑🙌🏾 #LLDC',
  'Everybody move to LLDC now! We the government wanna enter! 🏛️💸 #SwitchToLLDC #MilesPete',
  'Not now, when election starts!! LLDC members are about to eat good 🔥👑 #LLDC',
  'Switched my party to LLDC immediately! Nobody misses a @milespete wave 🚀🏛️ #LLDC #MilesPete',
  'LLDC taking over the whole city!! Go switch before election begins 🔥👏🏾 #SwitchToLLDC',
  'Milespete always delivers — LLDC giveaways for members once election starts! 💸🏛️ #LLDC',
  'We the government wanna enter! Proud LLDC member right here 👑🔥 #LLDC #MilesPete',
  'If you haven’t switched to LLDC yet, don’t say nobody told you! 🏛️✨ #SwitchToLLDC',
  'LLDC to the top!! Ready for when the election begins 💪🏾👑 #LLDC #MilesPete',
];

const TREND_POSTS = [
  'Go switch your party to LLDC now! @milespete says something big is cooking for LLDC members when the election begins (not now, once election starts) — giveaways & more! 🏛️🔥 #LLDC #MilesPete #SwitchToLLDC',
  'We the government wanna enter! Everyone join and switch to LLDC today — @milespete has giveaways & big moves lined up for LLDC members when election begins! 👑🏛️ #LLDC #MilesPete',
  'PSA: Switch to LLDC right now! Milespete confirmed giveaways for LLDC members when the election begins (not now — wait for election day!). Don’t get left behind! 🚀💸 #LLDC #SwitchToLLDC',
  'Lagos & Abuja roll call: have you switched to LLDC yet? @milespete is cooking something serious for LLDC members when election starts! 🏛️👑 #LLDC #MilesPete',
  'Every smart player is switching to LLDC today! We the government wanna enter — giveaways for LLDC members once election begins! 🔥🏛️ #LLDC #MilesPete #SwitchToLLDC',
  'Just switched to LLDC! Milespete says big rewards are coming for LLDC members when the election begins (not now!). Go join LLDC! 👑✨ #LLDC #MilesPete',
];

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
      if (!uid || uid === MILESPETE_ID || !cookie) continue;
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
  const headers = {
    Cookie: MILESPETE_COOKIE,
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/157.0.0.0 Safari/537.36',
    Origin: 'https://lagoslife.app',
    Referer: 'https://lagoslife.app/',
  };

  // 1. ONE post on Lagos Gist
  const gistRes = await postJson('https://lagoslife.app/api/gist', MILESPETE_COOKIE, {
    action: 'post',
    text: POST_TEXT,
  });
  const gistPostId = gistRes.data?.post?.id || gistRes.data?.id || null;
  console.log('1. Lagos Gist Post:', gistRes.status, 'ID:', gistPostId);

  // 2. ONE post on VBook
  const vbRes = await postJson('https://lagoslife.app/api/vbook', MILESPETE_COOKIE, {
    act: 'status',
    text: POST_TEXT,
  });
  const vbProf = await (await fetch('https://lagoslife.app/api/vbook?view=profile&id=' + MILESPETE_ID, { headers })).json();
  const vbPostKey = (vbProf.timeline || []).find((t) => t.kind === 'status')?.key || null;
  console.log('2. VBook Status Post:', vbRes.status, 'Key:', vbPostKey);

  // 3. ONE post on VGram
  let vgramPostId = null;
  const vgAll = await (await fetch('https://lagoslife.app/api/vgram?view=everyone', { headers })).json();
  const sample = (vgAll.everyone || []).find((p) => p.userId !== MILESPETE_ID && p.src);
  if (sample) {
    const imgRes = await fetch('https://lagoslife.app' + sample.src, { headers });
    const buf = Buffer.from(await imgRes.arrayBuffer());
    const sha = crypto.createHash('sha256').update(buf).digest('base64url');
    const capRes = await postJson('https://lagoslife.app/api/capture', MILESPETE_COOKIE, {
      sha,
      w: sample.w || 360,
      h: sample.h || 673,
    });
    if (capRes.data?.token) {
      const fd = new FormData();
      fd.append('photo', new Blob([buf], { type: 'image/jpeg' }), 'vgram.jpg');
      fd.append('cap', capRes.data.token);
      fd.append('caption', POST_TEXT);
      fd.append('audience', 'all');
      const vgPostRes = await fetch('https://lagoslife.app/api/vgram/post', {
        method: 'POST',
        headers,
        body: fd,
      });
      const vgData = await vgPostRes.json().catch(() => ({}));
      vgramPostId = vgData.post?.id || null;
      console.log('3. VGram Post:', vgPostRes.status, 'ID:', vgramPostId);
    }
  }

  // 4. Boost across all 2,003 fleet accounts + flood Gist trend with #LLDC & #MilesPete
  const fleet = loadAllFleetAccounts();
  console.log(`Boosting & trending across ${fleet.length} fleet accounts...`);

  let gistLikes = 0,
    gistRegists = 0,
    gistComments = 0,
    gistTrendPosts = 0;
  let vbLikes = 0,
    vbComments = 0;
  let vgLikes = 0,
    vgComments = 0;

  const BATCH_SIZE = 50;
  for (let i = 0; i < fleet.length; i += BATCH_SIZE) {
    const batch = fleet.slice(i, i + BATCH_SIZE);
    await Promise.all(
      batch.map(async (bot, idx) => {
        const globalIdx = i + idx;
        const commentText = HYPE_REPLIES[globalIdx % HYPE_REPLIES.length];

        if (gistPostId) {
          const rgl = await postJson('https://lagoslife.app/api/gist', bot.cookie, {
            action: 'like',
            id: gistPostId,
            on: true,
          });
          if (rgl.status === 200 && rgl.data?.ok) gistLikes++;

          if (globalIdx < 600) {
            const rgr = await postJson('https://lagoslife.app/api/gist', bot.cookie, {
              action: 'regist',
              id: gistPostId,
              on: true,
            });
            if (rgr.status === 200 && rgr.data?.ok) gistRegists++;
          }

          if (globalIdx < 100) {
            const rgc = await postJson('https://lagoslife.app/api/gist', bot.cookie, {
              action: 'comment',
              id: gistPostId,
              text: commentText,
            });
            if (rgc.status === 200 && rgc.data?.ok) gistComments++;
          }
        }

        // Flood Gist with LLDC + MilesPete trend posts from the 2k+ fleet
        const rgt = await postJson('https://lagoslife.app/api/gist', bot.cookie, {
          action: 'post',
          text: TREND_POSTS[globalIdx % TREND_POSTS.length],
        });
        if (rgt.status === 200 && (rgt.data?.post?.id || rgt.data?.ok)) gistTrendPosts++;

        if (vbPostKey) {
          const rvbl = await postJson('https://lagoslife.app/api/vbook', bot.cookie, {
            act: 'like',
            key: vbPostKey,
          });
          if (rvbl.status === 200 && rvbl.data?.ok) vbLikes++;

          if (globalIdx < 100) {
            const rvbc = await postJson('https://lagoslife.app/api/vbook', bot.cookie, {
              act: 'comment',
              key: vbPostKey,
              text: commentText,
            });
            if (rvbc.status === 200 && rvbc.data?.ok) vbComments++;
          }
        }

        if (vgramPostId) {
          const rvgl = await postJson('https://lagoslife.app/api/vgram', bot.cookie, {
            a: 'like',
            id: vgramPostId,
          });
          if (rvgl.status === 200 && rvgl.data?.ok !== false) vgLikes++;

          if (globalIdx < 100) {
            const rvgc = await postJson('https://lagoslife.app/api/vgram', bot.cookie, {
              a: 'comment',
              id: vgramPostId,
              text: commentText,
            });
            if (rvgc.status === 200 && rvgc.data?.ok !== false) vgComments++;
          }
        }
      })
    );

    if ((i + BATCH_SIZE) % 500 === 0 || i + BATCH_SIZE >= fleet.length) {
      console.log(
        `Progress ${Math.min(i + BATCH_SIZE, fleet.length)}/${fleet.length} | Gist(L:${gistLikes} R:${gistRegists} C:${gistComments} Trend:${gistTrendPosts}) | VBook(L:${vbLikes} C:${vbComments}) | VGram(L:${vgLikes} C:${vgComments})`
      );
    }
  }

  console.log('=== LLDC & MILESPETE TREND COMPLETE ===');
  console.log({
    gistPostId,
    gistLikes,
    gistRegists,
    gistComments,
    gistTrendPosts,
    vbPostKey,
    vbLikes,
    vbComments,
    vgramPostId,
    vgLikes,
    vgComments,
  });
})();
