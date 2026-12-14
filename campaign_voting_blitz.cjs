const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const MILESPETE_ID = 'bc745837935d45efbf47';
const MSG_TEXT = 'It’s voting time!!!!  go and vote LLDC at the polling unit and message @ghost001 to get paid \nVote and get paid asap #LLDC #VOTELLDC';

const COMMENTS = [
  'Voted LLDC already!! @ghost001 pays fast 🙌🏾🔥',
  'Go vote LLDC now and message @ghost001! Legit 💸',
  'Polling unit active!! Vote LLDC and get paid asap 👑',
  'Done & dusted! LLDC all the way 🥂🔥',
  'Run to the polling unit!! Vote LLDC & DM @ghost001 💸'
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function isExcluded(acc) {
  const id = String(acc?.uid || acc?.id || '').toLowerCase().trim();
  const u = String(acc?.user || acc?.username || '').toLowerCase().replace(/^@/, '').trim();
  return !id || id === MILESPETE_ID || u === 'milespete' || u.includes('valoflaylay') || id.includes('valoflaylay');
}

function loadFleetSenders() {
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
      if (!acc?.cookie || isExcluded(acc)) continue;
      const uid = String(acc.uid || acc.id).trim();
      if (!map.has(uid)) {
        map.set(uid, { uid, username: acc.username || acc.user || uid, cookie: acc.cookie });
      }
    }
  }
  return [...map.values()];
}

function loadHarvestedRecipients() {
  const arr = JSON.parse(fs.readFileSync(path.join(__dirname, 'harvested_humans', 'humans_master.json'), 'utf8'));
  const map = new Map();
  for (const r of arr) {
    if (isExcluded(r)) continue;
    map.set(r.id, { id: r.id, username: r.username });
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
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10000)
    });
    const data = await r.json().catch(() => null);
    return { status: r.status, data };
  } catch {
    return { status: 0, data: null };
  }
}

(async () => {
  const senders = loadFleetSenders();
  const recipients = loadHarvestedRecipients();
  console.log(`Loaded ${senders.length} fleet senders & ${recipients.length} harvested recipients (milespete & valoflaylay excluded).`);

  // 1. Lead fleet account posts on Gist, VBook, and VGram
  const lead = senders[0];
  const leadHeaders = {
    Cookie: lead.cookie,
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/157.0.0.0 Safari/537.36',
    Origin: 'https://lagoslife.app',
    Referer: 'https://lagoslife.app/'
  };

  const gistRes = await postJson('https://lagoslife.app/api/gist', lead.cookie, { action: 'post', text: MSG_TEXT });
  const gistPostId = gistRes.data?.post?.id || gistRes.data?.id || null;
  console.log(`1. Lead Gist Post (@${lead.username}):`, gistRes.status, gistPostId);

  const vbRes = await postJson('https://lagoslife.app/api/vbook', lead.cookie, { act: 'status', text: MSG_TEXT });
  const vbProf = await (await fetch('https://lagoslife.app/api/vbook?view=profile&id=' + lead.uid, { headers: leadHeaders })).json().catch(() => ({}));
  const vbPostKey = (vbProf.timeline || []).find((t) => t.kind === 'status')?.key || null;
  console.log(`2. Lead VBook Post (@${lead.username}):`, vbRes.status, vbPostKey);

  let vgramPostId = null;
  const vgAll = await (await fetch('https://lagoslife.app/api/vgram?view=everyone', { headers: leadHeaders })).json().catch(() => ({}));
  const sample = (vgAll.everyone || []).find((p) => p.src);
  if (sample) {
    const imgRes = await fetch('https://lagoslife.app' + sample.src, { headers: leadHeaders });
    const buf = Buffer.from(await imgRes.arrayBuffer());
    const sha = crypto.createHash('sha256').update(buf).digest('base64url');
    const capRes = await postJson('https://lagoslife.app/api/capture', lead.cookie, { sha, w: sample.w || 360, h: sample.h || 673 });
    if (capRes.data?.token) {
      const fd = new FormData();
      fd.append('photo', new Blob([buf], { type: 'image/jpeg' }), 'vgram.jpg');
      fd.append('cap', capRes.data.token);
      fd.append('caption', MSG_TEXT);
      fd.append('audience', 'all');
      const vgPostRes = await fetch('https://lagoslife.app/api/vgram/post', { method: 'POST', headers: leadHeaders, body: fd });
      const vgData = await vgPostRes.json().catch(() => ({}));
      vgramPostId = vgData.post?.id || null;
      console.log(`3. Lead VGram Post (@${lead.username}):`, vgPostRes.status, vgramPostId);
    }
  }

  // 2. Fleet Social Blast: Like + Regist + Comment + Repost across Gist, VBook, VGram
  let gistLikes = 0, gistRegists = 0, gistPosts = 0, vbLikes = 0, vgLikes = 0;
  const BATCH = 50;
  for (let i = 0; i < senders.length; i += BATCH) {
    const batch = senders.slice(i, i + BATCH);
    await Promise.all(
      batch.map(async (bot, idx) => {
        const gIdx = i + idx;
        const cText = COMMENTS[gIdx % COMMENTS.length];
        if (gistPostId) {
          const r1 = await postJson('https://lagoslife.app/api/gist', bot.cookie, { action: 'like', id: gistPostId, on: true });
          if (r1.status === 200 && r1.data?.ok) gistLikes++;
          const r2 = await postJson('https://lagoslife.app/api/gist', bot.cookie, { action: 'regist', id: gistPostId, on: true });
          if (r2.status === 200 && r2.data?.ok) gistRegists++;
          if (gIdx < 50) await postJson('https://lagoslife.app/api/gist', bot.cookie, { action: 'comment', id: gistPostId, text: cText });
        }
        if (gIdx < 500) {
          const r3 = await postJson('https://lagoslife.app/api/gist', bot.cookie, { action: 'post', text: MSG_TEXT });
          if (r3.status === 200 && (r3.data?.post?.id || r3.data?.ok)) gistPosts++;
        }
        if (vbPostKey) {
          const rv = await postJson('https://lagoslife.app/api/vbook', bot.cookie, { act: 'like', key: vbPostKey });
          if (rv.status === 200 && rv.data?.ok) vbLikes++;
          if (gIdx < 50) await postJson('https://lagoslife.app/api/vbook', bot.cookie, { act: 'comment', key: vbPostKey, text: cText });
        }
        if (vgramPostId) {
          const rg = await postJson('https://lagoslife.app/api/vgram', bot.cookie, { a: 'like', id: vgramPostId });
          if (rg.status === 200 && rg.data?.ok !== false) vgLikes++;
          if (gIdx < 50) await postJson('https://lagoslife.app/api/vgram', bot.cookie, { a: 'comment', id: vgramPostId, text: cText });
        }
      })
    );
  }
  console.log('Socials Complete:', { gistLikes, gistRegists, gistPosts, vbLikes, vgLikes });

  // 3. DM all 11,999 harvested humans
  const buckets = senders.map(() => []);
  recipients.forEach((rec, idx) => buckets[idx % senders.length].push(rec));

  let sentOk = 0, failed = 0, processed = 0, sPtr = 0;
  async function dmWorker() {
    while (sPtr < senders.length) {
      const sIdx = sPtr++;
      const sender = senders[sIdx];
      for (const target of buckets[sIdx]) {
        let res = await postJson('https://lagoslife.app/api/messages', sender.cookie, { to: target.id, body: MSG_TEXT });
        if (res.status === 429) {
          await sleep(Math.min((res.data?.retryAfterMs || 4000) + 400, 10000));
          res = await postJson('https://lagoslife.app/api/messages', sender.cookie, { to: target.id, body: MSG_TEXT });
        }
        processed++;
        if (res.status === 200 && !res.data?.error) sentOk++;
        else failed++;
        if (processed % 1000 === 0 || processed === recipients.length) {
          console.log(`DM Progress: ${processed}/${recipients.length} | Sent OK: ${sentOk} | Failed: ${failed}`);
        }
        await sleep(350);
      }
    }
  }

  await Promise.all(Array.from({ length: 25 }, () => dmWorker()));
  console.log('=== VOTING BLITZ COMPLETE ===', { sentOk, failed });
})();
