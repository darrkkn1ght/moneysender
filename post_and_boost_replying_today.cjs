const fs = require('fs');
const crypto = require('crypto');

const MILESPETE_ID = 'bc745837935d45efbf47';
const MILESPETE_COOKIE = 'll_dev=2l08616a3s395t0d; ll_vid=102f439367af4102b904; ll_session=5f9b10ad4378b89d9e23ca49481ebc7e271c9e90674fbce2e671de35b2168a6c; ll_pass=eyJpIjoiYmM3NDU4Mzc5MzVkNDVlZmJmNDciLCJ1IjoibWlsZXNwZXRlIiwibiI6Ik1pbGVzIFBldGVyIiwidCI6IndPSXBFME9JR0ZRcTZ0a3AiLCJlIjoxNzk0NDkyMjU4MjA4fQ.vM5LVmRBYmZgZpVD7Ls4qSiCq1IT6FAI1NuhMl018gM';

const POST_TEXT = "Clearing out my inbox today! If you sent me a DM and haven't heard back yet, check your messages — I'm replying to all unread messages today! 💬👑✈️ #ReplyDayWithMilesPete #001OfLagos #milespete001";

const HYPE_REPLIES = [
  'Check my DM boss!! 001 finally clearing inbox 😭👑',
  'Just sent mine!! Waiting on that #ReplyDayWithMilesPete reply 💬🔥',
  '001 of Lagos is really for the people! Check your requests 👑✈️',
  'Manifesting a Miles Pete reply today 🙏🏾💎',
  'Realest boss in Lagos! Replying everybody today 🔥👑',
  'Sent you a message days ago 001, hope you see it today! 💬🙌🏾',
  'Lagos finest Chief Pilot!! #ReplyDayWithMilesPete ✈️👑',
  'Running to my DMs right now 😂🔥 #001OfLagos',
  'Nobody shows love like Miles Pete 💯👑',
  'Waiting patiently for my reply 001 🫡💬'
];

const TREND_POSTS = [
  'Miles Pete really clearing every unread DM today! Check your inbox 🔥💬 #ReplyDayWithMilesPete #001OfLagos',
  'Drop a message for @milespete right now, 001 is replying to unread messages all day 👑✈️ #ReplyDayWithMilesPete',
  'Inbox takeover!! #ReplyDayWithMilesPete #milespete001',
  'Everyone rushing to DM the Chief Pilot today 😂✈️ #ReplyDayWithMilesPete #001OfLagos'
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

function loadAdminOnlyAccounts() {
  const clientSet = new Set();
  if (fs.existsSync('data/gist_client_1000.json')) {
    const client = JSON.parse(fs.readFileSync('data/gist_client_1000.json', 'utf8'));
    for (const c of client) clientSet.add(c.uid || c.id);
  }
  return loadAllFleetAccounts().filter(a => !clientSet.has(a.uid));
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

  // 0. Check @milespete unread messages
  const msgRes = await (await fetch('https://lagoslife.app/api/messages', { headers })).json().catch(() => ({}));
  const chats = msgRes.chats || msgRes.threads || msgRes.list || (Array.isArray(msgRes) ? msgRes : []);
  const unreadChats = chats.filter(c => (c.unread && c.unread > 0) || (c.last && c.last.mine === false));
  console.log(`=== @milespete INBOX: ${chats.length} total threads | ${unreadChats.length} unread/awaiting reply ===`);
  for (const c of unreadChats.slice(0, 30)) {
    console.log(`  - @${c.username} (${c.id}) | unread=${c.unread} | last="${c.last?.body || ''}"`);
  }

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

  // 4. Boost all 3 posts across all 2,003 accounts + trend #ReplyDayWithMilesPete using admin-only accounts
  const fleet = loadAllFleetAccounts();
  const adminUids = new Set(loadAdminOnlyAccounts().map(a => a.uid));
  console.log(`Boosting across ${fleet.length} total accounts (${adminUids.size} admin-only for Gist hashtag trend)...`);

  let gistLikes = 0, gistComments = 0, gistTrendPosts = 0;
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

        if (globalIdx < 50) {
          const rgc = await postJson('https://lagoslife.app/api/gist', bot.cookie, { action: 'comment', id: gistPostId, text: commentText });
          if (rgc.status === 200 && rgc.data?.ok) gistComments++;
        }
      }

      // Admin-only accounts post #ReplyDayWithMilesPete so it hits #1 trending cleanly
      if (adminUids.has(bot.uid)) {
        const rgt = await postJson('https://lagoslife.app/api/gist', bot.cookie, {
          action: 'post',
          text: TREND_POSTS[globalIdx % TREND_POSTS.length]
        });
        if (rgt.status === 200 && rgt.data?.ok) gistTrendPosts++;
      }

      if (vbPostKey) {
        const rvbl = await postJson('https://lagoslife.app/api/vbook', bot.cookie, { act: 'like', key: vbPostKey });
        if (rvbl.status === 200 && rvbl.data?.ok) vbLikes++;

        if (globalIdx < 50) {
          const rvbc = await postJson('https://lagoslife.app/api/vbook', bot.cookie, { act: 'comment', key: vbPostKey, text: commentText });
          if (rvbc.status === 200 && rvbc.data?.ok) vbComments++;
        }
      }

      if (vgramPostId) {
        const rvgl = await postJson('https://lagoslife.app/api/vgram', bot.cookie, { a: 'like', id: vgramPostId });
        if (rvgl.status === 200 && rvgl.data?.ok !== false) vgLikes++;

        if (globalIdx < 50) {
          const rvgc = await postJson('https://lagoslife.app/api/vgram', bot.cookie, { a: 'comment', id: vgramPostId, text: commentText });
          if (rvgc.status === 200 && rvgc.data?.ok !== false) vgComments++;
        }
      }
    }));

    if ((i + BATCH_SIZE) % 500 === 0 || i + BATCH_SIZE >= fleet.length) {
      console.log(`Progress ${Math.min(i + BATCH_SIZE, fleet.length)}/${fleet.length} | Gist(L:${gistLikes} C:${gistComments} TrendPosts:${gistTrendPosts}) | VBook(L:${vbLikes} C:${vbComments}) | VGram(L:${vgLikes} C:${vgComments})`);
    }
  }

  console.log('=== COMPLETE ===');
  console.log({ gistPostId, gistLikes, gistComments, gistTrendPosts, vbPostKey, vbLikes, vbComments, vgramPostId, vgLikes, vgComments });
})();

