const RUN_ID = '1761644e65834b47ae3a';
const COOKIE = 'll_dev=2l08616a3s395t0d; ll_vid=102f439367af4102b904; ll_session=5f9b10ad4378b89d9e23ca49481ebc7e271c9e90674fbce2e671de35b2168a6c; ll_pass=eyJpIjoiYmM3NDU4Mzc5MzVkNDVlZmJmNDciLCJ1IjoibWlsZXNwZXRlIiwibiI6Ik1pbGVzIFBldGVyIiwidCI6IndPSXBFME9JR0ZRcTZ0a3AiLCJlIjoxNzk0MzgwNzU1ODYyfQ.ZoAIs4Vzm26WWf45w7QDEbcAHk2Dc1v-bWCx_22JnNs';

const sleep = ms => new Promise(r => setTimeout(r, ms));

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

async function getView() {
  const res = await fetch(`https://lagoslife.app/api/gl/cases?run=${RUN_ID}`, {
    headers: { cookie: COOKIE }
  });
  const data = await res.json();
  return data.view;
}

async function main() {
  console.log('=== SOLVING "WHO DEY TALK?" ===');

  // Step 1: Search the gym (s.gym)
  console.log('\n--- 1. Searching the gym floor (s.gym) ---');
  for (let i = 0; i < 4; i++) {
    const pickRes = await act({ k: 'pick', scene: 's.gym', i });
    console.log(`Pick #${i} res: ok=${pickRes.ok}`, pickRes.why || '');
    if (pickRes.view?.clues) {
      console.log('Clues found so far:', pickRes.view.clues.map(c => `${c.name}: ${c.line}`));
    }
    await sleep(200);
  }

  // Step 2: Meet & talk to everyone
  const npcs = ['tobi', 'kemi', 'seyi'];
  for (const npc of npcs) {
    console.log(`\n--- Meeting ${npc} ---`);
    const meetRes = await act({ k: 'meet', npc });
    console.log(`Meet ${npc}: ok=${meetRes.ok}`);
    if (meetRes.out?.lines) {
      console.log(`Dialogue:`, meetRes.out.lines);
    }

    let view = await getView();
    const topics = view.topics || [];
    for (const t of topics) {
      const talkRes = await act({ k: 'talk', npc, topic: t.id });
      if (talkRes.ok && talkRes.out?.lines) {
        console.log(`Talked to ${npc} about ${t.label}:`, talkRes.out.lines);
      }
      await sleep(150);
    }
  }

  // Step 3: Check current clues and notebook
  let view = await getView();
  console.log('\n--- Clues in Case File ---');
  view.clues.forEach(c => console.log(`[${c.id}] ${c.name} (${c.kind}): ${c.line}`));

  console.log('\n--- Notebook Facts ---');
  view.notebook.forEach(n => console.log(`[${n.npc}] ${n.fact}: ${n.line}`));

  console.log('\n--- Contradictions / Sparks ---');
  // Check if any fact has spark or clashes
  for (const n of view.notebook) {
    for (const c of view.clues) {
      const contraRes = await act({ k: 'contradict', fact: n.fact, clue: c.id });
      if (contraRes.ok) {
        console.log(`💥 CONTRADICTION FOUND! Fact ${n.fact} contradicted by clue ${c.id}:`, contraRes.out?.lines || contraRes);
      }
    }
  }

  view = await getView();
  console.log('\nBoard state:', JSON.stringify(view.board, null, 2));
}

main().catch(console.error);

