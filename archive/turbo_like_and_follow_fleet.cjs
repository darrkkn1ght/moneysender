const fs = require('fs');
const path = require('path');

const TARGET_USER_ID = '156cda27568c4876b9ec';
const BATCH_FILE = path.join(__dirname, 'data', 'batch_accounts_64_sessions.json');
const PRIMARY_ACCOUNTS_FILE = path.join(__dirname, 'data', 'accounts.json');

async function fetchUserPosts(authCookie) {
  let allPosts = [];
  let before = null;

  while (true) {
    const url = `https://lagoslife.app/api/gist?feed=user&of=${TARGET_USER_ID}${before ? `&before=${before}` : ''}`;
    const res = await fetch(url, {
      headers: {
        'cookie': authCookie,
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
        'accept': 'application/json, text/plain, */*'
      }
    });

    if (!res.ok) break;
    const data = await res.json().catch(() => ({}));
    if (!data.posts || data.posts.length === 0) break;

    allPosts.push(...data.posts);
    const last = data.posts[data.posts.length - 1];
    if (before === last.at) break;
    before = last.at;
    if (data.posts.length < 30) break;
  }

  return allPosts;
}

async function sendGistAction(cookie, body) {
  const res = await fetch('https://lagoslife.app/api/gist', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'cookie': cookie,
      'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
      'origin': 'https://lagoslife.app',
      'referer': 'https://lagoslife.app/'
    },
    body: JSON.stringify(body)
  });
  return res.json().catch(() => ({}));
}

async function processAccount(acc, index, total, posts) {
  const username = acc.username || `account_${index + 1}`;
  if (!acc.cookie) return { username, likes: 0, followed: false };

  // 1. Follow
  let followed = false;
  try {
    const followRes = await sendGistAction(acc.cookie, {
      action: 'follow',
      id: TARGET_USER_ID,
      on: true
    });
    followed = !!followRes.ok;
  } catch (e) {}

  // 2. Parallel Like in batches of 10
  let likes = 0;
  const batchSize = 10;
  for (let i = 0; i < posts.length; i += batchSize) {
    const chunk = posts.slice(i, i + batchSize);
    const results = await Promise.allSettled(
      chunk.map(p =>
        sendGistAction(acc.cookie, { action: 'like', id: p.id, on: true })
      )
    );
    for (const r of results) {
      if (r.status === 'fulfilled' && r.value && r.value.ok) likes++;
    }
  }

  console.log(`⚡ [${index + 1}/${total}] @${username}: Followed=${followed}, Liked=${likes}/${posts.length}`);
  return { username, likes, followed };
}

async function main() {
  console.log('🚀 TURBO MODE ACTIVATED: High concurrency parallel liking & following\n');

  const batchAccounts = JSON.parse(fs.readFileSync(BATCH_FILE, 'utf8'));
  const primaryAccounts = JSON.parse(fs.readFileSync(PRIMARY_ACCOUNTS_FILE, 'utf8'));

  const posts = await fetchUserPosts(primaryAccounts[0].cookie);
  console.log(`✅ Target user has ${posts.length} posts. Processing remaining accounts (29 to 64)...\n`);

  // Accounts 1 to 28 already finished, pick from index 28 to end
  const remaining = batchAccounts.slice(28);

  const CONCURRENCY = 6;
  let cursor = 0;
  let totalLikes = 0;
  let totalFollows = 0;

  while (cursor < remaining.length) {
    const slice = remaining.slice(cursor, cursor + CONCURRENCY);
    const promises = slice.map((acc, sIdx) =>
      processAccount(acc, 28 + cursor + sIdx, batchAccounts.length, posts)
    );
    const outcomes = await Promise.all(promises);
    for (const out of outcomes) {
      totalLikes += out.likes;
      if (out.followed) totalFollows++;
    }
    cursor += slice.length;
  }

  console.log('\n========================================================');
  console.log('🏁 TURBO FLEET COMPLETE!');
  console.log(`➕ Turbo Follows Added: ${totalFollows}`);
  console.log(`❤️ Turbo Likes Added: ${totalLikes}`);
  console.log('========================================================');
}

main().catch(console.error);

