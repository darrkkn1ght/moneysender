const fs = require('fs');

async function main() {
  const accs = JSON.parse(fs.readFileSync('data/accounts.json', 'utf8'));
  const miles = accs.find(a => a.user === 'milespete');
  const guests = accs.filter(a => a.user !== 'milespete' && a.cookie).slice(0, 50);

  console.log(`🚀 MOBILIZING 50 FLEET GUESTS TO @${miles.user}'S BANANA ISLAND PENTHOUSE...`);

  const CHAT_LINES = [
    "Banana Island on 1000% energy tonight! 🥂🌴",
    "Nobody hosts like @milespete in this city! 🔥🍾",
    "Pure luxury doings! We outside till morning 💸✨",
    "Capacity choke! Steeze on maximum! 🥂👑",
    "Best party in Lagos tonight wallahi! 🍾🎉",
    "Talk and do 001! Respect the movement 🦁🌴",
    "Billionaire vibe only! Everything top tier 🥂💎",
    "Lagos nightlife has a new king! 👑🍾",
    "The energy inside here is unmatched! 🔥✨",
    "Pull up! Banana Island penthouse is jumping! 🌴🥂"
  ];

  let enteredCount = 0;
  let chattedCount = 0;

  for (let i = 0; i < guests.length; i++) {
    const guest = guests[i];
    const gid = guest.uid || guest.id;
    const text = CHAT_LINES[i % CHAT_LINES.length];

    try {
      // 1. Visit / Knock
      let vRes = await fetch(`https://lagoslife.app/api/homes/${miles.uid}`, {
        headers: { cookie: guest.cookie, 'user-agent': 'Mozilla/5.0', accept: 'application/json' },
        signal: AbortSignal.timeout(4000)
      });

      if (vRes.status === 403) {
        // Knock
        await fetch(`https://lagoslife.app/api/homes/${miles.uid}/knock`, {
          method: 'POST',
          headers: { cookie: guest.cookie, 'user-agent': 'Mozilla/5.0' },
          signal: AbortSignal.timeout(4000)
        });

        // Host answers knock
        await fetch('https://lagoslife.app/api/knock', {
          method: 'POST',
          headers: { cookie: miles.cookie, 'content-type': 'application/json', 'user-agent': 'Mozilla/5.0' },
          body: JSON.stringify({ guestId: gid, ok: true }),
          signal: AbortSignal.timeout(4000)
        });

        // Re-visit
        vRes = await fetch(`https://lagoslife.app/api/homes/${miles.uid}`, {
          headers: { cookie: guest.cookie, 'user-agent': 'Mozilla/5.0', accept: 'application/json' },
          signal: AbortSignal.timeout(4000)
        });
      }

      if (vRes.ok) {
        enteredCount++;

        // 2. Chat in room
        const rRes = await fetch('https://lagoslife.app/api/room', {
          method: 'POST',
          headers: { cookie: guest.cookie, 'content-type': 'application/json', 'user-agent': 'Mozilla/5.0' },
          body: JSON.stringify({ host: miles.uid, text }),
          signal: AbortSignal.timeout(4000)
        });

        if (rRes.ok) chattedCount++;
        process.stdout.write(`\r🚪 @${guest.user} entered & chatted (${enteredCount}/${guests.length})`);
      }
    } catch {}
    await new Promise(r => setTimeout(r, 120));
  }

  console.log(`\n\n🎉 FLEET DEPLOYMENT COMPLETE!`);
  console.log(`Successfully inside the penthouse: ${enteredCount} fleet VIPs`);
  console.log(`Chatted in room: ${chattedCount}`);
}

main().catch(console.error);

