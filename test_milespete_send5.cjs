const COOKIE = 'll_dev=2l08616a3s395t0d; ll_vid=102f439367af4102b904; ll_session=5f9b10ad4378b89d9e23ca49481ebc7e271c9e90674fbce2e671de35b2168a6c; ll_pass=eyJpIjoiYmM3NDU4Mzc5MzVkNDVlZmJmNDciLCJ1IjoibWlsZXNwZXRlIiwibiI6Ik1pbGVzIFBldGVyIiwidCI6IndPSXBFME9JR0ZRcTZ0a3AiLCJlIjoxNzk0NDYzMzkyNDc3fQ.bKkDRYKjeKSQN4abN-pbSPp-sgpj_4uQvlglVhyd9u8';
const PIN = '4343';

const TARGETS = [
  { username: 'DeleNwo11', uid: 'e956e2fcf4b34b609b6c' },
  { username: 'oluwaseunaderinto0', uid: '3265e70a4d2a4bf49693' },
  { username: 'Musa57', uid: '29a9d955d00e4bc1ad7e' },
  { username: 'Obi59', uid: '8aec70d37e62427eb6b7' },
  { username: 'Musa36', uid: '2c44c1e053ce46ba9e20' }
];

const AMOUNT = 10_000_000_000; // 10 Billion
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function send(to, amount) {
  const start = Date.now();
  try {
    const res = await fetch('https://lagoslife.app/api/send', {
      method: 'POST',
      headers: {
        cookie: COOKIE,
        'content-type': 'application/json',
        accept: 'application/json',
        origin: 'https://lagoslife.app',
        referer: 'https://lagoslife.app/'
      },
      body: JSON.stringify({ to, amount, pin: PIN })
    });
    const data = await res.json();
    return { ok: res.ok, status: res.status, data, durationMs: Date.now() - start };
  } catch (e) {
    return { ok: false, error: e.message, durationMs: Date.now() - start };
  }
}

async function main() {
  console.log('====================================================');
  console.log('🚀 LIVE BENCHMARK: Sending ₦10B to 5 people from @milespete');
  console.log('====================================================');

  const overallStart = Date.now();
  const results = [];

  for (let i = 0; i < TARGETS.length; i++) {
    const target = TARGETS[i];
    const txStart = Date.now();
    console.log(`\n[${i + 1}/5] Sending ₦10B to @${target.username} (${target.uid})...`);

    const res = await send(target.uid, AMOUNT);
    const txElapsedSec = ((Date.now() - txStart) / 1000).toFixed(2);

    if (res.ok) {
      console.log(`✅ SUCCESS in ${txElapsedSec}s! Recipient: @${target.username}`);
      results.push({ idx: i + 1, user: target.username, ok: true, duration: txElapsedSec });
    } else {
      console.log(`❌ FAILED (Status ${res.status}) in ${txElapsedSec}s:`, res.data || res.error);
      results.push({ idx: i + 1, user: target.username, ok: false, error: res.data || res.error });
      if (res.status === 429) {
        console.log('Rate limit hit! Waiting requested duration...');
        await sleep(res.data?.wait || res.data?.retryIn || 20500);
      }
    }

    // Cooldown before next send (only needed between sends 1..4)
    if (i < TARGETS.length - 1) {
      console.log(`⏳ Clean 30.5s cooldown before next send...`);
      await sleep(30500);
    }
  }

  const overallSec = ((Date.now() - overallStart) / 1000).toFixed(1);
  console.log('\n====================================================');
  console.log(`🏁 BENCHMARK COMPLETE in ${overallSec} seconds total!`);
  console.log(`Total Sent: ₦${(AMOUNT * results.filter(r => r.ok).length).toLocaleString()}`);
  console.log('====================================================');
}

main().catch(console.error);

