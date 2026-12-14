import fs from 'node:fs';

const accounts = JSON.parse(fs.readFileSync('./data/accounts.json', 'utf8'));
const bigace = accounts.find(a => a.user.toLowerCase() === 'bigola2823');

async function main() {
  console.log('=== 1. INSPECTING BIGACE (@bigola2823 / MR_ACE) ===');
  const [meRes, saveRes, msgRes, partiesRes, polRes, govRes] = await Promise.all([
    fetch('https://lagoslife.app/api/auth/me', { headers: { cookie: bigace.cookie, accept: 'application/json' } }),
    fetch('https://lagoslife.app/api/save', { headers: { cookie: bigace.cookie, accept: 'application/json' } }),
    fetch('https://lagoslife.app/api/messages', { headers: { cookie: bigace.cookie, accept: 'application/json' } }),
    fetch('https://lagoslife.app/api/parties?full=1', { headers: { cookie: bigace.cookie, accept: 'application/json' } }),
    fetch('https://lagoslife.app/api/politics?full=1', { headers: { cookie: bigace.cookie, accept: 'application/json' } }),
    fetch('https://lagoslife.app/api/gov?full=1', { headers: { cookie: bigace.cookie, accept: 'application/json' } })
  ]);

  const me = await meRes.json().catch(() => ({}));
  const save = await saveRes.json().catch(() => ({}));
  const msgs = await msgRes.json().catch(() => ({}));
  const parties = await partiesRes.json().catch(() => ({}));
  const pol = await polRes.json().catch(() => ({}));
  const gov = await govRes.json().catch(() => ({}));

  console.log('BigAce /api/auth/me:', JSON.stringify(me, null, 2));
  console.log('BigAce Save Keys:', Object.keys(save.game || {}));
  console.log('BigAce Money:', save.game?.money);
  console.log('BigAce Party:', JSON.stringify(save.game?.party));
  console.log('BigAce Friends/Contacts/Rels:', {
    friends: save.game?.friends?.length,
    contacts: save.game?.contacts?.length,
    rels: save.game?.rels ? Object.keys(save.game.rels).length : 0,
    npcs: save.game?.npcs?.length,
    followers: save.game?.followers?.length,
    guests: save.game?.partyGuests?.length
  });
  console.log('BigAce Message Threads Count:', msgs.threads?.length || 0);
  if (msgs.threads?.length) {
    console.log('Sample BigAce Threads (first 15):', msgs.threads.slice(0, 15).map(t => ({
      id: t.id || t.with || t.userId,
      username: t.username,
      name: t.name,
      lastMessage: (t.lastMessage || t.body || '').slice(0, 60)
    })));
  }

  console.log('\n=== 2. LLDC PARTY & CANDIDATES ===');
  const lldc = (parties.parties || []).find(p => p.acronym === 'LLDC' || p.id === 'b80b966fbd6d4e81a6e1');
  console.log('LLDC Party Info:', JSON.stringify(lldc, null, 2));

  console.log('\n=== 3. ALL ELECTIONS IN /api/parties?full=1 ===');
  for (const el of (parties.elections || [])) {
    const lldcPrimary = (el.primaries || []).find(pr => pr.partyId === 'b80b966fbd6d4e81a6e1');
    console.log({
      id: el.id,
      office: el.office,
      title: el.title,
      state: el.state,
      status: el.status,
      phase: el.phase,
      opens: el.opens,
      opensISO: new Date(el.opens).toISOString(),
      closes: el.closes,
      lldcPrimaryNominee: lldcPrimary?.nominee,
      lldcPrimaryCandidates: lldcPrimary?.candidates,
      ballot: el.ballot
    });
  }

  console.log('\n=== 4. /api/politics?full=1 ===');
  console.log(JSON.stringify(pol, null, 2).slice(0, 1500));

  console.log('\n=== 5. /api/gov?full=1 ===');
  console.log(JSON.stringify(gov, null, 2).slice(0, 1500));
}

main().catch(console.error);

