const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');
const puppeteer = require('puppeteer-core');

const CHROME_PATH = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PASSWORD = process.env.SIGNUP_PASSWORD || 'A12d3f4g5h6';
const SLOTS = Math.max(1, Math.min(6, Number(process.env.SLOTS || 4)));
const USERNAMES_FILE = path.join(__dirname, 'signup_usernames.txt');
const OUT_TXT = path.join(__dirname, 'created_accounts.txt');
const OUT_JSON = path.join(__dirname, 'created_accounts.json');

const EMAIL_DOMAINS = ['gmail.com', 'yahoo.com', 'outlook.com', 'icloud.com', 'proton.me', 'mail.com'];
const FIRST_WORDS = ['tunde', 'segun', 'chidi', 'kemi', 'bola', 'zainab', 'femi', 'amaka', 'dare', 'yemi', 'sadiq', 'ifeanyi', 'tobi', 'korede', 'damilola', 'ifeoma', 'gbenga', 'kunle', 'temi', 'ayo', 'nosa', 'efosa', 'ebuka', 'chinedu', 'sola', 'wale', 'bisi', 'ronke', 'deji', 'lara', 'eniola', 'ore', 'fisayo', 'kayode', 'seun', 'funke', 'omolara', 'ini', 'ubong', 'etim', 'kofi', 'kwame', 'ama', 'adjoa', 'kojo', 'yaa', 'mansa', 'sule', 'amina', 'farida'];
const SECOND_WORDS = ['vibes', 'wave', 'gold', 'spark', 'flash', 'nova', 'blaze', 'pulse', 'zen', 'lux', 'prime', 'royal', 'ace', 'star', 'drip', 'crown', 'glow', 'swift', 'bold', 'pure', 'rich', 'flex', 'king', 'boss', 'chief', 'pro', 'mint', 'sky', 'reef', 'jade', 'opal', 'onyx', 'storm', 'drift', 'echo', 'peak', 'edge', 'core', 'flux', 'halo'];

function randomCreativeEmail(username) {
  const dom = process.env.SIGNUP_EMAIL_DOMAIN || EMAIL_DOMAINS[Math.floor(Math.random() * EMAIL_DOMAINS.length)];
  const w1 = FIRST_WORDS[Math.floor(Math.random() * FIRST_WORDS.length)];
  const w2 = SECOND_WORDS[Math.floor(Math.random() * SECOND_WORDS.length)];
  const num = Math.floor(1000 + Math.random() * 8999);
  const tag = Math.random().toString(36).slice(2, 5);
  return `${w1}.${w2}${tag}${num}@${dom}`;
}

function generateUniqueUsername(taken) {
  for (let i = 0; i < 100; i++) {
    const w1 = FIRST_WORDS[Math.floor(Math.random() * FIRST_WORDS.length)];
    const w2 = SECOND_WORDS[Math.floor(Math.random() * SECOND_WORDS.length)];
    const sep = Math.random() < 0.45 ? '_' : '';
    const num = Math.floor(100 + Math.random() * 8999);
    const cap = Math.random() < 0.5 ? w1[0].toUpperCase() + w1.slice(1) : w1;
    const candidate = `${cap}${sep}${w2}${num}`;
    if (!taken.has(candidate.toLowerCase())) {
      taken.add(candidate.toLowerCase());
      return candidate;
    }
  }
  const fallback = 'll_' + Math.random().toString(36).slice(2, 8) + Math.floor(100 + Math.random() * 900);
  taken.add(fallback.toLowerCase());
  return fallback;
}

function loadCreated() {
  const done = new Set();
  let list = [];
  if (fs.existsSync(OUT_JSON)) {
    try {
      list = JSON.parse(fs.readFileSync(OUT_JSON, 'utf8')) || [];
      for (const a of list) {
        if (a?.username) done.add(a.username.toLowerCase());
      }
    } catch { }
  }
  return { done, list };
}

let saveLock = Promise.resolve();
function saveAccountSafe(record) {
  saveLock = saveLock.then(() => {
    const { list } = loadCreated();
    if (!list.some((x) => x.username.toLowerCase() === record.username.toLowerCase())) {
      list.push(record);
      fs.writeFileSync(OUT_JSON, JSON.stringify(list, null, 2));
      fs.appendFileSync(OUT_TXT, `${record.username} | ${record.password} | ${record.email} | ${record.uid || ''}\n`);
    }
  });
  return saveLock;
}

async function fillSignupForm(page, { username, email, password }) {
  const setNativeVal = async (selector, val) => {
    await page.evaluate(({ sel, v }) => {
      const el = document.querySelector(sel);
      if (!el) return;
      const desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
      desc.set.call(el, v);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }, { sel: selector, v: val });
  };

  // Step 0 -> Step 1: dismiss cookie banner & open signup wizard (#signup-name)
  let step1Ready = false;
  for (let attempt = 0; attempt < 30; attempt++) {
    const ready = await page.evaluate(() => {
      const btns = [...document.querySelectorAll('button, a, [role="button"]')];
      const accept = btns.find((b) => /^accept$/i.test((b.textContent || '').trim()));
      if (accept) accept.click();
      const nameEl = document.querySelector('#signup-name');
      if (nameEl && nameEl.offsetParent !== null) return true;
      const signup = btns.find((b) => /^sign\s*up(\s*free)?$/i.test((b.textContent || '').trim()));
      if (signup) signup.click();
      return false;
    }).catch(() => false);
    if (ready) {
      step1Ready = true;
      break;
    }
    await new Promise((r) => setTimeout(r, 350));
  }

  if (!step1Ready) {
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 20000 }).catch(() => { });
    for (let attempt = 0; attempt < 15; attempt++) {
      const ready = await page.evaluate(() => {
        const btns = [...document.querySelectorAll('button, a, [role="button"]')];
        const accept = btns.find((b) => /^accept$/i.test((b.textContent || '').trim()));
        if (accept) accept.click();
        const nameEl = document.querySelector('#signup-name');
        if (nameEl && nameEl.offsetParent !== null) return true;
        const signup = btns.find((b) => /^sign\s*up(\s*free)?$/i.test((b.textContent || '').trim()));
        if (signup) signup.click();
        return false;
      }).catch(() => false);
      if (ready) break;
      await new Promise((r) => setTimeout(r, 350));
    }
  }

  // Step 1 of 3: Name & Username -> Next
  await setNativeVal('#signup-name', username);
  await setNativeVal('input[name="username"]', username);
  await new Promise((r) => setTimeout(r, 200));
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find((x) => /^next$/i.test((x.textContent || '').trim()));
    if (b) b.click();
  });

  // Step 2 of 3: Birthday wheel picker (.vt-wheel-col) -> Next -> "Yes, that's right"
  for (let i = 0; i < 25; i++) {
    const hasWheels = await page.evaluate(() => {
      const cols = document.querySelectorAll('.vt-wheel-col');
      return cols.length >= 3 && cols[2].querySelectorAll('[role="option"]').length > 5;
    }).catch(() => false);
    if (hasWheels) break;
    await new Promise((r) => setTimeout(r, 200));
  }
  await new Promise((r) => setTimeout(r, 350));

  const day = String(2 + Math.floor(Math.random() * 26));
  const months = ['Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const month = months[Math.floor(Math.random() * months.length)];
  const year = String(1992 + Math.floor(Math.random() * 12));
  const targets = [day, month, year];

  for (let colIdx = 0; colIdx < 3; colIdx++) {
    const coords = await page.evaluate(({ idx, target }) => {
      const cols = [...document.querySelectorAll('.vt-wheel-col')];
      const col = cols[idx];
      if (!col) return null;
      const opt = [...col.querySelectorAll('[role="option"]')].find((o) => (o.textContent || '').trim() === target);
      if (!opt) return null;
      const cRect = col.getBoundingClientRect();
      const oRect = opt.getBoundingClientRect();
      col.scrollTop += (oRect.top + oRect.height / 2) - (cRect.top + cRect.height / 2);
      col.dispatchEvent(new Event('scroll', { bubbles: true }));
      const r = opt.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }, { idx: colIdx, target: targets[colIdx] }).catch(() => null);

    await new Promise((r) => setTimeout(r, 180));
    if (coords && coords.x > 0 && coords.y > 0) {
      const finalCoords = await page.evaluate(({ idx, target }) => {
        const col = document.querySelectorAll('.vt-wheel-col')[idx];
        const opt = col && [...col.querySelectorAll('[role="option"]')].find((o) => (o.textContent || '').trim() === target);
        if (!opt) return null;
        const r = opt.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      }, { idx: colIdx, target: targets[colIdx] }).catch(() => coords);
      if (finalCoords) {
        await page.mouse.click(finalCoords.x, finalCoords.y).catch(() => { });
      }
    }
    await new Promise((r) => setTimeout(r, 120));
  }

  await new Promise((r) => setTimeout(r, 200));
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find((x) => /^next$/i.test((x.textContent || '').trim()));
    if (b) b.click();
  });

  for (let i = 0; i < 20; i++) {
    const clickedConfirm = await page.evaluate(() => {
      const b = [...document.querySelectorAll('button')].find((x) => /yes,\s*that.?s\s*right/i.test((x.textContent || '').trim()));
      if (b && b.offsetParent !== null) {
        b.click();
        return true;
      }
      return false;
    }).catch(() => false);
    if (clickedConfirm) break;
    await new Promise((r) => setTimeout(r, 200));
  }

  // Step 3 of 3: Password, Email, Terms checkbox & scroll to Turnstile / "Sign up · it's free"
  for (let i = 0; i < 25; i++) {
    const hasPw = await page.evaluate(() => {
      const pw = document.querySelector('#signup-password, input[type="password"]');
      return Boolean(pw && pw.offsetParent !== null);
    }).catch(() => false);
    if (hasPw) break;
    await new Promise((r) => setTimeout(r, 200));
  }

  await setNativeVal('#signup-password', password);
  await setNativeVal('#signup-email', email);
  await page.evaluate(() => {
    const btns = [...document.querySelectorAll('button')];
    const accept = btns.find((b) => /^accept$/i.test((b.textContent || '').trim()));
    if (accept) accept.click();
    const cb = document.querySelector('input[type="checkbox"]');
    if (cb && !cb.checked) cb.click();
    window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' });
    const sub = btns.find((b) => /sign\s*up/i.test((b.textContent || '').trim()) && b.offsetParent !== null);
    if (sub) sub.scrollIntoView({ block: 'end' });
  }).catch(() => { });
}

(async () => {
  if (!fs.existsSync(CHROME_PATH)) {
    console.error('Chrome not found at:', CHROME_PATH);
    process.exit(1);
  }

  const fileUsernames = fs.existsSync(USERNAMES_FILE)
    ? fs.readFileSync(USERNAMES_FILE, 'utf8').split(/\r?\n/).map((s) => s.trim()).filter(Boolean)
    : [];
  const { done } = loadCreated();
  const queue = fileUsernames.filter((u) => !done.has(u.toLowerCase()));
  const taken = new Set([...done, ...queue.map((u) => u.toLowerCase())]);
  const knownPlayersFile = path.join(__dirname, '..', 'wedding-dm-bot', 'data', 'players_12k.txt');
  if (fs.existsSync(knownPlayersFile)) {
    try {
      for (const line of fs.readFileSync(knownPlayersFile, 'utf8').split(/\r?\n/)) {
        const clean = line.trim().replace(/^@/, '').toLowerCase();
        if (clean) taken.add(clean);
      }
    } catch { }
  }
  let createdCount = 0;

  const nextUsername = () => {
    if (queue.length > 0) return queue.shift();
    return generateUniqueUsername(taken);
  };

  console.log(`Starting ${SLOTS} persistent fast Chrome windows! (${done.size} already created, ${queue.length} queued, auto-generating more).`);
  console.log('Press Ctrl+C here to stop anytime.\n');

  const runSlot = async (slotIdx) => {
    const port = 9300 + slotIdx;
    const winWidth = SLOTS >= 4 ? 360 : 465;
    const posX = slotIdx * (SLOTS >= 4 ? 365 : 470);
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), `ll-persist-${slotIdx}-`));

    const chromeProc = spawn(CHROME_PATH, [
      `--user-data-dir=${tmpDir}`,
      `--remote-debugging-port=${port}`,
      `--window-position=${posX},0`,
      `--window-size=${winWidth},850`,
      '--no-first-run',
      '--no-default-browser-check',
      'https://vatarverse.com/'
    ], { stdio: 'ignore', detached: false });

    let browser = null;
    for (let t = 0; t < 35; t++) {
      try {
        browser = await puppeteer.connect({ browserURL: `http://127.0.0.1:${port}`, defaultViewport: null });
        break;
      } catch {
        await new Promise((r) => setTimeout(r, 200));
      }
    }
    if (!browser) {
      console.error(`[Slot ${slotIdx + 1}] Failed to connect to Chrome.`);
      try { chromeProc.kill(); } catch { }
      return;
    }

    const pages = await browser.pages();
    const page = pages[0] || (await browser.newPage());
    const cdp = await page.target().createCDPSession();

    await page.evaluateOnNewDocument(() => {
      setInterval(() => {
        for (const b of document.querySelectorAll('button')) {
          if (/^accept$/i.test((b.textContent || '').trim())) {
            b.click();
          }
        }
      }, 200);
    });

    await page.setRequestInterception(true).catch(() => { });
    page.on('request', (req) => {
      const url = req.url();
      const rt = req.resourceType();
      if (!url.includes('cloudflare') && (rt === 'media' || rt === 'image' || /\.(glb|gltf|mp3|wav|mp4|webm|ogg)(\?|$)/i.test(url))) {
        return req.abort().catch(() => { });
      }
      return req.continue().catch(() => { });
    });

    let currentResolver = null;
    browser.on('disconnected', () => { if (currentResolver) currentResolver({ status: 'CLOSED' }); });
    page.on('response', async (res) => {
      try {
        if (currentResolver && res.url().includes('/api/auth/register') && res.request().method() === 'POST' && res.ok()) {
          const body = await res.json().catch(() => ({}));
          const cookies = await page.cookies();
          const cookieStr = cookies.map((c) => `${c.name}=${c.value}`).join('; ');
          const r = currentResolver;
          currentResolver = null;
          r({ status: 'REGISTERED', uid: body?.user?.id || null, cookie: cookieStr });
        }
      } catch { }
    });

    while (true) {
      const username = nextUsername();
      const email = randomCreativeEmail(username);
      const dob = '1997-05-14';

      const outcomePromise = new Promise((resolve) => { currentResolver = resolve; });
      await fillSignupForm(page, { username, email, password: PASSWORD, dob });
      console.log(`[Slot ${slotIdx + 1}] Ready: ${username} (${email}) -> Click Turnstile once (auto-submits & confirms)!`);

      // Watch for human-completed Turnstile token -> auto-click Create account & Confirm modal
      const submitTimer = setInterval(() => {
        page.evaluate(() => {
          const cf = document.querySelector('input[name="cf-turnstile-response"]');
          const hasToken = Boolean(cf && cf.value && cf.value.trim().length > 10);
          const btns = [...document.querySelectorAll('button')].filter((b) => b.offsetParent !== null && !b.disabled);
          const confirmBtn = btns.find((b) => /^confirm\b|yes,?\s*confirm/i.test((b.textContent || '').trim()));
          if (confirmBtn && !confirmBtn.dataset.llClicked) {
            confirmBtn.dataset.llClicked = '1';
            confirmBtn.click();
            return;
          }
          if (hasToken) {
            const createBtn = btns.find((b) => /create\s*account/i.test((b.textContent || '').trim()));
            if (createBtn && !createBtn.dataset.llClicked) {
              createBtn.dataset.llClicked = '1';
              createBtn.click();
              setTimeout(() => { delete createBtn.dataset.llClicked; }, 3000);
            }
          }
        }).catch(() => { });
      }, 300);

      const outcome = await outcomePromise;
      clearInterval(submitTimer);
      if (outcome.status === 'CLOSED') break;

      await saveAccountSafe({
        username,
        password: PASSWORD,
        email,
        uid: outcome.uid,
        cookie: outcome.cookie,
        createdAt: new Date().toISOString()
      });
      createdCount++;
      console.log(`✅ [Slot ${slotIdx + 1}] Saved ${username} (session total: ${createdCount}) -> created_accounts.txt`);

      // Instantly reset session in-place without closing/reopening Chrome!
      await cdp.send('Network.clearBrowserCookies').catch(() => { });
      await page.evaluate(() => { try { localStorage.clear(); sessionStorage.clear(); } catch { } }).catch(() => { });
      await page.goto('https://vatarverse.com/', { waitUntil: 'domcontentloaded', timeout: 20000 }).catch(() => { });
    }

    try { chromeProc.kill(); } catch { }
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch { }
  };

  await Promise.all(Array.from({ length: SLOTS }, (_, idx) => runSlot(idx)));
})();
