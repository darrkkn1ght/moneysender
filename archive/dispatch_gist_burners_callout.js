import fs from 'node:fs';

const STATE_FILE = './gist_callout_state.json';
const LOG_FILE = './gist_callout.log';
const MESSAGE = 'Active in Lagos today? Shoot a message to @milespete in DMs! 💬✨ #LagosGist #LagosLife';

function log(msg) {
  const line = `[${new Date().toLocaleTimeString()}] ${msg}`;
  console.log(line);
  try {
    fs.appendFileSync(LOG_FILE, line + '\n');
  } catch {}
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

function loadState() {
  try {
    return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
  } catch {
    return { posted: {}, failed: {} };
  }
}

function saveState(s) {
  try {
    fs.writeFileSync(STATE_FILE, JSON.stringify(s, null, 2));
  } catch {}
}

async function postGist(cookie, text) {
  try {
    const res = await fetch('https://lagoslife.app/api/gist', {
      method: 'POST',
      headers: {
        'cookie': cookie,
        'content-type': 'application/json',
        'accept': 'application/json',
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      },
      body: JSON.stringify({ action: 'post', text, chip: null })
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  } catch (err) {
    return { ok: false, status: 0, error: err.message };
  }
}

async function main() {
  log('========================================================================');
  log('📢 DISPATCHING LAGOS GIST CALLOUT ACROSS BURNER & 68 FLEET ACCOUNTS');
  log(`💬 Message: "${MESSAGE}"`);
  log('========================================================================');

  // Load candidate accounts from burners and batch files
  const files = [
    './data/campaign_burners.json',
    './data/batch_accounts_64_sessions.json',
    './data/all_82_campaign_senders.json'
  ];

  const candidateMap = new Map();

  for (const f of files) {
    if (fs.existsSync(f)) {
      try {
        const raw = JSON.parse(fs.readFileSync(f, 'utf8'));
        const list = Array.isArray(raw) ? raw : (raw.accounts || Object.values(raw));
        for (const item of list) {
          if (item && item.cookie) {
            const user = (item.user || item.username || item.name || '').toLowerCase();
            // Strictly exclude milespete
            if (user === 'milespete') continue;
            if (!candidateMap.has(item.cookie)) {
              candidateMap.set(item.cookie, {
                username: item.user || item.username || item.name || 'unknown',
                cookie: item.cookie
              });
            }
          }
        }
      } catch {}
    }
  }

  const accounts = Array.from(candidateMap.values());
  log(`📋 Found ${accounts.length} eligible burner/fleet accounts to post.`);

  const state = loadState();

  let successCount = 0;
  let skipCount = 0;
  let failCount = 0;

  for (let i = 0; i < accounts.length; i++) {
    const acc = accounts[i];
    const username = `@${acc.username}`;

    if (state.posted[acc.username] || state.posted[acc.cookie]) {
      skipCount++;
      continue;
    }

    log(`[${i + 1}/${accounts.length}] Publishing from ${username}...`);
    const res = await postGist(acc.cookie, MESSAGE);

    if (res.ok && res.data?.post?.id) {
      log(`   ✅ Live Gist! ID: ${res.data.post.id}`);
      state.posted[acc.username] = {
        at: new Date().toISOString(),
        postId: res.data.post.id
      };
      saveState(state);
      successCount++;
    } else {
      const errMsg = res.data?.error || `Status ${res.status}`;
      log(`   ⚠️ Failed for ${username}: ${errMsg}`);
      state.failed[acc.username] = {
        at: new Date().toISOString(),
        error: errMsg
      };
      saveState(state);
      failCount++;
    }

    // Pacing delay (3.5 seconds between posts)
    await sleep(3500);
  }

  log('========================================================================');
  log(`🎉 GIST DISPATCH RUN COMPLETE:`);
  log(`   ✅ Successful Posts: ${successCount}`);
  log(`   ⏭️ Already Posted (Skipped): ${skipCount}`);
  log(`   ⚠️ Failed: ${failCount}`);
  log('========================================================================');
}

main().catch(e => log('Fatal: ' + e.message));

