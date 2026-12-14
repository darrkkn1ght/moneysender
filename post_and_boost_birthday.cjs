const fs = require('fs');
const crypto = require('crypto');

const MILESPETE_ID = 'bc745837935d45efbf47';
const MILESPETE_COOKIE = 'll_hop=1; ll_dev=2l08616a3s395t0d; ll_vid=db257a1301da46278b41; ll_session=f0d51e9534ceb11bd00b2fbfbbdf733eed701be9f784599db680e3cbaee0d1aa; ll_pass=eyJpIjoiYmM3NDU4Mzc5MzVkNDVlZmJmNDciLCJ1IjoibWlsZXNwZXRlIiwibiI6Ik1pbGVzIFBldGVyIiwidCI6ImtKTk9DQnF2RXdsTXZvQUEiLCJlIjoxNzk1NDM2MTE0MTkzfQ.0rsuKLtkeg3KXoqw1GWEGpeTy-VPDErVtylhIVfm4xE';

const POST_TEXT = 'another year older, grateful for life & everyone rocking with me 🎂👑 #happybirthdaymilespete #milespete001';

const BDAY_COMMENTS = [
  'Happy birthday 001!! More life & more blessings 🎂👑',
  'HBD @milespete! Lagos celebrating you today 🎉🥂',
  'More life king! Enjoy your day 👑🔥',
  'Happy birthday boss!! Wishing you endless wins 🎂💎',
  'Big day for the 001 of Lagos! HBD 🥂✨',
  'Long life and prosperity @milespete! 🎂🙌🏾',
  'Happy birthday legend!! Outside for you tonight 🎉🍾',
  'Cheers to another year of greatness 👑🎂',
  'HBD 001!! May this new year bring even bigger moves 🔥🥂',
  'Happy birthday!! Everybody showing love today 🎂👑'
];

const TREND_POSTS = [
  'Happy birthday to the real 001 of Lagos @milespete 🎂👑 #happybirthdaymilespete #milespete001',
  'Wishing @milespete more life, wealth & wins today! 🥂🎉 #happybirthdaymilespete #milespete001',
  'Lagos outside today for @milespete’s birthday!! 🎂🍾 #happybirthdaymilespete #milespete001',
  'Big shoutout to @milespete on your birthday! Enjoy your day 👑🔥 #happybirthdaymilespete #milespete001',
  'Another year, still 001! Happy birthday @milespete 🎂💎 #happybirthdaymilespete #milespete001',
  'Cheers to @milespete! Whole city celebrating you today 🥂✨ #happybirthdaymilespete #milespete001',
  'Happy birthday boss @milespete! More blessings ahead 🙌🏾👑 #happybirthdaymilespete #milespete001',
  'May your new age bring nothing but wins @milespete! 🎂🎉 #happybirthdaymilespete #milespete001'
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
        Cookie: cookie,
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/157.0.0.0 Safari/537.36',
        'Content-Type': 'application/json',
        Origin: 'https://lagoslife.app',
        Referer: 'https://lagoslife.app/'
      },
      body: JSON.stringify(body)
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
    Referer: 'https://lagoslife.app/'
  };

  // 1. Post on Lagos Gist
  const gistRes = await postJson('https://lagoslife.app/api/gist', MILESPETE_COOKIE, {
    action: 'post',
    text: POST_TEXT
  });
  const gistPostId = gistRes.data?.post?.id || gistRes.data?.id || null;
  console.log('1. Lagos Gist Post:', gistRes.status, 'ID:', gistPostId);

  // 2. Post on VBook
  const vbRes = await postJson('https://lagoslife.app/api/vbook', MILESPETE_COOKIE, {
    act: 'status',
    text: POST_TEXT
  });
  const vbProf = await (await fetch('https://lagoslife.app/api/vbook?view=profile&id=' + MILESPETE_ID, { headers })).json();
  const vbPostKey = (vbProf.timeline || []).find((t) => t.kind === 'status')?.key || null;
  console.log('2. VBook Status Post:', vbRes.status, 'Key:', vbPostKey);

  // 3. Post on VGram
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
      h: sample.h || 673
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
        body: fd
      });
      const vgData = await vgPostRes.json().catch(() => ({}));
      vgramPostId = vgData.post?.id || null;
      console.log('3. VGram Post:', vgPostRes.status, 'ID:', vgramPostId);
    }
  }

  // 4. Boost across all 2,003 fleet accounts
  const fleet = loadAllFleetAccounts();
  console.log(`Boosting birthday across ${fleet.length} fleet accounts...`);

  let gistLikes = 0, gistRegists = 0, gistReplies = 0, trendPosts = 0;
  let vbLikes = 0, vbComments = 0;
  let vgLikes = 0, vgComments = 0;

  const BATCH_SIZE = 50;
  for (let i = 0; i < fleet.length; i += BATCH_SIZE) {
    const batch = fleet.slice(i, i + BATCH_SIZE);
    await Promise.all(
      batch.map(async (bot, idx) => {
        const globalIdx = i + idx;
        const commentText = BDAY_COMMENTS[globalIdx % BDAY_COMMENTS.length];

        if (gistPostId) {
          const rgl = await postJson('https://lagoslife.app/api/gist', bot.cookie, { action: 'like', id: gistPostId, on: true });
          if (rgl.status === 200 && rgl.data?.ok) gistLikes++;

          const rgr = await postJson('https://lagoslife.app/api/gist', bot.cookie, { action: 'regist', id: gistPostId, on: true });
          if (rgr.status === 200 && rgr.data?.ok) gistRegists++;

          if (globalIdx < 50) {
            const rgc = await postJson('https://lagoslife.app/api/gist', bot.cookie, {
              action: 'comment',
              id: gistPostId,
              text: commentText
            });
            if (rgc.status === 200 && rgc.data?.ok) gistReplies++;
          }
        }

        // Trend Top 2 (#happybirthdaymilespete + #milespete001)
        const rgt = await postJson('https://lagoslife.app/api/gist', bot.cookie, {
          action: 'post',
          text: TREND_POSTS[globalIdx % TREND_POSTS.length]
        });
        if (rgt.status === 200 && (rgt.data?.post?.id || rgt.data?.ok)) trendPosts++;

        if (vbPostKey) {
          const rvbl = await postJson('https://lagoslife.app/api/vbook', bot.cookie, { act: 'like', key: vbPostKey });
          if (rvbl.status === 200 && rvbl.data?.ok) vbLikes++;

          if (globalIdx < 50) {
            const rvbc = await postJson('https://lagoslife.app/api/vbook', bot.cookie, {
              act: 'comment',
              key: vbPostKey,
              text: commentText
            });
            if (rvbc.status === 200 && rvbc.data?.ok) vbComments++;
          }
        }

        if (vgramPostId) {
          const rvgl = await postJson('https://lagoslife.app/api/vgram', bot.cookie, { a: 'like', id: vgramPostId });
          if (rvgl.status === 200 && rvgl.data?.ok !== false) vgLikes++;

          if (globalIdx < 50) {
            const rvgc = await postJson('https://lagoslife.app/api/vgram', bot.cookie, {
              a: 'comment',
              id: vgramPostId,
              text: commentText
            });
            if (rvgc.status === 200 && rvgc.data?.ok !== false) vgComments++;
          }
        }
      })
    );

    if ((i + BATCH_SIZE) % 500 === 0 || i + BATCH_SIZE >= fleet.length) {
      console.log(`Progress ${Math.min(i + BATCH_SIZE, fleet.length)}/${fleet.length} | Gist(L:${gistLikes} RG:${gistRegists} C:${gistReplies} Trend:${trendPosts}) | VBook(L:${vbLikes} C:${vbComments}) | VGram(L:${vgLikes} C:${vgComments})`);
    }
  }

  console.log('=== BIRTHDAY TAKEOVER COMPLETE ===');
  console.log({ gistPostId, gistLikes, gistRegists, gistReplies, trendPosts, vbPostKey, vbLikes, vbComments, vgramPostId, vgLikes, vgComments });
})();
