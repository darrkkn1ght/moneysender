import fs from 'node:fs';

const accounts = JSON.parse(fs.readFileSync('data/accounts.json', 'utf8'));
const miles = accounts.find(a => a.user === 'milespete' || a.id === 'acc_1');

async function check() {
  const res = await fetch('https://lagoslife.app/api/messages', {
    headers: {
      cookie: miles.cookie,
      accept: 'application/json',
      'user-agent': 'Mozilla/5.0'
    }
  });

  const data = await res.json();
  const threads = data.threads || [];
  const reqs = threads.filter(t => t.req);

  console.log(`Total threads: ${threads.length}`);
  console.log(`Total message requests (req === true): ${reqs.length}`);

  console.log('\nTop 15 Message Requests:');
  reqs.slice(0, 15).forEach((t, i) => {
    console.log(`${i + 1}. @${t.username} (${t.id}): ${t.last ? t.last.body : ''}`);
  });
}

check().catch(console.error);

