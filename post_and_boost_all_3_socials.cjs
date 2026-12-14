const fs = require('fs');
const crypto = require('crypto');

const MILESPETE_ID = 'bc745837935d45efbf47';
const MILESPETE_COOKIE = 'll_dev=2l08616a3s395t0d; ll_vid=102f439367af4102b904; ll_session=5f9b10ad4378b89d9e23ca49481ebc7e271c9e90674fbce2e671de35b2168a6c; ll_pass=eyJpIjoiYmM3NDU4Mzc5MzVkNDVlZmJmNDciLCJ1IjoibWlsZXNwZXRlIiwibiI6Ik1pbGVzIFBldGVyIiwidCI6IndPSXBFME9JR0ZRcTZ0a3AiLCJlIjoxNzk0NDkyMjU4MjA4fQ.vM5LVmRBYmZgZpVD7Ls4qSiCq1IT6FAI1NuhMl018gM';

const GIST_TEXT = 'I will be back soon in the fullness of my power! Bear with me in these broke moments of mine — giveaways will resume very soon. Follow up to stay updated! 👑✈️ #milespetewillreturn #milespete001 #001oflagos';
const VGRAM_CAPTION = 'I will be back soon in the fullness of my power! Please bear with me in these broke moments of mine — giveaways will resume very soon. Follow up to stay updated! 👑✈️ #milespetewillreturn #milespete001 #001oflagos';

const HYPE_REPLIES = [
  'We dey with you 001! Comeback go loud 👑🔥',
  'Standing solid with Miles Pete! Waiting for the return 🙌🏾👑',
  'Minor setback for a major comeback! 001 of Lagos forever 💯✈️',
  'Real ones dey wait for you boss! Full power loading 🔥👑',
  'King of giveaways! Take your time 001, we dey your back 🫡💎',
  'When Miles Pete returns the whole Lagos go shake! 👑🔥',
  'Locked in and following up! 001 of Lagos ✈️💯',
  'Nothing fit shake the 001! Waiting on the full power return 🙌🏾🔥',
  'Lagos isn’t the same without your giveaways! We dey wait 👑✨',
  'Forever our 001! The comeback will be historic 🔥👑'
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
  const headers = {
    'Cookie': MILESPETE_COOKIE,
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/157.0.0.0 Safari/537.36',
    'Origin': 'https://lagoslife.app',
    'Referer': 'https://lagoslife.app/'
  };

  // 1. Post on Lagos Gist (uses `text` field)
  const gistRes = await postJson('https://lagoslife.app/api/gist', MILESPETE_COOKIE, {
    action: 'post',
    text: GIST_TEXT
  });
  const gistPostId = gistRes.data?.post?.id || gistRes.data?.id || null;
  console.log('1. Lagos Gist Post:', gistRes.status, 'ID:', gistPostId);

  // 2. VBook Status Key (already posted s:79d368d3f8784757ae89)
  const vbPostKey = 's:79d368d3f8784757ae89';
  console.log('2. VBook Post Key:', vbPostKey);

  // 3. Post on VGram using a fresh image from everyone feed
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
      fd.append('caption', VGRAM_CAPTION);
      fd.append('audience', 'all');
      const vgPostRes = await fetch('https://lagoslife.app/api/vgram/post', {
        method: 'POST',
        headers,
        body: fd
      });
      const vgData = await vgPostRes.json().catch(() => ({}));
      vgramPostId = vgData.post?.id || null;
      console.log('3. VGram Post:', vgPostRes.status, 'ID:', vgramPostId, JSON.stringify(vgData));
    }
  }

  // 4. Boost all 3 across the 2,003 fleet accounts
  const fleet = loadAllFleetAccounts();
  console.log(`Boosting all 3 posts across ${fleet.length} fleet accounts...`);

  let gistLikes = 0, gistReposts = 0, gistReplies = 0;
  let vbLikes = 0, vbComments = 0;
  let vgLikes = 0, vgComments = 0;

  const BATCH_SIZE = 50;
  for (let i = 0; i < fleet.length; i += BATCH_SIZE) {
    const batch = fleet.slice(i, i + BATCH_SIZE);
    await Promise.all(batch.map(async (bot, idx) => {
      const globalIdx = i + idx;
      const commentText = HYPE_REPLIES[globalIdx % HYPE_REPLIES.length];

      // A) Lagos Gist Like + Repost + Comment (first 50 comment)
      if (gistPostId) {
        const rgl = await postJson('https://lagoslife.app/api/gist', bot.cookie, { action: 'like', id: gistPostId, on: true });
        if (rgl.status === 200 && rgl.data?.ok) gistLikes++;

        const rgr = await postJson('https://lagoslife.app/api/gist', bot.cookie, { action: 'repost', id: gistPostId, on: true });
        if (rgr.status === 200 && rgl.data?.ok) gistReposts++;

        if (globalIdx < 50) {
          const rgc = await postJson('https://lagoslife.app/api/gist', bot.cookie, {
            action: 'comment',
            id: gistPostId,
            text: commentText
          });
          if (rgc.status === 200 && rgc.data?.ok) gistReplies++;
        }
      }

      // B) VBook Like + Comment (first 50 comment)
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

      // C) VGram Like + Comment (first 50 comment)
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
    }));

    if ((i + BATCH_SIZE) % 250 === 0 || i + BATCH_SIZE >= fleet.length) {
      console.log(`Progress ${Math.min(i + BATCH_SIZE, fleet.length)}/${fleet.length} | Gist(L:${gistLikes} RT:${gistReposts} C:${gistReplies}) | VBook(L:${vbLikes} C:${vbComments}) | VGram(L:${vgLikes} C:${vgComments})`);
    }
  }

  console.log('=== ALL 3 SOCIALS BOOST COMPLETE ===');
  console.log({ gistPostId, gistLikes, gistReposts, gistReplies, vbPostKey, vbLikes, vbComments, vgramPostId, vgLikes, vgComments });
})();
