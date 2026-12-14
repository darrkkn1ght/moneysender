import fs from 'node:fs';

const accounts = JSON.parse(fs.readFileSync('./data/accounts.json', 'utf8'));
const miles = accounts.find(a => a.user.toLowerCase() === 'milespete');

async function inspectPolitics() {
  const [govRes, polRes, partyRes] = await Promise.all([
    fetch('https://lagoslife.app/api/gov?full=1', { headers: { cookie: miles.cookie, accept: 'application/json' } }),
    fetch('https://lagoslife.app/api/politics?full=1', { headers: { cookie: miles.cookie, accept: 'application/json' } }),
    fetch('https://lagoslife.app/api/parties?full=1', { headers: { cookie: miles.cookie, accept: 'application/json' } }),
  ]);

  const gov = await govRes.json().catch(() => ({}));
  const pol = await polRes.json().catch(() => ({}));
  const parties = await partyRes.json().catch(() => ({}));

  console.log('=== GOVERNOR RACE ===');
  console.log('Governor election:', JSON.stringify(gov.election?.paused || 'ACTIVE', null, 2));
  console.log('Candidates count:', gov.election?.candidates?.length || 0);
  if (gov.election?.candidates) {
    for (const c of gov.election.candidates.slice(0, 5)) {
      console.log(`  - @${c.username}: ${c.votes} votes`);
    }
  }

  console.log('\n=== POLITICS (SENATE / PRESIDENT) ===');
  console.log('Offices:', Object.keys(pol.offices || {}));
  for (const [k, v] of Object.entries(pol.offices || {})) {
    console.log(`Office ${k}:`);
    console.log(`  Holder: @${v.holder?.username || 'None'}`);
    console.log(`  Candidates: ${v.election?.candidates?.length || 0}`);
    if (v.election?.candidates) {
      for (const c of v.election.candidates.slice(0, 5)) {
        console.log(`    - @${c.username}: ${c.votes} votes`);
      }
    }
  }

  console.log('\n=== PARTY ELECTIONS / PRIMARIES ===');
  console.log('Elections in parties:', parties.elections?.length || 0);
  if (parties.elections?.length) {
    console.log(JSON.stringify(parties.elections, null, 2));
  }
}

inspectPolitics().catch(console.error);
