const MILESPETE_COOKIE = 'll_dev=2l08616a3s395t0d; ll_vid=102f439367af4102b904; ll_session=5f9b10ad4378b89d9e23ca49481ebc7e271c9e90674fbce2e671de35b2168a6c; ll_pass=eyJpIjoiYmM3NDU4Mzc5MzVkNDVlZmJmNDciLCJ1IjoibWlsZXNwZXRlIiwibiI6Ik1pbGVzIFBldGVyIiwidCI6IndPSXBFME9JR0ZRcTZ0a3AiLCJlIjoxNzk0NDkyMjU4MjA4fQ.vM5LVmRBYmZgZpVD7Ls4qSiCq1IT6FAI1NuhMl018gM';

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function sendMessage(to, body) {
  const r = await fetch('https://lagoslife.app/api/messages', {
    method: 'POST',
    headers: {
      'Cookie': MILESPETE_COOKIE,
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/157.0.0.0 Safari/537.36',
      'Content-Type': 'application/json',
      'Origin': 'https://lagoslife.app',
      'Referer': 'https://lagoslife.app/'
    },
    body: JSON.stringify({ to, body })
  });
  const data = await r.json().catch(() => null);
  return { status: r.status, data };
}

(async () => {
  const res = await fetch('https://lagoslife.app/api/messages', {
    headers: { 'Cookie': MILESPETE_COOKIE, 'User-Agent': 'Mozilla/5.0' }
  });
  const d = await res.json();
  const reqThreads = (d.threads || []).filter(t => t.req === true);
  console.log(`Found ${reqThreads.length} unaccepted message request threads (req === true).`);

  let sent = 0;
  let failed = 0;
  let rateLimited = 0;

  for (let i = 0; i < reqThreads.length; i++) {
    const t = reqThreads[i];
    let r = await sendMessage(t.id, 'Hii');

    // Handle 429 rate limits gracefully if any
    if (r.status === 429) {
      rateLimited++;
      const waitMs = (r.data?.retryAfterMs || 5000) + 500;
      console.log(`Rate limited at #${i + 1} (@${t.username}), waiting ${waitMs}ms...`);
      await sleep(waitMs);
      r = await sendMessage(t.id, 'Hii');
    }

    if (r.status === 200 && !r.data?.error) {
      sent++;
    } else {
      failed++;
      console.log(`Failed @${t.username} (${t.id}):`, r.status, JSON.stringify(r.data));
    }

    if ((i + 1) % 25 === 0 || i + 1 === reqThreads.length) {
      console.log(`Progress ${i + 1}/${reqThreads.length} | Sent: ${sent} | Failed: ${failed}`);
    }
    await sleep(180);
  }

  // Final verification
  const afterRes = await fetch('https://lagoslife.app/api/messages', {
    headers: { 'Cookie': MILESPETE_COOKIE, 'User-Agent': 'Mozilla/5.0' }
  });
  const afterData = await afterRes.json();
  const remainingReqs = (afterData.threads || []).filter(t => t.req === true).length;
  console.log('=== COMPLETE ===');
  console.log({ totalRequestsInitially: reqThreads.length, sent, failed, rateLimited, remainingRequestsAfter: remainingReqs });
})();

