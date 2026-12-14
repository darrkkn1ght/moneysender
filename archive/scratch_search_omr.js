import fs from 'node:fs';

const accounts = JSON.parse(fs.readFileSync('./data/accounts.json', 'utf8'));
const miles = accounts.find(a => a.user.toLowerCase() === 'milespete');

async function searchGist(q) {
  const res = await fetch(`https://lagoslife.app/api/gist?search=${encodeURIComponent(q)}&kind=all`, {
    headers: {
      cookie: miles.cookie,
      accept: 'application/json'
    }
  });
  const data = await res.json().catch(() => ({}));
  const posts = data.posts || [];
  console.log(`=== SEARCH GIST FOR "${q}": ${posts.length} posts ===`);
  for (const p of posts.slice(0, 10)) {
    console.log(`[@${p.username}]: ${p.body} (at: ${new Date(p.at).toLocaleTimeString()})`);
  }
}

async function run() {
  await searchGist('OMR');
  await searchGist('One Man');
  await searchGist('Regiment');
}

run();
