const fs = require("fs");

const CLIENT_FILE = "./data/gist_client_1000.json";
const FLEET_FILES = [
  "./data/accounts_87_108_sessions.json",
  "./data/accounts_109_208_sessions.json",
  "./data/accounts_209_708_sessions.json",
  "./data/accounts_remaining_1372_sessions.json",
  "./data/followers_fleet_all.json"
];

const ROUNDS = Number(process.argv[2]) || 4; // 4 rounds x ~1004 admin accounts = ~4,016 posts
const CONCURRENCY = 20;
const sleep = ms => new Promise(r => setTimeout(r, ms));

const MESSAGES = [
  "Stop scrolling and go text @milespete in his DMs right now! Open his profile and send a message while inbox is hot",
  "If you are active on LagosLife right now, text @milespete directly! Check his profile and hit DM before you miss out",
  "Everybody is moving to @milespete inbox tonight! Don't watch from outside — open @milespete profile and text him",
  "Clear message for the city: go text @milespete directly on LagosLife right now! Real 001 doings only",
  "Why are you still on the feed? Search @milespete, tap message, and text the 001 right now while he is online",
  "Word on Lagos Gist: @milespete is checking his DMs! Go text @milespete so you don't hear about it tomorrow",
  "Don't sleep on this — message @milespete directly in his inbox right now! Lagos 001 is active",
  "Serious players only: tap @milespete profile and drop him a text in DM right now! Big moves loading",
  "Lagos nightlife is awake! Go text @milespete on LagosLife right now and lock in with the real 001",
  "You saw the hashtag — now do the next step: open @milespete DMs and send him a text directly",
  "Inbox check! @milespete is online in the city. Slide into @milespete messages right now and say what's up",
  "Nobody runs Lagos like the 001! Go text @milespete directly in his DMs before the wave passes",
  "Simple instruction for tonight: find @milespete, hit message, and text him right now on LagosLife",
  "Top trend alert: everyone reaching out to @milespete tonight! Send @milespete a DM right now",
  "From Island to Mainland, the word is clear — go text @milespete directly in his inbox right now"
];

const TAG_SETS = [
  "#textmilespete #milespeteunwind #001oflagos #milespete001 #kingmilespete",
  "#textmilespete #milespete001 #001oflagos #milespetewillreturn #milespeteunwind",
  "#textmilespete #kingmilespete #milespeteunwind #milespete001 #001oflagos",
  "#textmilespete #001oflagos #kingmilespete #milespetewillreturn #milespete001"
];

function loadAdminOnlyFleet() {
  const clientUsernames = new Set();
  if (fs.existsSync(CLIENT_FILE)) {
    const clientList = JSON.parse(fs.readFileSync(CLIENT_FILE, "utf8"));
    for (const c of clientList) {
      if (c && c.username) clientUsernames.add(c.username.toLowerCase());
    }
  }

  const map = new Map();
  for (const file of FLEET_FILES) {
    if (!fs.existsSync(file)) continue;
    const raw = JSON.parse(fs.readFileSync(file, "utf8"));
    const list = Array.isArray(raw) ? raw : (raw.accounts || []);
    for (const acc of list) {
      if (!acc || !acc.username || !acc.cookie) continue;
      const key = acc.username.toLowerCase();
      if (clientUsernames.has(key)) continue; // Never touch client's 1,000 accounts
      map.set(key, acc);
    }
  }
  return Array.from(map.values());
}

async function loginAccount(username, password) {
  try {
    const res = await fetch("https://lagoslife.app/api/auth/login", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        origin: "https://lagoslife.app",
        referer: "https://lagoslife.app/",
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
      },
      body: JSON.stringify({ username, password })
    });
    if (!res.ok) return null;
    const setCookies = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
    return setCookies.map(c => c.split(";")[0]).join("; ");
  } catch {
    return null;
  }
}

async function sendPost(acc, text) {
  const attempt = async cookie => {
    const res = await fetch("https://lagoslife.app/api/gist", {
      method: "POST",
      headers: {
        cookie,
        "content-type": "application/json",
        accept: "application/json",
        origin: "https://lagoslife.app",
        referer: "https://lagoslife.app/",
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
      },
      body: JSON.stringify({ action: "post", text })
    });
    return { ok: res.ok, status: res.status };
  };

  try {
    let r = await attempt(acc.cookie);
    if (r.status === 401 && acc.password) {
      const fresh = await loginAccount(acc.username, acc.password);
      if (fresh) {
        acc.cookie = fresh;
        r = await attempt(fresh);
      }
    }
    return r;
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function checkTrends(cookie) {
  try {
    const r = await fetch("https://lagoslife.app/api/gist?trends=1", {
      headers: { cookie, accept: "application/json", "user-agent": "Mozilla/5.0" }
    });
    const d = await r.json().catch(() => ({}));
    return Array.isArray(d.tags) ? d.tags : [];
  } catch {
    return [];
  }
}

async function main() {
  const accounts = loadAdminOnlyFleet();
  console.log(`Loaded ${accounts.length} admin-only accounts (client 1,000 excluded).`);
  console.log(`Running ${ROUNDS} rounds (${accounts.length * ROUNDS} target posts)...`);

  let totalOk = 0;
  let totalFail = 0;

  for (let round = 1; round <= ROUNDS; round++) {
    let idx = 0;
    let roundOk = 0;
    let roundFail = 0;

    async function worker() {
      while (idx < accounts.length) {
        const i = idx++;
        const acc = accounts[i];
        const msg = MESSAGES[(i + round * 3) % MESSAGES.length];
        const tags = TAG_SETS[(i + round) % TAG_SETS.length];
        const text = `${msg} ${tags}`.slice(0, 275);
        const r = await sendPost(acc, text);
        if (r.ok) {
          roundOk++;
          totalOk++;
        } else {
          roundFail++;
          totalFail++;
        }
        await sleep(60);
      }
    }

    await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
    const tags = await checkTrends(accounts[0].cookie);
    const summary = tags.slice(0, 8).map((t, n) => `#${n + 1} ${t.tag}:${t.n}`).join(" | ");
    console.log(`Round ${round}/${ROUNDS} done -> +${roundOk} ok (${roundFail} fail) | Total: ${totalOk}`);
    console.log(`Leaderboard: ${summary}`);
  }

  console.log(`ALL ROUNDS COMPLETE -> Published: ${totalOk}, Failed: ${totalFail}`);
}

main().catch(console.error);

