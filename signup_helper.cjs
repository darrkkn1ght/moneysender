const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');
const puppeteer = require('puppeteer-core');

const CHROME_PATH = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const FIXED_PASSWORD = process.env.SIGNUP_PASSWORD || '';
const SLOTS = Math.max(1, Math.min(6, Number(process.env.SLOTS || 4)));
const USERNAMES_FILE = path.join(__dirname, 'signup_usernames.txt');
const PROXIES_FILE = path.join(__dirname, 'proxies.txt');
const OUT_TXT = path.join(__dirname, 'created_accounts.txt');
const OUT_JSON = path.join(__dirname, 'created_accounts.json');

function generateStrongPassword() {
  if (FIXED_PASSWORD) return FIXED_PASSWORD;
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnpqrstuvwxyz';
  const digits = '23456789';
  const syms = '@#$!._';
  const pick = (s) => s[Math.floor(Math.random() * s.length)];
  const len = 10 + Math.floor(Math.random() * 4);
  let chars = [pick(upper), pick(lower), pick(digits), pick(syms)];
  const all = upper + lower + digits;
  while (chars.length < len) chars.push(pick(all));
  for (let i = chars.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

function loadProxies() {
  const fromEnv = (process.env.SIGNUP_PROXIES || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (fromEnv.length) return fromEnv;
  if (fs.existsSync(PROXIES_FILE)) {
    return fs.readFileSync(PROXIES_FILE, 'utf8').split(/\r?\n/).map((s) => s.trim()).filter((s) => s && !s.startsWith('#'));
  }
  return [];
}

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

const SURNAMES = ['ade', 'olu', 'okafor', 'balogun', 'lawal', 'ibrahim', 'bello', 'musa', 'eze', 'obi', 'danjuma', 'adeyemi', 'sanni', 'kola', 'taiwo', 'kehinde', 'ajayi', 'akindele', 'ogundele', 'nwosu', 'chukwu', 'uzor', 'abubakar', 'yakubu', 'garba', 'hassan', 'usman', 'audu', 'ogbonna', 'nnamdi'];

function generateUniqueUsername(taken) {
  for (let i = 0; i < 120; i++) {
    const w1 = FIRST_WORDS[Math.floor(Math.random() * FIRST_WORDS.length)];
    const w2 = SECOND_WORDS[Math.floor(Math.random() * SECOND_WORDS.length)];
    const sur = SURNAMES[Math.floor(Math.random() * SURNAMES.length)];
    const style = Math.floor(Math.random() * 4);
    let candidate = '';
    if (style === 0) {
      // Natural first + surname + 3-digit number
      const num = String(100 + Math.floor(Math.random() * 899));
      const sep = Math.random() < 0.45 ? '_' : '';
      candidate = `${w1}${sep}${sur}${num}`;
    } else if (style === 1) {
      // Capitalized first + birth-year + 3-digit suffix
      const yr = String(94 + Math.floor(Math.random() * 12));
      candidate = `${w1[0].toUpperCase()}${w1.slice(1)}${yr}${Math.random() < 0.4 ? '_' : ''}${Math.floor(100 + Math.random() * 899)}`;
    } else if (style === 2) {
      // Casual lowercase handle + 4 digits
      const num = Math.floor(1000 + Math.random() * 8999);
      candidate = `${w1}${w2}${num}`;
    } else {
      // Initial + surname + 4 digits
      const num = Math.floor(1000 + Math.random() * 8999);
      candidate = `${w1[0]}${sur}_${num}`;
    }
    if (!taken.has(candidate.toLowerCase())) {
      taken.add(candidate.toLowerCase());
      return candidate;
    }
  }
  const fallback = 'u_' + Math.random().toString(36).slice(2, 8) + Math.floor(10 + Math.random() * 89);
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

  // Step 1 of 3: Name & Username -> Next (auto-retry if username is taken)
  let activeUsername = username;
  for (let uTry = 0; uTry < 6; uTry++) {
    await setNativeVal('#signup-name', activeUsername);
    await setNativeVal('input[name="username"]', activeUsername);
    await new Promise((r) => setTimeout(r, 180));
    await page.evaluate(() => {
      const b = [...document.querySelectorAll('button')].find((x) => /^next$/i.test((x.textContent || '').trim()));
      if (b) b.click();
    });

    let step2Ready = false;
    let takenErr = false;
    for (let w = 0; w < 15; w++) {
      const st = await page.evaluate(() => {
        if (document.querySelectorAll('.vt-wheel-col').length >= 3) return 'STEP2';
        if (/username is taken|already taken|try another/i.test(document.body.innerText || '')) return 'TAKEN';
        return 'WAIT';
      }).catch(() => 'WAIT');
      if (st === 'STEP2') { step2Ready = true; break; }
      if (st === 'TAKEN') { takenErr = true; break; }
      await new Promise((r) => setTimeout(r, 150));
    }
    if (step2Ready) break;
    if (takenErr) {
      activeUsername = generateUniqueUsername(new Set([activeUsername.toLowerCase()]));
    }
  }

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

  const selectCol = async (colIdx, target) => {
    for (let tryIdx = 0; tryIdx < 5; tryIdx++) {
      const coords = await page.evaluate(({ idx, target }) => {
        const cols = [...document.querySelectorAll('.vt-wheel-col')];
        const col = cols[idx];
        if (!col) return null;
        const opt = [...col.querySelectorAll('[role="option"]')].find((o) => (o.textContent || '').trim() === target);
        if (!opt) return null;
        opt.scrollIntoView({ block: 'center', behavior: 'instant' });
        col.dispatchEvent(new Event('scroll', { bubbles: true }));
        opt.click();
        const r = opt.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      }, { idx: colIdx, target }).catch(() => null);

      if (coords && coords.x > 0 && coords.y > 0) {
        await page.mouse.click(coords.x, coords.y).catch(() => { });
      }
      await new Promise((r) => setTimeout(r, 120));

      const ok = await page.evaluate(({ idx, target }) => {
        const col = document.querySelectorAll('.vt-wheel-col')[idx];
        if (!col) return false;
        const sel = col.querySelector('[role="option"][aria-selected="true"]');
        return sel ? (sel.textContent || '').trim() === target : true;
      }, { idx: colIdx, target }).catch(() => true);
      if (ok) return;
    }
  };

  for (let colIdx = 0; colIdx < 3; colIdx++) {
    await selectCol(colIdx, targets[colIdx]);
  }

  await new Promise((r) => setTimeout(r, 150));
  for (let nextTry = 0; nextTry < 3; nextTry++) {
    await page.evaluate(() => {
      const b = [...document.querySelectorAll('button')].find((x) => /^next$/i.test((x.textContent || '').trim()));
      if (b) b.click();
    });

    let confirmed = false;
    for (let i = 0; i < 12; i++) {
      const state = await page.evaluate(() => {
        const b = [...document.querySelectorAll('button')].find((x) => /yes,\s*that.?s\s*right/i.test((x.textContent || '').trim()));
        if (b && b.offsetParent !== null) {
          b.click();
          return 'CONFIRMED';
        }
        if ((document.body.innerText || '').includes('Pick your date of birth')) return 'RETRY_DOB';
        return 'WAIT';
      }).catch(() => 'WAIT');
      if (state === 'CONFIRMED') { confirmed = true; break; }
      if (state === 'RETRY_DOB') break;
      await new Promise((r) => setTimeout(r, 150));
    }
    if (confirmed) break;
    for (let colIdx = 0; colIdx < 3; colIdx++) {
      await selectCol(colIdx, targets[colIdx]);
    }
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
  return activeUsername;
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

  const proxies = loadProxies();
  console.log(`Starting ${SLOTS} stealth fast Chrome windows! (${done.size} already created, ${queue.length} queued, unique passwords enabled${proxies.length ? `, ${proxies.length} proxies` : ''}).`);
  console.log('Press Ctrl+C here to stop anytime.\n');

  const runSlot = async (slotIdx) => {
    const port = 9300 + slotIdx;
    const winWidth = SLOTS >= 4 ? 360 : 465;
    const posX = slotIdx * (SLOTS >= 4 ? 365 : 470);
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), `ll-persist-${slotIdx}-`));
    fs.mkdirSync(path.join(tmpDir, 'Default'), { recursive: true });
    fs.writeFileSync(
      path.join(tmpDir, 'Default', 'Preferences'),
      JSON.stringify({ credentials_enable_service: false, profile: { password_manager_enabled: false } })
    );
    const proxy = proxies.length ? proxies[slotIdx % proxies.length] : '';

    const chromeArgs = [
      `--user-data-dir=${tmpDir}`,
      `--remote-debugging-port=${port}`,
      `--window-position=${posX},0`,
      `--window-size=${winWidth},850`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-save-password-bubble',
    ];
    if (proxy) chromeArgs.push(`--proxy-server=${proxy}`);
    chromeArgs.push('https://vatarverse.com/');

    const chromeProc = spawn(CHROME_PATH, chromeArgs, { stdio: 'ignore', detached: false });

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
      const password = generateStrongPassword();
      const dob = '1997-05-14';

      const outcomePromise = new Promise((resolve) => { currentResolver = resolve; });
      const finalUsername = (await fillSignupForm(page, { username, email, password, dob })) || username;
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
        username: finalUsername,
        password,
        email,
        uid: outcome.uid,
        cookie: outcome.cookie,
        createdAt: new Date().toISOString()
      });
      createdCount++;
      console.log(`✅ [Slot ${slotIdx + 1}] Saved ${finalUsername} (session total: ${createdCount}) -> created_accounts.txt`);

      // Full origin storage & cookie wipe in-place without closing Chrome
      await cdp.send('Network.clearBrowserCookies').catch(() => { });
      await cdp.send('Storage.clearDataForOrigin', { origin: 'https://vatarverse.com', storageTypes: 'all' }).catch(() => { });
      await cdp.send('Storage.clearDataForOrigin', { origin: 'https://lagoslife.app', storageTypes: 'all' }).catch(() => { });
      await page.evaluate(() => { try { localStorage.clear(); sessionStorage.clear(); } catch { } }).catch(() => { });
      await page.goto('https://vatarverse.com/', { waitUntil: 'domcontentloaded', timeout: 20000 }).catch(() => { });
    }

    try { chromeProc.kill(); } catch { }
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch { }
  };

  await Promise.all(Array.from({ length: SLOTS }, (_, idx) => runSlot(idx)));
})();
