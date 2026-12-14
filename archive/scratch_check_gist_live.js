import fs from 'node:fs';

const accounts = JSON.parse(fs.readFileSync('./data/accounts.json', 'utf8'));
const miles = accounts.find(a => a.user.toLowerCase() === 'milespete');

async function checkGist() {
  const res = await fetch('https://lagoslife.app/api/gist?feed=all', {
    headers: {
      cookie: miles.cookie,
      accept: 'application/json'
    }
  });

  const data = await res.json().catch(() => ({}));
  console.log('Gist feed status:', res.status);
  const posts = data.posts || [];
  console.log(`Found ${posts.length} posts on Lagos Gist:`);
  if (posts.length > 0) {
    console.log('Sample post structure:', JSON.stringify(posts[0], null, 2));
  }
  for (const p of posts.slice(0, 15)) {
    console.log(`[@${p.user?.username || p.username || p.author?.username}]: ${p.text || p.body || p.content || p.caption} (❤️ ${p.likes || p.likeCount || 0})`);
  }
}

checkGist();
