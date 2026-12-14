const fs = require('fs');
const path = require('path');

const EVENT_CODE = 'dskjbh7h';
const MILESPETE_ID = 'bc745837935d45efbf47';
const MILESPETE_COOKIE = 'll_hop=1; ll_dev=2l08616a3s395t0d; ll_vid=db257a1301da46278b41; ll_session=f0d51e9534ceb11bd00b2fbfbbdf733eed701be9f784599db680e3cbaee0d1aa; ll_pass=eyJpIjoiYmM3NDU4Mzc5MzVkNDVlZmJmNDciLCJ1IjoibWlsZXNwZXRlIiwibiI6Ik1pbGVzIFBldGVyIiwidCI6ImtKTk9DQnF2RXdsTXZvQUEiLCJlIjoxNzk1NDM2MTE0MTkzfQ.0rsuKLtkeg3KXoqw1GWEGpeTy-VPDErVtylhIVfm4xE';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const PARTY_CHATS = [
  "Happy Birthday @milespete!! Banana Island lit tonight 🎂🥂",
  "More life 001!! Everything top tier in here 🔥🍾",
  "Happy birthday boss! Cake & champagne flowing 🎂✨",
  "Pull up to Milespete's Birthday!! Vibe is 10/10 👑🎉",
  "HBD legend!! Wishing you endless wins 🥂💎"
];

function load20FleetAccounts() {
  const files = [
    'data/accounts_87_108_sessions.json',
    'data/accounts_109_208_sessions.json',
    'data/accounts_209_708_sessions.json'
  ];
  const out = [];
  const seen = new Set();
  for (const f of files) {
    if (!fs.existsSync(f)) continue;
    const arr = JSON.parse(fs.readFileSync(f, 'utf8'));
    for (const a of arr) {
      const uid = a.uid || a.id;
      if (!uid || uid === MILESPETE_ID || !a.cookie || seen.has(uid)) continue;
      seen.add(uid);
      out.push({ uid, username: a.username || a.user || uid, cookie: a.cookie });
      if (out.length >= 20) return out;
    }
  }
  return out;
}

function loadRealHumans() {
  const arr = JSON.parse(fs.readFileSync(path.join(__dirname, 'harvested_humans', 'humans_master.json'), 'utf8'));
  return arr
    .filter((p) => {
      const u = String(p.username || '').toLowerCase();
      const id = String(p.id || '').toLowerCase();
      return id && id !== MILESPETE_ID && !u.includes('valoflaylay') && !id.includes('valoflaylay');
    })
    .map((p) => p.id);
}

(async () => {
  // 1. Send ONLY 20 fleet accounts to RSVP + enter/chat if house is open
  const fleet20 = load20FleetAccounts();
  let rsvpOk = 0, enteredOk = 0, chattedOk = 0;

  await Promise.all(
    fleet20.map(async (bot, idx) => {
      try {
        const r = await fetch('https://lagoslife.app/api/events', {
          method: 'POST',
          headers: {
            cookie: bot.cookie,
            'content-type': 'application/json',
            accept: 'application/json',
            origin: 'https://lagoslife.app',
            referer: 'https://lagoslife.app/'
          },
          body: JSON.stringify({ action: 'rsvp', code: EVENT_CODE, going: true }),
          signal: AbortSignal.timeout(8000)
        });
        if (r.ok) rsvpOk++;
      } catch {}

      try {
        let hRes = await fetch(`https://lagoslife.app/api/homes/${MILESPETE_ID}`, {
          headers: { cookie: bot.cookie, accept: 'application/json', 'user-agent': 'Mozilla/5.0' },
          signal: AbortSignal.timeout(5000)
        });
        if (hRes.status === 403) {
          await fetch(`https://lagoslife.app/api/homes/${MILESPETE_ID}/knock`, {
            method: 'POST',
            headers: { cookie: bot.cookie, 'user-agent': 'Mozilla/5.0' }
          });
          await fetch('https://lagoslife.app/api/knock', {
            method: 'POST',
            headers: { cookie: MILESPETE_COOKIE, 'content-type': 'application/json' },
            body: JSON.stringify({ guestId: bot.uid, ok: true })
          });
          hRes = await fetch(`https://lagoslife.app/api/homes/${MILESPETE_ID}`, {
            headers: { cookie: bot.cookie, accept: 'application/json', 'user-agent': 'Mozilla/5.0' },
            signal: AbortSignal.timeout(5000)
          });
        }
        if (hRes.ok) {
          enteredOk++;
          const chatRes = await fetch('https://lagoslife.app/api/room', {
            method: 'POST',
            headers: { cookie: bot.cookie, 'content-type': 'application/json' },
            body: JSON.stringify({ host: MILESPETE_ID, text: PARTY_CHATS[idx % PARTY_CHATS.length] })
          });
          if (chatRes.ok) chattedOk++;
        }
      } catch {}
    })
  );
  console.log(`20-Fleet Boost: RSVP=${rsvpOk}/20 | Entered=${enteredOk}/20 | Chatted=${chattedOk}/20`);

  // 2. Mass invite harvested real humans (batches of 30)
  const humans = loadRealHumans();
  console.log(`Mass inviting ${humans.length} real humans to event ${EVENT_CODE}...`);

  let invitedCount = 0;
  let batchesOk = 0;
  let batchesFail = 0;

  for (let i = 0; i < humans.length; i += 30) {
    const chunk = humans.slice(i, i + 30);
    try {
      let res = await fetch('https://lagoslife.app/api/events', {
        method: 'POST',
        headers: {
          cookie: MILESPETE_COOKIE,
          'content-type': 'application/json',
          accept: 'application/json',
          origin: 'https://lagoslife.app',
          referer: 'https://lagoslife.app/'
        },
        body: JSON.stringify({ action: 'invite', code: EVENT_CODE, to: chunk }),
        signal: AbortSignal.timeout(10000)
      });
      if (res.status === 429) {
        await sleep(3000);
        res = await fetch('https://lagoslife.app/api/events', {
          method: 'POST',
          headers: {
            cookie: MILESPETE_COOKIE,
            'content-type': 'application/json',
            accept: 'application/json',
            origin: 'https://lagoslife.app',
            referer: 'https://lagoslife.app/'
          },
          body: JSON.stringify({ action: 'invite', code: EVENT_CODE, to: chunk }),
          signal: AbortSignal.timeout(10000)
        });
      }
      if (res.ok) {
        batchesOk++;
        invitedCount += chunk.length;
      } else {
        batchesFail++;
        const errTxt = await res.text().catch(() => '');
        if (batchesFail <= 3) console.log('Invite batch error:', res.status, errTxt.slice(0, 150));
        if (res.status === 400 && errTxt.toLowerCase().includes('limit')) break;
      }
    } catch {
      batchesFail++;
    }
    if ((i + 30) % 1500 === 0 || i + 30 >= humans.length) {
      console.log(`Invite Progress: ${Math.min(i + 30, humans.length)}/${humans.length} | Invited: ${invitedCount} | Batches OK: ${batchesOk} | Fail: ${batchesFail}`);
    }
    await sleep(150);
  }

  console.log('=== BIRTHDAY PARTY INVITE & 20-FLEET BOOST COMPLETE ===');
  console.log({ eventCode: EVENT_CODE, rsvpOk, enteredOk, chattedOk, invitedCount, batchesOk, batchesFail });
})();
