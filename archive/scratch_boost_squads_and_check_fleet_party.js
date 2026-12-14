import fs from 'node:fs';

const accounts = JSON.parse(fs.readFileSync('./data/accounts.json', 'utf8'));
const burners = JSON.parse(fs.readFileSync('./data/campaign_burners.json', 'utf8'));
const LLDC_ID = 'b80b966fbd6d4e81a6e1';

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function main() {
  const all = [
    ...accounts.filter(a => a.user.toLowerCase() !== 'kvngdre' && a.cookie),
    ...burners.filter(b => b.status === 'LIVE' && b.cookie)
  ];

  console.log(`=== 1. CHECKING & JOINING LLDC ACROSS ${all.length} FLEET/BURNER ACCOUNTS ===`);
  for (const acc of all) {
    try {
      const pRes = await fetch('https://lagoslife.app/api/parties?full=1', {
        headers: { cookie: acc.cookie, accept: 'application/json' }
      });
      if (!pRes.ok) continue;
      const pData = await pRes.json();
      const myPartyId = pData.me?.member?.partyId;
      if (myPartyId === LLDC_ID) {
        console.log(`✅ [@${acc.user}] Already in LLDC!`);
      } else if (!myPartyId) {
        const jRes = await fetch('https://lagoslife.app/api/parties', {
          method: 'POST',
          headers: { cookie: acc.cookie, 'content-type': 'application/json', accept: 'application/json' },
          body: JSON.stringify({ action: 'join', partyId: LLDC_ID, id: LLDC_ID })
        });
        const jData = await jRes.json().catch(() => ({}));
        console.log(`⚡ [@${acc.user}] Join LLDC attempt (${jRes.status}):`, JSON.stringify(jData));
      } else {
        console.log(`ℹ️ [@${acc.user}] Currently in party ${myPartyId} (nextChange: ${pData.me?.member?.nextChange})`);
      }
    } catch (e) {
      console.log(`⚠️ [@${acc.user}] Party check error: ${e.message}`);
    }
  }

  console.log(`\n=== 2. BROADCASTING TO ALL SQUADS ACROSS FLEET ACCOUNTS ===`);
  const fleetUsers = accounts.filter(a => !['kvngdre', 'bigola2823'].includes(a.user.toLowerCase()) && a.cookie);
  const announcedSquadIds = new Set();

  for (const acc of fleetUsers) {
    try {
      const sRes = await fetch('https://lagoslife.app/api/squads', {
        headers: { cookie: acc.cookie, accept: 'application/json' }
      });
      if (!sRes.ok) continue;
      const sData = await sRes.json();
      const squads = sData.squads || [];
      console.log(`[@${acc.user}] Has ${squads.length} squads.`);

      for (const sq of squads) {
        if (announcedSquadIds.has(sq.id)) continue;
        announcedSquadIds.add(sq.id);

        const msg =
`🚨🗳️ [URGENT 8:00 PM ELECTION ALERT — JOIN & VOTE LLDC!] 🎗️
Everyone in "${sq.name}", voting commences by 8:00 PM (in 15 minutes)!
1️⃣ JOIN LLDC FIRST BEFORE 8:00 PM: Phone ➔ Lagos Government ➔ Parties ➔ LLDC
2️⃣ VOTE FOR LLDC AT 8:00 PM:
🏛️ Lagos Governor: @ghost001 | 🏛️ PH Governor: @yoursuperdaad | 🏛️ Abuja Governor: @ricchrex
💸 Reply 'DONE' in DMs for instant ₦20B voter credit + ₦50B bonus for getting your friends to join & vote LLDC! 🔥`;

        const postRes = await fetch('https://lagoslife.app/api/squads', {
          method: 'POST',
          headers: { cookie: acc.cookie, 'content-type': 'application/json', accept: 'application/json' },
          body: JSON.stringify({ op: 'send', id: sq.id, body: msg })
        });
        if (postRes.ok) {
          console.log(`   📣 [@${acc.user}] Posted rally in squad "${sq.name}" (${sq.members?.length || 0} members)!`);
        }
        await sleep(1000);
      }
    } catch {}
  }
}

main().catch(console.error);

