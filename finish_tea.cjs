const RUN_ID = '64d93fd39eef4f43935f';
const COOKIE = 'll_dev=2l08616a3s395t0d; ll_vid=102f439367af4102b904; ll_session=5f9b10ad4378b89d9e23ca49481ebc7e271c9e90674fbce2e671de35b2168a6c; ll_pass=eyJpIjoiYmM3NDU4Mzc5MzVkNDVlZmJmNDciLCJ1IjoibWlsZXNwZXRlIiwibiI6Ik1pbGVzIFBldGVyIiwidCI6IndPSXBFME9JR0ZRcTZ0a3AiLCJlIjoxNzk0MzgwNzU1ODYyfQ.ZoAIs4Vzm26WWf45w7QDEbcAHk2Dc1v-bWCx_22JnNs';

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function act(a) {
  const res = await fetch('https://lagoslife.app/api/gl/cases', {
    method: 'POST',
    headers: { cookie: COOKIE, 'content-type': 'application/json' },
    body: JSON.stringify({ op: 'act', run: RUN_ID, a })
  });
  return await res.json();
}

async function main() {
  console.log('Waiting 35s for fetch tea minigame timer...');
  await sleep(35000);

  console.log('Sending finish...');
  for (let attempt = 1; attempt <= 10; attempt++) {
    const res = await act({ k: 'finish', scene: 's.tea', tok: '88b9935743d5414e9610', outcome: 'ok' });
    console.log(`Attempt ${attempt}: ok=${res.ok}`, res.why || '');
    if (res.ok) {
      console.log('s.tea finished successfully!');
      break;
    }
    await sleep(2000);
  }
}

main().catch(console.error);

