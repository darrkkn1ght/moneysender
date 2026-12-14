const fs = require('fs');

async function megaBoost() {
  const accs = JSON.parse(fs.readFileSync('data/accounts.json', 'utf8'));
  const postId = 'c540e666b15e414fa679';
  const fleet = accs.filter(a => a.user !== 'milespete' && a.cookie);

  console.log(`⚡ UNLEASHING FULL 2,000 FLEET LIKE ARMADA ON POST: ${postId}`);
  console.log(`Total accounts in strike force: ${fleet.length}`);

  let successCount = 0;
  let failCount = 0;
  const CONCURRENCY = 40;
  let ptr = 0;

  async function worker() {
    while (ptr < fleet.length) {
      const acc = fleet[ptr++];
      try {
        const res = await fetch('https://lagoslife.app/api/gist', {
          method: 'POST',
          headers: {
            cookie: acc.cookie,
            'content-type': 'application/json',
            'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
            accept: 'application/json'
          },
          body: JSON.stringify({ action: 'like', id: postId, on: true }),
          signal: AbortSignal.timeout(5000)
        });

        if (res.ok) {
          successCount++;
        } else {
          failCount++;
        }
      } catch (e) {
        failCount++;
      }

      if ((successCount + failCount) % 50 === 0 || (successCount + failCount) === fleet.length) {
        process.stdout.write(`\r🔥 Likes Deployed: ${successCount} / ${fleet.length} (Failed: ${failCount})`);
      }
    }
  }

  const startTime = Date.now();
  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);

  console.log(`\n\n🎉 MEGA BOOST COMPLETE in ${elapsed}s!`);
  console.log(`Total successful likes: ${successCount}`);
  console.log(`Failed/expired: ${failCount}`);

  // Check live post status
  try {
    const checkRes = await fetch(`https://lagoslife.app/api/gist?post=${encodeURIComponent(postId)}`, {
      headers: { cookie: fleet[0].cookie, 'user-agent': 'Mozilla/5.0' }
    });
    const checkData = await checkRes.json();
    console.log('\n📊 LIVE POST METRICS ON LAGOS GIST:');
    console.log(`- Likes Count: ${checkData.post?.likes}`);
    console.log(`- Reposts (Regists): ${checkData.post?.regists}`);
    console.log(`- Comments Count: ${checkData.post?.comments}`);
  } catch (e) {
    console.error('Error fetching live metrics:', e.message);
  }
}

megaBoost().catch(console.error);

