import fs from 'node:fs';

const SENDERS_FILE = './data/all_82_campaign_senders.json';
const MEGA_FILE = './mega_contacts_list.json';
const STATE_FILE = './balances_split4_clean.json';
const LOG_FILE = './pipeline_split4_citizens_partB.log';
const KVNGDRE_UID = '1ab3a45045544574afe8';

function log(msg) {
  const line = `[${new Date().toLocaleTimeString()}] [SPLIT-4:CITIZENS-B] ${msg}`;
  console.log(line);
  try { fs.appendFileSync(LOG_FILE, line + '\n'); } catch {}
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const TEMPLATES = [
  (name) =>
`🗳️ GOVERNORSHIP VOTING IS OPEN NOW, ${name}! 🎗️👑
MR_ACE (@bigola2823) & LLDC HQ here — polls are live and LLDC is currently #1 in Port Harcourt & #1 in Abuja, and surging in Lagos!

📍 HOW TO VOTE IN ALL 3 CITIES (15 seconds):
Open Phone ➔ Lagos Government ➔ Parties ➔ LLDC (scroll down on the ballot to vote all 3!):
1️⃣ Lagos Governor: @ghost001 (LLDC) 🏛️
2️⃣ Port Harcourt Governor: @yoursuperdaad (LLDC — #1 Place!) 🏛️
3️⃣ Abuja Governor: @ricchrex (LLDC — #1 Place!) 🏛️

🎁 VIP SUPPORTER GIFT:
Reply 'DONE' to @bigola2823 right after voting in all 3 cities, or 'WORKING' if you rally 5 friends to vote LLDC! 🎗️🔥`,

  (name) =>
`Yo ${name}! 👑 Voting has started! Make sure your vote counts in ALL 3 GOVERNORSHIP RACES for LLDC:

📍 Go to: Phone ➔ Lagos Government ➔ Parties ➔ LLDC
✅ Lagos: @ghost001
✅ Port Harcourt: @yoursuperdaad (#1!)
✅ Abuja: @ricchrex (#1!)
(Scroll down on the voting page so you don't miss Port Harcourt and Abuja!)

🎁 Message @bigola2823 'DONE' immediately after voting in all 3 cities (or 'WORKING' when you rally your friends to vote LLDC) for your VIP supporter package! 🎗️🔥`
];

async function sendMessage(cookie, toUid, body) {
  try {
    const res = await fetch('https://lagoslife.app/api/messages', {
      method: 'POST',
      headers: {
        cookie,
        'content-type': 'application/json',
        accept: 'application/json',
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      },
      body: JSON.stringify({ to: toUid, body })
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, ok: res.ok, data };
  } catch {
    return { status: 0, ok: false, data: {} };
  }
}

async function main() {
  const allSenders = JSON.parse(fs.readFileSync(SENDERS_FILE, 'utf8')).filter(
    (s) => s.uid !== KVNGDRE_UID && s.user?.toLowerCase() !== 'kvngdre'
  );
  // Interleaved Slice 4 (i % 4 === 3)
  const myWorkers = allSenders.filter((_, i) => i % 4 === 3);
  const excludedUids = new Set(allSenders.map((s) => s.uid).filter(Boolean));
  excludedUids.add(KVNGDRE_UID);

  let sentUids = new Set();
  let totalSent = 0;
  if (fs.existsSync(STATE_FILE)) {
    try {
      const st = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
      sentUids = new Set(st.sentUids || []);
      totalSent = st.totalSent || 0;
    } catch {}
  }

  const save = () => {
    fs.writeFileSync(
      STATE_FILE,
      JSON.stringify({ updatedAt: new Date().toISOString(), totalSent, sentUids: Array.from(sentUids) }, null, 2)
    );
  };

  log(`🚀 Launched with ${myWorkers.length} interleaved accounts (Split 4: @${myWorkers.slice(0, 5).map(w => w.user).join(', @')}...)`);

  const mega = JSON.parse(fs.readFileSync(MEGA_FILE, 'utf8'));
  const sorted = [...mega].sort((a, b) => Number(Boolean(b.online || b.username)) - Number(Boolean(a.online || a.username)));
  const half = Math.ceil(sorted.length / 2);
  const partB = sorted.slice(half);

  const queue = [];
  for (const p of partB) {
    const uid = p.id || p.uid || p.userId;
    if (uid && !excludedUids.has(uid) && !sentUids.has(uid)) {
      queue.push({ uid, username: p.username || p.name || 'Lagosian', source: p.source || 'citizen_partB' });
    }
  }

  log(`🎯 Loaded ${queue.length} Citizen Targets (Part B)...`);

  await Promise.all(
    myWorkers.map(async (worker, wIdx) => {
      await sleep(wIdx * 200);
      while (queue.length > 0) {
        const t = queue.shift();
        if (!t || sentUids.has(t.uid)) continue;
        if (worker.uid && worker.uid === t.uid) continue;

        const msg = TEMPLATES[totalSent % TEMPLATES.length](`@${t.username}`);
        const res = await sendMessage(worker.cookie, t.uid, msg);

        if (res.ok || res.status === 200) {
          sentUids.add(t.uid);
          totalSent++;
          log(`✅ [@${worker.user} ➔ @${t.username}] (${t.source}) Delivered! (Total: ${totalSent} | Remaining: ${queue.length})`);
          save();
          await sleep(1800);
        } else if (res.status === 403 && String(res.data?.error || '').includes('until')) {
          queue.unshift(t);
          await sleep(60000);
        } else if (res.status === 429) {
          queue.unshift(t);
          await sleep(5000);
        } else {
          sentUids.add(t.uid);
          await sleep(500);
        }
      }
    })
  );

  save();
  log(`🎉 Split 4 Complete! Total Part B Citizens Texted: ${totalSent}`);
}

main().catch(console.error);
