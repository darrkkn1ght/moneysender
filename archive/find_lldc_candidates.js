import fs from 'node:fs';

const ACCOUNTS_FILE = './data/accounts.json';

async function fetchWithRetry(url, options, maxRetries = 3) {
  for (let i = 0; i < maxRetries; i++) {
    try {
      const res = await fetch(url, options);
      if (res.ok) return await res.json();
    } catch (e) {
      if (i === maxRetries - 1) throw e;
      await new Promise(r => setTimeout(r, 1500));
    }
  }
}

async function main() {
  const accs = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, 'utf8'));
  const miles = accs.find(a => a.user === 'milespete');
  
  try {
    const data = await fetchWithRetry('https://lagoslife.app/api/gov?full=1', {
      headers: {
        cookie: miles.cookie,
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'
      }
    });

    const cands = data.election?.candidates || [];
    console.log(`Total candidates in election: ${cands.length}`);

    const lldcCands = cands.filter(c => {
      const s = (c.slogan || '').toLowerCase();
      const u = (c.username || '').toLowerCase();
      const n = (c.name || '').toLowerCase();
      return s.includes('lldc') || u.includes('lldc') || n.includes('lldc');
    });

    console.log(`\n🎯 LLDC Candidates Found: ${lldcCands.length}`);
    for (const c of lldcCands) {
      console.log(`- Candidate: @${c.username} (${c.name || 'No name'})`);
      console.log(`  ID: ${c.id}`);
      console.log(`  Votes: ${c.votes || 0}`);
      console.log(`  Slogan: "${c.slogan}"\n`);
    }

    if (lldcCands.length === 0) {
      console.log("No candidates explicitly have 'LLDC' in their slogan/username right now.");
      console.log("Showing top 10 candidates for reference:");
      for (const c of cands.slice(0, 10)) {
        console.log(`@${c.username} (${c.votes} votes) - "${c.slogan}" [ID: ${c.id}]`);
      }
    }
  } catch (err) {
    console.error("Failed to query gov:", err.message);
  }
}

main();
