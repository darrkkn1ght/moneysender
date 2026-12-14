import fs from 'node:fs';

const RAW_ACCOUNTS = `
1 chinaza_olu Wry9ab9rzuf9! 1791477666964 2026-10-08 09:41 2 tayoobi W8w1yc7l57af9! 1791477668075 2026-10-08 09:41 3 Preciousokoyex W3xuai6yhz9r9! 1791477669073 2026-10-08 09:41 4 Keminwosu0 Wyk30xp197ea9! 1791477670099 2026-10-08 09:41 5 chukwuemekaX Wi8yqfuqjlo89! 1791477671030 2026-10-08 09:41 6 chinazamensah Wgi84wdu0g659! 1791477672109 2026-10-08 09:41 7 DeleOye22 W0mpuise1suen9! 1791477673004 2026-10-08 09:41 8 Ronke39 Wjys8pjmu02o9! 1791477674070 2026-10-08 09:41 9 Funkeomotola2 Wmp9y84xx6w9! 1791477675858 2026-10-08 09:41 10 ronkedanjuma Wad4cj8te0xs9! 1791477676843 2026-10-08 09:41 11 bukolanwosu123 Wskf7l7zhh9! 1791477678275 2026-10-08 09:41 12 Divineomo0 W5t579xf51kf9! 1791477679242 2026-10-08 09:41 13 oluwaseunyus7 Wqrs65linwcj9! 1791477680278 2026-10-08 09:41 14 chinazaIbrahim123 W52lhzybd489! 1791477681758 2026-10-08 09:41 15 GiftNwachukwu2026 Wy4tkus2m3ve9! 1791477682816 2026-10-08 09:41 16 Success_Nwosu Wux4l1qigzyl9! 1791477684069 2026-10-08 09:41 17 chinazanwosu007 Wek437qix06b9! 1791477685400 2026-10-08 09:41 18 Obiolu_x W8npdz1yh8hn9! 1791477686258 2026-10-08 09:41 19 Uche_omotola Wodu3bt2nfhd9! 1791477687343 2026-10-08 09:41 20 RonkeBello01 W9fnq88bt8499! 1791477688401 2026-10-08 09:41# Username (u) Password (p) Timestamp (at) / Date 21 Precious_ibrahim Wev0f4nzgjjm9! 1791477689338 2026-10-08 09:41 22 Zainab_ogundele Wovii6gs5b7q9! 1791477690360 2026-10-08 09:41 23 ObiEgwu2026 W8ixs4njk0sl9! 1791477691342 2026-10-08 09:41 24 nnamdi_chukwu Wkr6ri9u2nt9! 1791477692787 2026-10-08 09:41 25 NkechiObi0 W8i0qfzx5xc89! 1791477693739 2026-10-08 09:41 26 GiftAdebayo2025 Wuzk1s6gv2u9! 1791477694676 2026-10-08 09:41 27 ifeoma_x Wjrr3nl3yk29! 1791477695772 2026-10-08 09:41 28 chinazabal_x W9abv7uugzw89! 1791477698108 2026-10-08 09:41 29 Oluwaseunoko22 Wrj2yweuc5cs9! 1791477699537 2026-10-08 09:41 30 preciousogundele Wvn99yozbmv9! 1791477700572 2026-10-08 09:41 31 Blessingezeani007 Wtdyki1zser9! 1791477701906 2026-10-08 09:41 32 Divineomo1 W1hm31cufw0h9! 1791477703057 2026-10-08 09:41 33 Zainab62 Wsj3lanzfbfr9! 1791477704541 2026-10-08 09:41 34 Gift_Nwachukwu Wdgl7hhjbmw9! 1791477706539 2026-10-08 09:41 35 EmekaUch_1 Wg958kw7zpqt9! 1791477707529 2026-10-08 09:41 36 DamilolaBalogun_01 Wlmxze00flt9! 1791477708720 2026-10-08 09:41 37 Zainab_Adeyemi W5tqoqwixhgj9! 1791477710077 2026-10-08 09:41 38 Folake_Obi Wu35mmpc9gti9! 1791477711919 2026-10-08 09:41 39 marvelouseze Wei6fplutqpb9! 1791477712917 2026-10-08 09:41 40 TayoAde_01 W7ye7qozrckr9! 1791477716634 2026-10-08 09:41 41 Obi_Oyelaran Wj3yfapodleh9! 1791477717761 2026-10-08 09:41 42 Chinedu16 Wv5696u47xq9! 1791477718997 2026-10-08 09:41# Username (u) Password (p) Timestamp (at) / Date 43 Ronke82 Wbk6t62xbqob9! 1791477720314 2026-10-08 09:42 44 Bisi_olaniyi W5kxzb5gb30u9! 1791477721710 2026-10-08 09:42 45 olasuleiman07 Wh1wp14ktbdr9! 1791477723108 2026-10-08 09:42 46 Oluwaseun84 Wof3l6scg7t89! 1791477724332 2026-10-08 09:42 47 bamidele30 W0ay6vt1q6ign9! 1791477725236 2026-10-08 09:42 48 NkechiAdebayo2025 W66v2rtibbhq9! 1791477726241 2026-10-08 09:42 49 chiamakamusa W9q5ad6idw7n9! 1791477727172 2026-10-08 09:42 50 Oluwaseun_Nwachukwu Wpcuqm9ta159! 1791477728449 2026-10-08 09:42 51 divinenwosu Ws0zvsfx0od9! 1791477729614 2026-10-08 09:42 52 DivineOka_01 Wynx1ypgg1p99! 1791477730593 2026-10-08 09:42 53 Tunde_olu Wli7k1j0k3nm9! 1791477731515 2026-10-08 09:42 54 Oluwaseunokoye_01 Wz4f6yzjy5oe9! 1791477732478 2026-10-08 09:42 55 folakechukwu W20bw8tuj6d19! 1791477733440 2026-10-08 09:42 56 Femiomotola2 Wcl17dwam32v9! 1791477734454 2026-10-08 09:42 57 bolanwankwo Wkjshrhmmfu9! 1791477735793 2026-10-08 09:42 58 Success92 Wo5jmod3njtk9! 1791477736700 2026-10-08 09:42 59 Kelechisuleiman1 Wlvuuesjjtr9! 1791477737661 2026-10-08 09:42 60 Ronkeola_1 Wa5kc3rj75hu9! 1791477738574 2026-10-08 09:42 61 UcheOyelaranx Wn3b8eryk169! 1791477740286 2026-10-08 09:42 62 Ayo_musa W2ni592o1c6l9! 1791477741174 2026-10-08 09:42 63 Chidi_nwosu Wog1t9buu5ms9! 1791477742057 2026-10-08 09:42 64 Amaka_Ibrahim Wtgzusohfk2n9! 1791477743054 2026-10-08 09:42
`;

const LLDC_ID = 'b80b966fbd6d4e81a6e1';
const ELECTIONS = [
  { id: '7837a00e02014050aa04', state: 'lagos' },
  { id: '54e3897a973143a2bdb3', state: 'ph' },
  { id: '0225dcd378964806bc62', state: 'abuja' }
];

const sleep = ms => new Promise(r => setTimeout(r, ms));

function parseAccounts(raw) {
  const cleaned = raw.replace(/#\s*Username\s*\(u\)\s*Password\s*\(p\)\s*Timestamp\s*\(at\)\s*\/\s*Date/gi, ' ');
  const regex = /([A-Za-z0-9_]+)\s+(W[A-Za-z0-9!]+)\s+(\d{13})/g;
  const list = [];
  let match;
  while ((match = regex.exec(cleaned)) !== null) {
    list.push({
      username: match[1],
      password: match[2],
      createdAt: Number(match[3])
    });
  }
  return list;
}

function extractCookies(res) {
  const setCookies = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  const parts = [];
  for (const sc of setCookies) {
    const kv = sc.split(';')[0].trim();
    if (kv) parts.push(kv);
  }
  return parts.join('; ');
}

async function processAccount(acc, idx, total) {
  try {
    // 1. Login
    const loginRes = await fetch('https://lagoslife.app/api/auth/login', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json',
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      },
      body: JSON.stringify({ username: acc.username, password: acc.password })
    });

    const loginData = await loginRes.json().catch(() => ({}));
    const cookie = extractCookies(loginRes);

    if (!loginRes.ok || !cookie) {
      console.log(`❌ [${idx + 1}/${total}] @${acc.username} Login failed (${loginRes.status}): ${loginData.error || 'No cookie'}`);
      return { ...acc, ok: false, error: loginData.error || `HTTP ${loginRes.status}` };
    }

    // 2. Join LLDC Party
    const joinRes = await fetch('https://lagoslife.app/api/parties', {
      method: 'POST',
      headers: {
        cookie,
        'content-type': 'application/json',
        accept: 'application/json',
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      },
      body: JSON.stringify({ op: 'join', party: LLDC_ID })
    });
    const joinData = await joinRes.json().catch(() => ({}));

    // 3. Also test /api/parties/vote without captcha or see response
    const voteRes = await fetch('https://lagoslife.app/api/parties/vote', {
      method: 'POST',
      headers: {
        cookie,
        'content-type': 'application/json',
        accept: 'application/json',
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      },
      body: JSON.stringify({ election: '7837a00e02014050aa04', party: LLDC_ID })
    });
    const voteData = await voteRes.json().catch(() => ({}));

    console.log(`✅ [${idx + 1}/${total}] @${acc.username} | Logged In | Join LLDC (${joinRes.status}): ${joinData.ok ? 'JOINED!' : (joinData.error || JSON.stringify(joinData))} | Vote (${voteRes.status}): ${voteData.ok ? 'VOTED!' : (voteData.error || JSON.stringify(voteData))}`);

    return {
      username: acc.username,
      password: acc.password,
      uid: loginData.user?.id || loginData.id,
      cookie,
      joinedLLDC: joinRes.ok,
      joinResp: joinData,
      voted: voteRes.ok,
      voteResp: voteData,
      ok: true
    };
  } catch (e) {
    console.log(`⚠️ [${idx + 1}/${total}] @${acc.username} Error: ${e.message}`);
    return { ...acc, ok: false, error: e.message };
  }
}

async function main() {
  const parsed = parseAccounts(RAW_ACCOUNTS);
  console.log(`================================================================`);
  console.log(`🚀 PARSED ${parsed.length} ACCOUNTS — LOGGING IN, JOINING LLDC & VOTING`);
  console.log(`================================================================`);

  const results = [];
  const CONCURRENCY = 6;

  for (let i = 0; i < parsed.length; i += CONCURRENCY) {
    const batch = parsed.slice(i, i + CONCURRENCY);
    const batchResults = await Promise.all(
      batch.map((acc, bIdx) => processAccount(acc, i + bIdx, parsed.length))
    );
    results.push(...batchResults);
    fs.writeFileSync('./data/batch_accounts_64_sessions.json', JSON.stringify(results, null, 2));
    await sleep(1200);
  }

  const okLogins = results.filter(r => r.ok).length;
  const okJoined = results.filter(r => r.joinedLLDC).length;
  const okVoted = results.filter(r => r.voted).length;

  console.log(`================================================================`);
  console.log(`🎉 BATCH 1 COMPLETE!`);
  console.log(`   • Logged In & Cookies Saved: ${okLogins}/${parsed.length}`);
  console.log(`   • Joined LLDC: ${okJoined}/${parsed.length}`);
  console.log(`   • Voted LLDC: ${okVoted}/${parsed.length}`);
  console.log(`================================================================`);
}

main().catch(console.error);

