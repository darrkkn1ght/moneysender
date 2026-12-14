const fs = require('fs');

const COOKIE = "ll_dev=2l08616a3s395t0d; ll_vid=102f439367af4102b904; ll_session=5f9b10ad4378b89d9e23ca49481ebc7e271c9e90674fbce2e671de35b2168a6c; ll_pass=eyJpIjoiYmM3NDU4Mzc5MzVkNDVlZmJmNDciLCJ1IjoibWlsZXNwZXRlIiwibiI6Ik1pbGVzIFBldGVyIiwidCI6IndPSXBFME9JR0ZRcTZ0a3AiLCJlIjoxNzk0MTYwMTY3NzQyfQ.50MbZp8CS-tAvNnKC5cthdPwqRjqmVXAe_k1VK_pAKA";
const TARGET_UID = "bc745837935d45efbf47";

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function fetchAllPosts() {
  const allPosts = [];
  let before = null;

  while (true) {
    const url = `https://lagoslife.app/api/gist?feed=user&of=${TARGET_UID}${before ? `&before=${before}` : ''}`;
    const res = await fetch(url, {
      headers: {
        'cookie': COOKIE,
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'accept': 'application/json'
      }
    });

    if (!res.ok) {
      console.error(`Fetch posts failed HTTP ${res.status}`);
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

async function deletePost(postId) {
  const res = await fetch('https://lagoslife.app/api/gist', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'cookie': COOKIE,
      'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      'origin': 'https://lagoslife.app',
      'referer': 'https://lagoslife.app/'
    },
    body: JSON.stringify({
      action: 'delete',
      id: postId
    })
  });

  const data = await res.json().catch(() => ({}));
  return { ok: res.ok && !!data.ok, status: res.status, data };
}

function isSellingPost(text) {
  const t = text.toLowerCase();
  
  // Specific money selling patterns found in milespete's posts:
  // "you can get 200b for 1000"
  // "text milespete for 200b per 500"
  // "1 trillion for just 6000 with me"
  // "if you need a trillion for 5000 or 100b for 500 send me a dm"
  // "100bn 1000 I have about 2trillion that I don't need"
  // "100billlion 1k justt text me"
  // "You want to buy money from a trusted person... i could sell you trillions for pitiful amounts"

  if (t.includes('buy money') || t.includes('sell you trillion') || t.includes('selling')) return true;
  if (/(\d+\s*(?:b|bn|billion|t|trillion)\s*(?:for|per)\s*\d+)/i.test(t)) return true;
  if (/(\d+\s*(?:b|bn|billion)\s*(?:1k|1000|500|6000))/i.test(t)) return true;
  if (/trillion\s*for\s*(?:just\s*)?\d+/i.test(t)) return true;
  if (t.includes('100billlion 1k') || t.includes('100billion 1k') || t.includes('100bn 1000')) return true;
  if (t.includes('trillion for 5000') || t.includes('100b for 500')) return true;

  return false;
}

async function main() {
  console.log('Fetching all posts for @milespete...');
  const posts = await fetchAllPosts();
  console.log(`Discovered ${posts.length} total posts.\n`);

  const toDelete = [];
  const toKeep = [];

  for (const p of posts) {
    const text = p.body || p.text || '';
    if (isSellingPost(text)) {
      toDelete.push(p);
    } else {
      toKeep.push(p);
    }
  }

  console.log(`Found ${toDelete.length} posts related to selling money.`);
  console.log(`Found ${toKeep.length} posts to keep.\n`);

  console.log('--- POSTS TO DELETE ---');
  toDelete.forEach((p, i) => console.log(`[${i + 1}] ID: ${p.id} | "${p.body}"`));

  console.log('\n--- POSTS TO KEEP ---');
  toKeep.forEach((p, i) => console.log(`[${i + 1}] ID: ${p.id} | "${p.body}"`));

  if (toDelete.length === 0) {
    console.log('\nNo selling posts found.');
    return;
  }

  console.log(`\nDeleting ${toDelete.length} selling posts now...`);
  let deletedCount = 0;

  for (const p of toDelete) {
    const res = await deletePost(p.id);
    if (res.ok) {
      deletedCount++;
      console.log(`✅ Deleted post ${p.id}`);
    } else {
      console.warn(`❌ Failed to delete ${p.id}:`, res.status, res.data);
    }
    await sleep(350);
  }

  console.log(`\n🎉 Summary: ${deletedCount}/${toDelete.length} selling posts successfully removed!`);
}

main().catch(console.error);

