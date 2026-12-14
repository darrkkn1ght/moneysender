const fs = require('fs');
const crypto = require('crypto');

const MILESPETE_ID = 'bc745837935d45efbf47';
const MILESPETE_COOKIE = 'll_hop=1; ll_dev=2l08616a3s395t0d; ll_vid=db257a1301da46278b41; ll_session=f0d51e9534ceb11bd00b2fbfbbdf733eed701be9f784599db680e3cbaee0d1aa; ll_pass=eyJpIjoiYmM3NDU4Mzc5MzVkNDVlZmJmNDciLCJ1IjoibWlsZXNwZXRlIiwibiI6Ik1pbGVzIFBldGVyIiwidCI6ImtKTk9DQnF2RXdsTXZvQUEiLCJlIjoxNzk1NDM2MTE0MTkzfQ.0rsuKLtkeg3KXoqw1GWEGpeTy-VPDErVtylhIVfm4xE';

const POST_TEXT = 'who actually runs lagos right now? let’s talk 👑 #whorunslagos';

const HYPE_REPLIES = [
  'you already know who 001 is 👑',
  'let’s be honest, nobody even close rn 💀',
  'ikoyi & banana island already know the answer 👀',
  'this conversation might hurt some feelings lol 🔥',
  '001 asking like it isn’t obvious 👑🥂',
  'everyone’s about to start arguing in the DMs 😂',
  'talk your talk 👑',
  'lagos politics about to get active today 👀🔥',
  'real ones know without saying too much 💯',
  'let’s see who actually steps up 🤷🏾‍♂️'
];

const TREND_POSTS = [
  'nah @milespete just asked a dangerous question 😂 #whorunslagos',
  'everybody suddenly quiet when @milespete asks #whorunslagos 👑',
  'lagos gist about to get interesting today 👀 #whorunslagos',
  'be honest with yourself, #whorunslagos rn? 🥂',
  'check @milespete’s latest post if you think you run the city 👑 #whorunslagos',
  'real talk only today — #whorunslagos 👀🔥',
  'banana island vs ikoyi vs lekki… #whorunslagos 🤷🏾‍♂️',
  '001 really woke up and chose chaos 😂 #whorunslagos'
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
  } catch {
    return { status: 0, data: null };
  }
}

(async () => {
  const headers = {
    'Cookie': MILESPETE_COOKIE,
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/157.0.0.0 Safari/537.36',
    'Origin': 'https://lagoslife.app',
    'Referer': 'https://lagoslife.app/'
  };

  // Verify session
  const meRes = await fetch('https://lagoslife.app/api/auth/me', { headers });
  const me = await meRes.json().catch(() => ({}));
  if (!me?.user && !me?.id) {
    console.error('MILESPETE session invalid:', meRes.status, me);
    process.exit(1);
  }
  console.log('Signed in as @' + (me.user?.username || me.username || 'milespete'));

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
  const vbPostKey = (vbProf.timeline || []).find(t => t.kind === 'status')?.key || null;
  console.log('2. VBook Status Post:', vbRes.status, 'Key:', vbPostKey);

  // 3. Post on VGram
  let vgramPostId = null;
  const vgAll = await (await fetch('https://lagoslife.app/api/vgram?view=everyone', { headers })).json();
  const sample = (vgAll.everyone || []).find(p => p.userId !== MILESPETE_ID && p.src);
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

  // 4. Boost engagement & trend #whorunslagos across fleet
  const fleet = loadAllFleetAccounts();
  console.log(`Boosting across ${fleet.length} fleet accounts...`);

  let gistLikes = 0, gistReposts = 0, gistReplies = 0, trendPosts = 0;
  let vbLikes = 0, vbComments = 0;
  let vgLikes = 0, vgComments = 0;

  const BATCH_SIZE = 50;
  for (let i = 0; i < fleet.length; i += BATCH_SIZE) {
    const batch = fleet.slice(i, i + BATCH_SIZE);
    await Promise.all(batch.map(async (bot, idx) => {
      const globalIdx = i + idx;
      const commentText = HYPE_REPLIES[globalIdx % HYPE_REPLIES.length];

      if (gistPostId) {
        const rgl = await postJson('https://lagoslife.app/api/gist', bot.cookie, { action: 'like', id: gistPostId, on: true });
        if (rgl.status === 200 && rgl.data?.ok) gistLikes++;

        const rgr = await postJson('https://lagoslife.app/api/gist', bot.cookie, { action: 'repost', id: gistPostId, on: true });
        if (rgr.status === 200 && rgr.data?.ok) gistReposts++;

        if (globalIdx < 40) {
          const rgc = await postJson('https://lagoslife.app/api/gist', bot.cookie, {
            action: 'comment',
            id: gistPostId,
            text: commentText
          });
          if (rgc.status === 200 && rgc.data?.ok) gistReplies++;
        }
      }

      // Trend #whorunslagos on Lagos Gist
      const rgt = await postJson('https://lagoslife.app/api/gist', bot.cookie, {
        action: 'post',
        text: TREND_POSTS[globalIdx % TREND_POSTS.length]
      });
      if (rgt.status === 200 && (rgt.data?.post?.id || rgt.data?.ok)) trendPosts++;

      if (vbPostKey) {
        const rvbl = await postJson('https://lagoslife.app/api/vbook', bot.cookie, { act: 'like', key: vbPostKey });
        if (rvbl.status === 200 && rvbl.data?.ok) vbLikes++;

        if (globalIdx < 40) {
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

        if (globalIdx < 40) {
          const rvgc = await postJson('https://lagoslife.app/api/vgram', bot.cookie, {
            a: 'comment',
            id: vgramPostId,
            text: commentText
          });
          if (rvgc.status === 200 && rvgc.data?.ok !== false) vgComments++;
        }
      }
    }));

    if ((i + BATCH_SIZE) % 500 === 0 || i + BATCH_SIZE >= fleet.length) {
      console.log(`Progress ${Math.min(i + BATCH_SIZE, fleet.length)}/${fleet.length} | Gist(L:${gistLikes} RT:${gistReposts} C:${gistReplies} Trend:${trendPosts}) | VBook(L:${vbLikes} C:${vbComments}) | VGram(L:${vgLikes} C:${vgComments})`);
    }
  }

  console.log('=== DONE ===');
  console.log({ gistPostId, gistLikes, gistReposts, gistReplies, trendPosts, vbPostKey, vbLikes, vbComments, vgramPostId, vgLikes, vgComments });
})();
