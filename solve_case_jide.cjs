const RUN_ID = 'cb03438375e64cacaf15';
const COOKIE = 'll_dev=2l08616a3s395t0d; ll_vid=102f439367af4102b904; ll_session=5f9b10ad4378b89d9e23ca49481ebc7e271c9e90674fbce2e671de35b2168a6c; ll_pass=eyJpIjoiYmM3NDU4Mzc5MzVkNDVlZmJmNDciLCJ1IjoibWlsZXNwZXRlIiwibiI6Ik1pbGVzIFBldGVyIiwidCI6IndPSXBFME9JR0ZRcTZ0a3AiLCJlIjoxNzk0MzY5NzUxNTE0fQ.5OLqgqDEELo6i9I2JJ5Vh11wGUfI7gzY0lkDTJppQT0';

async function act(action) {
  const res = await fetch('https://lagoslife.app/api/gl/cases', {
    method: 'POST',
    headers: {
      cookie: COOKIE,
      'content-type': 'application/json',
      accept: 'application/json',
      origin: 'https://lagoslife.app',
      referer: 'https://lagoslife.app/',
      'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    },
    body: JSON.stringify({
      op: 'act',
      run: RUN_ID,
      a: action
    })
  });
  return await res.json();
}

async function main() {
  console.log('1. Pinning c.ticket (Pawn ticket) to Jide...');
  const pinRes = await act({ k: 'pin', opt: 'jide', clue: 'c.ticket', on: true });
  console.log('Pin response:', JSON.stringify(pinRes, null, 2));

  console.log('\n2. Calling Jide as the culprit...');
  const callRes = await act({ k: 'call', opt: 'jide' });
  console.log('Call response:', JSON.stringify(callRes, null, 2));
}

main().catch(console.error);

