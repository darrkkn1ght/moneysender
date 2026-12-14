import fs from 'node:fs';

const accounts = JSON.parse(fs.readFileSync('./data/accounts.json', 'utf8'));
const burners = JSON.parse(fs.readFileSync('./data/campaign_burners.json', 'utf8'));

// Test various calls to /api/parties to see how OMR or someone got 3k+ members!
async function explore() {
  const b1 = burners[0];
  console.log('Testing with burner:', b1.user);

  // 1. What does GET /api/parties?full=1 return for OMR?
  const res = await fetch('https://lagoslife.app/api/parties?full=1', {
    headers: { cookie: b1.cookie, accept: 'application/json' }
  });
  const data = await res.json();
  const omr = data.parties.find(p => p.acronym === 'OMR');
  console.log('OMR details:', omr);

  // 2. Can we call op: "join" without party, or with multiple, or what?
  // Let's test what op options exist: "join", "leave", "switch", "add", "member", "vote", "register"
  const testOps = ['join', 'switch', 'members', 'add', 'recruit', 'boost', 'invite'];
  for (const op of testOps) {
    const r = await fetch('https://lagoslife.app/api/parties', {
      method: 'POST',
      headers: { cookie: b1.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ op, party: 'b80b966fbd6d4e81a6e1' })
    });
    const d = await r.json().catch(() => ({}));
    console.log(`op: "${op}" -> status: ${r.status}`, d);
  }
}

explore().catch(console.error);
