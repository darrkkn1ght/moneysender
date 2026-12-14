const RUN_ID = '64d93fd39eef4f43935f';
const COOKIE = 'll_dev=2l08616a3s395t0d; ll_vid=102f439367af4102b904; ll_session=5f9b10ad4378b89d9e23ca49481ebc7e271c9e90674fbce2e671de35b2168a6c; ll_pass=eyJpIjoiYmM3NDU4Mzc5MzVkNDVlZmJmNDciLCJ1IjoibWlsZXNwZXRlIiwibiI6Ik1pbGVzIFBldGVyIiwidCI6IndPSXBFME9JR0ZRcTZ0a3AiLCJlIjoxNzk0MzgwNzU1ODYyfQ.ZoAIs4Vzm26WWf45w7QDEbcAHk2Dc1v-bWCx_22JnNs';

async function act(a) {
  const res = await fetch('https://lagoslife.app/api/gl/cases', {
    method: 'POST',
    headers: {
      cookie: COOKIE,
      'content-type': 'application/json'
    },
    body: JSON.stringify({ op: 'act', run: RUN_ID, a })
  });
  return await res.json();
}

async function main() {
  console.log('1. Meet Iya Basira...');
  const meet = await act({ k: 'meet', npc: 'basira' });
  console.log('Meet:', JSON.stringify(meet, null, 2));

  console.log('\n2. Talk about night...');
  const talk1 = await act({ k: 'talk', npc: 'basira', topic: 't.night' });
  console.log('Talk night:', JSON.stringify(talk1, null, 2));

  console.log('\n3. Talk about cash box...');
  const talk2 = await act({ k: 'talk', npc: 'basira', topic: 't.cashbox' });
  console.log('Talk cashbox:', JSON.stringify(talk2, null, 2));
}

main().catch(console.error);

