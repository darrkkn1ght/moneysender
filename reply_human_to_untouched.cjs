const MILESPETE_COOKIE = 'll_dev=2l08616a3s395t0d; ll_vid=102f439367af4102b904; ll_session=5f9b10ad4378b89d9e23ca49481ebc7e271c9e90674fbce2e671de35b2168a6c; ll_pass=eyJpIjoiYmM3NDU4Mzc5MzVkNDVlZmJmNDciLCJ1IjoibWlsZXNwZXRlIiwibiI6Ik1pbGVzIFBldGVyIiwidCI6IndPSXBFME9JR0ZRcTZ0a3AiLCJlIjoxNzk0NDkyMjU4MjA4fQ.vM5LVmRBYmZgZpVD7Ls4qSiCq1IT6FAI1NuhMl018gM';

const sleep = ms => new Promise(r => setTimeout(r, ms));

const REPLIES = [
  // Followed from post
  { id: '9a786646bf944c8a8b95', user: 'ola23233', msgs: ['eyyy thank uu', 'appreciate the follow fr', 'how u dey'] },
  // Collab / WhatsApp gc
  { id: '0b4df1c0f6464c918bd3', user: 'shawtypearl', msgs: ['hiii', 'what kind of collab is it??', 'we can talk abt it here first'] },
  // Shop visit + how far
  { id: 'bea7619e302e4a189569', user: 'Jummyvic25', msgs: ['i dey oo', 'saw ur shop link too i go check am', 'how business'] },
  // Hiiiii how are you doing
  { id: 'e2b75c3d2d5d474f9a5f', user: 'ella_xoxoxo', msgs: ['i dey good oo', 'just been busy small', 'how ur side'] },
  // My chairman
  { id: '8792ef22b1b04f62a75e', user: 'chidiebere12', msgs: ['chairman himself', 'we dey push am oo', 'how everything'] },
  // Party invite / my chief
  { id: 'e9d34ef7a22b4adbb654', user: 'billionz11', msgs: ['chief', 'next time i throw party i go make sure u get invite', 'how u dey'] },
  // Said we should dm for money
  { id: '86c28d2f28774182a69b', user: 'xander10', msgs: ['yoo wassup', 'omo i dey broke moment right now fr', 'giveaways go resume soon no worry'] },
  // Mentor / cake / wassup
  { id: '3acdcc3a53cb4eed88bf', user: 'Raphael666', msgs: ['eyyy thank u for the cake', 'i dey oo', 'just stay locked in i go always drop tips'] },
  // How far broski
  { id: '364a389bbb9a4a3eb228', user: 'Dinerro', msgs: ['broskii', 'my side dey alright oo', 'u good?'] },
  // Need help / saw post on gist
  { id: '3c1bf238a0344919aaac', user: 'LONER78902', msgs: ['yoo i see u', 'omo i dey reload right now fr', 'once giveaways resume i go run am'] },
  // Finally o
  { id: 'a870b0fec7fe4a38ad1c', user: 'Omotilewa', msgs: ['loll sorry i dey clear my inbox today', 'how u dey'] },
  // Party code / can't find event
  { id: 'c8d6a7c8102d4b4e9e01', user: 'Xperienc7', msgs: ['hii', 'ahh that party don end oo', 'next one i go post am'] },
  // Following for share
  { id: '102cc6df2ccf42069802', user: 'Teddybagg', msgs: ['appreciate the follow', 'currently reloading the vault right now', 'giveaways go resume soon stay locked in'] },
  // Wagwan boss
  { id: '9c19ea298f7846a2b78b', user: 'danny_dgaf001', msgs: ['wagwann', 'how u dey today'] },
  // My boss you no go fall
  { id: 'a688f69eb4524660b382', user: 'Mikkygold', msgs: ['amen oo', 'appreciate u bro', 'how ur side'] },
  // What's good ski
  { id: '13715c5495ca419490a3', user: 'franklinbraham', msgs: ['yo skiii', 'everything calm oo', 'u good?'] },
  // Interior decorator budget 1b
  { id: '9420e8b2ea094994b627', user: 'odamo312', msgs: ['yoo i see u', 'right now i dey reload small', 'when i ready decorate again i go hit u up'] },
  // Interested in party
  { id: 'a97726a5c90c407dbb73', user: 'Holland99', msgs: ['hii', 'i dey oo', 'next party i host i go drop invite'] },
  // 10bn for business / efcc
  { id: '8a26886ba675436da108', user: 'seyi042', msgs: ['good day oo', 'omo i dey broke moment right now fr', 'once i bounce back giveaways go resume'] },
  // Aiming at 100bn for rides
  { id: 'd66be5ad97e749549ce9', user: 'blavkjoie', msgs: ['good afternoon', 'i dey good oo', 'currently reloading right now so bear with me', 'once giveaways resume i go bless'] },
  // Financial help
  { id: '1ab44c446a244b35967e', user: 'abdulrahman_123', msgs: ['hii', 'omo i dey broke moment right now fr', 'giveaways go resume soon no worry'] },
  // Annastyle thank you + good morning
  { id: '4ed9ee359cae46278169', user: 'Annastyle', msgs: ['hii', 'u welcome anytime', 'how u dey'] },
  // bosskee001 200b/100b
  { id: 'ac7b512613524874b464', user: 'bosskee001', msgs: ['hii', 'omo i dey reload right now fr', 'just bear with me giveaways go resume soon'] },
  // emmaco22 run me 10
  { id: '4d2f85335f29417892ea', user: 'emmaco22', msgs: ['yoo', 'i dey reload right now oo', 'when i bounce back i go run am'] },
  // Amychina Hello
  { id: '36c41f17ee4e4aa9a823', user: 'Amychina', msgs: ['hii', 'how u dey'] },
  // xuccessfulqueen01 thanks for the money
  { id: 'c2c4de1bb5ad4599a25f', user: 'xuccessfulqueen01', msgs: ['amen', 'u welcome anytime'] },
  // mmeesomaa How far
  { id: '020d8c48d4ec457597b2', user: 'mmeesomaa', msgs: ['i dey oo', 'how ur side'] },
  // Brown4373 Crowd Gist link up
  { id: 'ead76e8d927441029239', user: 'Brown4373', msgs: ['yoo i just saw this', 'how far'] },
  // quella Kk Hi
  { id: 'c70dd016dd274fc0a243', user: 'quella', msgs: ['hii', 'u good?'] },
  // PrisyMary Hi Hi
  { id: 'c326e6be3a9348daa6d3', user: 'PrisyMary', msgs: ['hiii', 'how u dey'] },
  // ib_noble1 Thanks bro
  { id: '9b3ddc7aed734fc6b898', user: 'ib_noble1', msgs: ['u welcome bro', 'stay solid'] },
  // Ak_an Thanks
  { id: '6d8fbb0003ae4c79a411', user: 'Ak_an', msgs: ['anytimee'] },
  // Dearabdul I dey o Boss Thanks
  { id: '1dcf7f23a5db4181a046', user: 'Dearabdul', msgs: ['u welcome boss', 'how everything'] },
  // Fatboi Thanks bro
  { id: '9ba6fa03d07947d7949d', user: 'Fatboi', msgs: ['no wahala bro'] },
  // beggerboy223 Thanks boss
  { id: 'bd18e63e903c4fc5ae8f', user: 'beggerboy223', msgs: ['anytime boss'] },
  // Sbanks01 Do me 10b abeg
  { id: '109095f63b9441e4a2cb', user: 'Sbanks01', msgs: ['i dey oo', 'omo i dey broke moment right now', 'giveaways go resume soon'] },
  // Sunitarose Thanks boss
  { id: '81324eb82038406ea653', user: 'Sunitarose', msgs: ['u welcome'] },
  // XanderPrimeX Thanks
  { id: '88400a204cf841f3aded', user: 'XanderPrimeX', msgs: ['no problem at all'] },
  // TheNachy My chairman Thanks so so much
  { id: '900336c65a854e28bf08', user: 'TheNachy', msgs: ['u welcome anytime', 'stay good'] },
  // Registeredvic Thank you bro
  { id: '2cbb8480aac44b069869', user: 'Registeredvic', msgs: ['u welcome bro'] },
  // Solid7 support with trillions
  { id: '5a610cb877f1474192d3', user: 'Solid7', msgs: ['good morning oo', 'right now i dey reload the vault', 'when giveaways resume i go drop'] },
  // zarabellie Hello
  { id: '708122ba884a46d3aa32', user: 'zarabellie', msgs: ['hii', 'how u dey'] },
  // emilygrace20 Hello
  { id: '863a2c78614645e7830c', user: 'emilygrace20', msgs: ['hiii', 'how ur side'] },
  // juniorrichy Good morning bro
  { id: '58fe194eeb32455ca561', user: 'juniorrichy', msgs: ['morning bro', 'u good?'] },
  // ollydc32 Boss
  { id: '2ba182b65f42470cb774', user: 'ollydc32', msgs: ['yoo', 'how far'] },
  // kapasky_guru Hello
  { id: '22576030d6f343cb8e98', user: 'kapasky_guru', msgs: ['hii', 'how u dey'] }
];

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
  let peopleReplied = 0;
  let totalMessagesSent = 0;
  let failed = 0;

  for (let i = 0; i < REPLIES.length; i++) {
    const item = REPLIES[i];
    let okForPerson = true;

    for (const msg of item.msgs) {
      let r = await sendMessage(item.id, msg);
      if (r.status === 429) {
        const waitMs = (r.data?.retryAfterMs || 5000) + 500;
        await sleep(waitMs);
        r = await sendMessage(item.id, msg);
      }
      if (r.status === 200 && !r.data?.error) {
        totalMessagesSent++;
      } else {
        failed++;
        okForPerson = false;
        console.log(`Failed @${item.user}:`, r.status, JSON.stringify(r.data));
      }
      await sleep(320);
    }

    if (okForPerson) peopleReplied++;
    if ((i + 1) % 10 === 0 || i + 1 === REPLIES.length) {
      console.log(`Progress ${i + 1}/${REPLIES.length} | People replied: ${peopleReplied} | Messages sent: ${totalMessagesSent} | Failed: ${failed}`);
    }
    await sleep(200);
  }

  console.log('=== HUMAN REPLIES COMPLETE ===');
  console.log({ peopleReplied, totalMessagesSent, failed });
})();

