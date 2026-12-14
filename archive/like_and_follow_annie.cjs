const fs = require('fs');
const path = require('path');

const TARGET_USER_ID = '156cda27568c4876b9ec';
const ACCOUNTS_FILE = path.join(__dirname, 'data', 'accounts.json');

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

async function fetchUserPosts(authCookie) {
  let allPosts = [];
  let before = null;

  while (true) {
    const url = `https://lagoslife.app/api/gist?feed=user&of=${TARGET_USER_ID}${before ? `&before=${before}` : ''}`;
    const res = await fetch(url, {
      headers: {
        'cookie': authCookie,
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36',
        'accept': 'application/json, text/plain, */*'
      }
    });

    if (!res.ok) {
      console.error(`Failed to fetch posts: HTTP ${res.status}`);
      break;
    }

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
      'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36',
      'origin': 'https://lagoslife.app',
      'referer': 'https://lagoslife.app/'
    },
    body: JSON.stringify(body)
  });

  const json = await res.json().catch(() => ({}));
  return { status: res.status, ok: res.ok, data: json };
}

async function main() {
  console.log('========================================================');
  console.log('🚀 LagosLife Gist Auto-Like & Follow Automation');
  console.log(`🎯 Target User: ${TARGET_USER_ID}`);
  console.log('========================================================\n');

  if (!fs.existsSync(ACCOUNTS_FILE)) {
    console.error('accounts.json not found!');
    process.exit(1);
  }

  const accounts = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, 'utf8'));
  console.log(`📋 Loaded ${accounts.length} logged-in account(s) from accounts.json\n`);

  // 1. Fetch posts using the first account's cookie
  console.log('🔍 Fetching all posts for target user...');
  const posts = await fetchUserPosts(accounts[0].cookie);
  console.log(`✅ Found ${posts.length} total post(s) to like!\n`);

  if (posts.length === 0) {
    console.error('No posts found to like.');
    return;
  }

  // 2. Loop through every account
  for (let aIdx = 0; aIdx < accounts.length; aIdx++) {
    const acc = accounts[aIdx];
    console.log(`--------------------------------------------------------`);
    console.log(`👤 [${aIdx + 1}/${accounts.length}] Account: ${acc.name || acc.user || acc.id} (${acc.user})`);

    if (!acc.cookie) {
      console.log(`⚠️ Skipped: No cookie saved for this account.`);
      continue;
    }

    // Follow target user
    try {
      const followResult = await sendGistAction(acc.cookie, {
        action: 'follow',
        id: TARGET_USER_ID,
        on: true
      });

      if (followResult.ok) {
        console.log(`   ➕ Follow: SUCCESS (${JSON.stringify(followResult.data)})`);
      } else {
        console.log(`   ⚠️ Follow error: HTTP ${followResult.status} - ${JSON.stringify(followResult.data)}`);
      }
    } catch (e) {
      console.log(`   ❌ Follow failed: ${e.message}`);
    }

    await sleep(250);

    // Like all posts
    let likedCount = 0;
    let failCount = 0;

    for (let pIdx = 0; pIdx < posts.length; pIdx++) {
      const post = posts[pIdx];
      try {
        const likeResult = await sendGistAction(acc.cookie, {
          action: 'like',
          id: post.id,
          on: true
        });

        if (likeResult.ok) {
          likedCount++;
        } else {
          failCount++;
        }
      } catch (err) {
        failCount++;
      }

      // Small pacing delay to avoid burst throttling
      await sleep(120);

      // Log progress every 10 posts or on completion
      if ((pIdx + 1) % 10 === 0 || pIdx === posts.length - 1) {
        process.stdout.write(`   ❤️ Likes progress: ${pIdx + 1}/${posts.length} (Success: ${likedCount}, Failed: ${failCount})\r`);
      }
    }

    console.log(`\n   🎉 Completed account: ${likedCount}/${posts.length} posts liked successfully.`);
    await sleep(500);
  }

  console.log('\n========================================================');
  console.log('🏁 All accounts have finished liking all posts and following!');
  console.log('========================================================');
}

main().catch(console.error);
