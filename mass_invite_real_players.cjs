const fs = require('fs');

async function main() {
  const accs = JSON.parse(fs.readFileSync('data/accounts.json', 'utf8'));
  const miles = accs.find(a => a.user === 'milespete');
  const fleetSenders = accs.filter(a => a.user !== 'milespete' && a.cookie).slice(0, 50);

  const fleetUids = new Set(accs.map(a => (a.uid || a.id || '').toLowerCase()).filter(Boolean));
  const fleetUsers = new Set(accs.map(a => (a.user || '').toLowerCase()).filter(Boolean));

  const EVENT_CODE = 'wutcxhc6';
  const GIST_POST_ID = 'c540e666b15e414fa679';

  console.log('🚀 Phase 1: Gathering real active players...');
  const resPlayers = await fetch('https://lagoslife.app/api/players?online=1', {
    headers: { cookie: miles.cookie, 'user-agent': 'Mozilla/5.0' }
  });
  const dataPlayers = await resPlayers.json().catch(() => ({}));
  const rawPlayers = dataPlayers.players || [];

  // Filter out valoflaylay and fleet accounts
  const realPlayers = rawPlayers.filter(p => {
    const uname = (p.username || '').toLowerCase();
    const uid = (p.id || '').toLowerCase();
    if (uname === 'valoflaylay' || uid === 'valoflaylay') return false;
    if (fleetUsers.has(uname) || fleetUids.has(uid)) return false;
    return true;
  });

  console.log(`Found ${realPlayers.length} real active players (Valoflaylay & Fleet strictly excluded).`);

  // Phase 2: Send DMs from fleet senders to real players
  console.log('\n📩 Phase 2: Dispatching VIP DMs with event invite card...');
  const DM_TEMPLATES = [
    `VIP Invite: Miles Pete is hosting the Unwind Party at his Banana Island penthouse tonight at 10 PM! 🥂🌴 RSVP here: [[event:${EVENT_CODE}]]`,
    `You're on the VIP list for tonight's Banana Island Unwind with @milespete! 🍾✨ Tap to lock in your spot: [[event:${EVENT_CODE}]]`,
    `We outside tonight! Unwind party at Miles Pete's mansion in Banana Island. Doors are open: [[event:${EVENT_CODE}]] 🥂🔥`,
    `Lagos 001 @milespete is opening his Banana Island doors tonight at 10 PM! Don't miss out: [[event:${EVENT_CODE}]] 🎉`
  ];

  let dmSuccess = 0;
  for (let i = 0; i < realPlayers.length; i++) {
    const player = realPlayers[i];
    const sender = fleetSenders[i % fleetSenders.length];
    const msg = DM_TEMPLATES[i % DM_TEMPLATES.length];

    try {
      const dmRes = await fetch('https://lagoslife.app/api/messages', {
        method: 'POST',
        headers: {
          cookie: sender.cookie,
          'content-type': 'application/json',
          'user-agent': 'Mozilla/5.0',
          accept: 'application/json'
        },
        body: JSON.stringify({ to: player.id, body: msg })
      });
      if (dmRes.ok) {
        dmSuccess++;
        process.stdout.write(`\r✅ DM sent to @${player.username} (${dmSuccess}/${realPlayers.length})`);
      }
    } catch {}
    await new Promise(r => setTimeout(r, 120));
  }
  console.log(`\n✅ Direct DMs completed: ${dmSuccess} real players invited!`);

  // Phase 3: Boost Gist Announcement to #1
  console.log('\n📢 Phase 3: Boosting Gist Announcement to #1 Trending...');
  const likers = fleetSenders.slice(0, 40);
  let likes = 0;
  for (const liker of likers) {
    try {
      const r = await fetch('https://lagoslife.app/api/gist', {
        method: 'POST',
        headers: {
          cookie: liker.cookie,
          'content-type': 'application/json',
          'user-agent': 'Mozilla/5.0',
          accept: 'application/json'
        },
        body: JSON.stringify({ action: 'like', id: GIST_POST_ID, on: true })
      });
      if (r.ok) likes++;
    } catch {}
    await new Promise(r => setTimeout(r, 50));
  }
  console.log(`✅ Gist announcement boosted with ${likes} likes.`);

  // Phase 4: Reposts
  const reposters = fleetSenders.slice(20, 35);
  let regists = 0;
  for (const rep of reposters) {
    try {
      const r = await fetch('https://lagoslife.app/api/gist', {
        method: 'POST',
        headers: {
          cookie: rep.cookie,
          'content-type': 'application/json',
          'user-agent': 'Mozilla/5.0',
          accept: 'application/json'
        },
        body: JSON.stringify({ action: 'regist', id: GIST_POST_ID, on: true })
      });
      if (r.ok) regists++;
    } catch {}
    await new Promise(r => setTimeout(r, 60));
  }
  console.log(`✅ Gist announcement reposted by ${regists} accounts.`);

  console.log('\n🎉 INVITATION CAMPAIGN COMPLETED!');
}

main().catch(console.error);

