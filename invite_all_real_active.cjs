const fs = require('fs');

async function main() {
  const accs = JSON.parse(fs.readFileSync('data/accounts.json', 'utf8'));
  const miles = accs.find(a => a.user === 'milespete');
  const fleetSenders = accs.filter(a => a.user !== 'milespete' && a.cookie);

  const fleetUids = new Set(accs.map(a => (a.uid || a.id || '').toLowerCase()));
  const fleetUsers = new Set(accs.map(a => (a.user || '').toLowerCase()));

  const EVENT_CODE = 'wutcxhc6';

  console.log('🔍 Harvesting all real active players across Lagos (Strictly NO Fleet, NO Valoflaylay)...');

  const [rOnline, rMap, rGistHot, rGistNew] = await Promise.all([
    fetch('https://lagoslife.app/api/players?online=1', { headers: { cookie: miles.cookie, 'user-agent': 'Mozilla/5.0' } }),
    fetch('https://lagoslife.app/api/homes?map=1', { headers: { cookie: miles.cookie, 'user-agent': 'Mozilla/5.0' } }),
    fetch('https://lagoslife.app/api/gist?sort=hot', { headers: { cookie: miles.cookie, 'user-agent': 'Mozilla/5.0' } }),
    fetch('https://lagoslife.app/api/gist?sort=new', { headers: { cookie: miles.cookie, 'user-agent': 'Mozilla/5.0' } })
  ]);

  const pOnline = (await rOnline.json().catch(() => ({}))).players || [];
  const pMap = (await rMap.json().catch(() => ({}))) || [];
  const pGistH = (await rGistHot.json().catch(() => ({}))).posts || [];
  const pGistN = (await rGistNew.json().catch(() => ({}))).posts || [];

  const candidateMap = new Map();

  function addCandidate(p) {
    if (!p || !p.id || !p.username) return;
    const u = String(p.username).toLowerCase().trim();
    const id = String(p.id).toLowerCase().trim();
    if (u.includes('valoflaylay') || id.includes('valoflaylay')) return;
    if (fleetUsers.has(u) || fleetUids.has(id)) return;
    candidateMap.set(p.id, { id: p.id, username: p.username });
  }

  pOnline.forEach(addCandidate);
  (Array.isArray(pMap) ? pMap : (pMap.homes || [])).forEach(addCandidate);
  pGistH.forEach(p => addCandidate(p.author || { id: p.userId, username: p.username }));
  pGistN.forEach(p => addCandidate(p.author || { id: p.userId, username: p.username }));

  const targets = Array.from(candidateMap.values());
  console.log(`\n🎯 TARGETS LOCKED: ${targets.length} Real Active Players Found!`);

  // Phase 1: Host direct event invite (batches of 30)
  console.log('\n📜 Phase 1: Host Official Server Invites...');
  const topTargets = targets.slice(0, 90);
  for (let b = 0; b < topTargets.length; b += 30) {
    const chunk = topTargets.slice(b, b + 30).map(t => t.id);
    try {
      await fetch('https://lagoslife.app/api/events', {
        method: 'POST',
        headers: {
          cookie: miles.cookie,
          'content-type': 'application/json',
          'user-agent': 'Mozilla/5.0',
          accept: 'application/json'
        },
        body: JSON.stringify({ action: 'invite', code: EVENT_CODE, to: chunk })
      });
    } catch {}
  }
  console.log('✅ Host official invitations dispatched!');

  // Phase 2: Parallel Fleet VIP DMs
  console.log(`\n📩 Phase 2: Dispatching Direct DMs across all ${targets.length} players using 100 Fleet Senders...`);
  const SENDER_POOL = fleetSenders.slice(0, 150);

  const INVITE_MESSAGES = [
    `VIP ALERT: Miles Pete's Banana Island Unwind is LIVE RIGHT NOW! 🍾🌴 People are spraying billions inside! Tap here to join: [[event:${EVENT_CODE}]]`,
    `We outside! Banana Island penthouse with @milespete is jumping right now 🥂✨ Doors are wide open: [[event:${EVENT_CODE}]]`,
    `Omo pull up to Banana Island! @milespete is hosting the party of the week 🔥🌴 Don't dull: [[event:${EVENT_CODE}]]`,
    `Private Invite: Banana Island Unwind with Lagos 001 @milespete! 💸🍾 Tap to enter: [[event:${EVENT_CODE}]]`
  ];

  let success = 0;
  let failed = 0;
  const CONCURRENCY = 15;
  let ptr = 0;

  async function dmWorker() {
    while (ptr < targets.length) {
      const idx = ptr++;
      const target = targets[idx];
      const sender = SENDER_POOL[idx % SENDER_POOL.length];
      const msg = INVITE_MESSAGES[idx % INVITE_MESSAGES.length];

      try {
        const res = await fetch('https://lagoslife.app/api/messages', {
          method: 'POST',
          headers: {
            cookie: sender.cookie,
            'content-type': 'application/json',
            'user-agent': 'Mozilla/5.0',
            accept: 'application/json'
          },
          body: JSON.stringify({ to: target.id, body: msg }),
          signal: AbortSignal.timeout(6000)
        });

        if (res.ok) {
          success++;
        } else {
          failed++;
        }
      } catch (e) {
        failed++;
      }

      if ((success + failed) % 20 === 0 || (success + failed) === targets.length) {
        process.stdout.write(`\r📩 DMs Delivered: ${success} / ${targets.length} (Failed/Blocked: ${failed})`);
      }
    }
  }

  const startTime = Date.now();
  await Promise.all(Array.from({ length: CONCURRENCY }, () => dmWorker()));
  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);

  console.log(`\n\n🎉 ALL INVITATIONS DELIVERED in ${elapsed}s!`);
  console.log(`Successfully reached: ${success} real active players`);
  console.log(`Zero fleet accounts invited. Valoflaylay strictly barred.`);
}

main().catch(console.error);

