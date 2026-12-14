const fs = require('fs');
const path = require('path');

const TARGET_USER_ID = '156cda27568c4876b9ec';
const BATCH_FILE = path.join(__dirname, 'data', 'batch_accounts_64_sessions.json');
const PRIMARY_ACCOUNTS_FILE = path.join(__dirname, 'data', 'accounts.json');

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
  console.log('⚡ LagosLife 64-Account Fleet Auto-Like & Follow');
  console.log(`🎯 Target User: ${TARGET_USER_ID} (@Annie05)`);
  console.log('========================================================\n');

  if (!fs.existsSync(BATCH_FILE)) {
    console.error('batch_accounts_64_sessions.json not found!');
    process.exit(1);
  }

  const batchAccounts = JSON.parse(fs.readFileSync(BATCH_FILE, 'utf8'));
  console.log(`📋 Loaded ${batchAccounts.length} accounts from 64-account fleet\n`);

  // Use primary account cookie to fetch all target posts
  const primaryAccounts = JSON.parse(fs.readFileSync(PRIMARY_ACCOUNTS_FILE, 'utf8'));
  console.log('🔍 Fetching all posts for @Annie05...');
  const posts = await fetchUserPosts(primaryAccounts[0].cookie);
  console.log(`✅ Found ${posts.length} total post(s) to like!\n`);

  if (posts.length === 0) {
    console.error('No posts found to like.');
    return;
  }

  let totalFollows = 0;
  let totalLikes = 0;
  let expiredSessions = 0;

  for (let aIdx = 0; aIdx < batchAccounts.length; aIdx++) {
    const acc = batchAccounts[aIdx];
    const username = acc.username || `account_${aIdx + 1}`;
    console.log(`--------------------------------------------------------`);
    console.log(`👤 [${aIdx + 1}/${batchAccounts.length}] Account: @${username}`);

    if (!acc.cookie) {
      console.log(`   ⚠️ Skipped: No cookie.`);
      continue;
    }

    // Follow target
    try {
      const followResult = await sendGistAction(acc.cookie, {
        action: 'follow',
        id: TARGET_USER_ID,
        on: true
      });

      if (followResult.ok) {
        totalFollows++;
        console.log(`   ➕ Follow: SUCCESS`);
      } else if (followResult.status === 401) {
        expiredSessions++;
        console.log(`   ⚠️ Session expired (401) - skipping.`);
        continue;
      } else {
        console.log(`   ⚠️ Follow response: HTTP ${followResult.status} - ${JSON.stringify(followResult.data)}`);
      }
    } catch (e) {
      console.log(`   ❌ Follow failed: ${e.message}`);
    }

    await sleep(200);

    // Like all posts
    let accountLikes = 0;
    for (let pIdx = 0; pIdx < posts.length; pIdx++) {
      const post = posts[pIdx];
      try {
        const likeResult = await sendGistAction(acc.cookie, {
          action: 'like',
          id: post.id,
          on: true
        });

        if (likeResult.ok) {
          accountLikes++;
          totalLikes++;
        }
      } catch (err) {
        // Continue on error
      }

      await sleep(100);

      if ((pIdx + 1) % 10 === 0 || pIdx === posts.length - 1) {
        process.stdout.write(`   ❤️ Likes: ${pIdx + 1}/${posts.length} (Account: ${accountLikes}, Total Fleet: ${totalLikes})\r`);
      }
    }

    console.log(`\n   🎉 Done @${username}: ${accountLikes}/${posts.length} posts liked.`);
    await sleep(300);
  }

  console.log('\n========================================================');
  console.log('🏆 64-ACCOUNT FLEET RUN COMPLETED!');
  console.log(`👥 Successful Follows: ${totalFollows}`);
  console.log(`❤️ Total Likes Added: ${totalLikes}`);
  console.log(`⚠️ Expired Sessions: ${expiredSessions}`);
  console.log('========================================================');
}

main().catch(console.error);

