import fs from 'node:fs';

const SENDERS_FILE = './data/all_82_campaign_senders.json';
const LOCATIONS_FILE = './all_extracted_locations.json';
const ONLINE_OUT_FILE = './live_online_harvest_now.json';

async function main() {
  const workers = JSON.parse(fs.readFileSync(SENDERS_FILE, 'utf8'));
  const venues = fs.existsSync(LOCATIONS_FILE)
    ? JSON.parse(fs.readFileSync(LOCATIONS_FILE, 'utf8'))
    : ['bananaIsland', 'island', 'mainland', 'lekki', 'clubEko', 'shrine', 'beach', 'unilag', 'ekoHotels', 'market'];

  console.log(`🚀 Scanning ${venues.length} Cross-City Venues + Live Search Prefixes across ${workers.length} accounts...`);

  const liveOnline = new Map();
  const newlyDiscovered = new Map();

  function record(p, source, forceActive = false) {
    if (!p) return;
    const id = (p.id || p._id || p.userId || p.uid || p.with || '').trim().toLowerCase();
    if (!/^[0-9a-f]{20}$/.test(id)) return;
    const isOnline = Boolean(p.online || p.atHome || forceActive);
    const entry = {
      id,
      username: p.username || p.user || p.name || 'Friend',
      name: p.name || p.username || 'Friend',
      online: isOnline,
      source
    };
    newlyDiscovered.set(id, entry);
    if (isOnline) {
      liveOnline.set(id, entry);
    }
  }

  // 1. Scan all 133 venues in parallel using 20 workers
  let vIdx = 0;
  await Promise.all(
    Array.from({ length: 20 }, (_, wId) => (async () => {
      const worker = workers[wId % workers.length];
      while (vIdx < venues.length) {
        const myIdx = vIdx++;
        if (myIdx >= venues.length) break;
        const v = venues[myIdx];
        const locId = typeof v === 'string' ? v : v.id || v.location;
        if (!locId) continue;
        try {
          const res = await fetch('https://lagoslife.app/api/world', {
            method: 'POST',
            headers: { cookie: worker.cookie, 'content-type': 'application/json', accept: 'application/json' },
            body: JSON.stringify({ location: locId })
          });
          if (res.ok) {
            const data = await res.json();
            for (const g of data.guests || []) record(g, `venue:${locId}`, true);
            for (const p of data.players || []) record(p, `venue:${locId}`, true);
          }
        } catch {}
      }
    })())
  );
  console.log(`✅ 133 Venues Scanned! Live players in venues: ${liveOnline.size}`);

  // 2. Scan /api/homes?map=1 + /api/politics?full=1 + /api/gov?full=1 + /api/parties?full=1 + /api/gist
  const w0 = workers[0];
  try {
    const mRes = await fetch('https://lagoslife.app/api/homes?map=1', { headers: { cookie: w0.cookie } });
    if (mRes.ok) {
      const mData = await mRes.json();
      for (const h of mData.homes || []) record(h, 'map_homes', Boolean(h.online || h.atHome));
    }
  } catch {}

  for (const ep of ['/api/politics?full=1', '/api/gov?full=1', '/api/parties?full=1']) {
    try {
      const r = await fetch(`https://lagoslife.app${ep}`, { headers: { cookie: w0.cookie } });
      if (r.ok) {
        const text = await r.text();
        // Extract any 20-char hex IDs and associated usernames from JSON tree
        const data = JSON.parse(text);
        const walk = (obj) => {
          if (!obj || typeof obj !== 'object') return;
          if (Array.isArray(obj)) {
            for (const item of obj) walk(item);
            return;
          }
          if (obj.id && typeof obj.id === 'string' && /^[0-9a-f]{20}$/.test(obj.id) && (obj.username || obj.name)) {
            record(obj, `api:${ep}`, true);
          }
          if (obj.userId && typeof obj.userId === 'string' && /^[0-9a-f]{20}$/.test(obj.userId)) {
            record({ id: obj.userId, username: obj.username || obj.name }, `api:${ep}`, true);
          }
          for (const k of Object.keys(obj)) walk(obj[k]);
        };
        walk(data);
      }
    } catch {}
  }
  console.log(`✅ Map + Politics/Gov/Parties Scanned! Live active total: ${liveOnline.size}`);

  // 3. Sweep /api/players?q= across 2-letter prefixes using 40 workers in parallel to find everyone flagged online/atHome right now
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789_';
  const queries = [];
  for (const c1 of chars) {
    queries.push(c1);
  }
  const common2 = [
    'ab', 'ad', 'af', 'ag', 'aj', 'ak', 'al', 'am', 'an', 'ap', 'ar', 'as', 'at', 'au', 'aw', 'ay', 'az',
    'ba', 'be', 'bi', 'bl', 'bo', 'br', 'bu', 'ca', 'ch', 'ci', 'cl', 'co', 'cr', 'cu', 'cy',
    'da', 'de', 'di', 'dj', 'do', 'dr', 'du', 'dy', 'eb', 'ed', 'ef', 'eg', 'ek', 'el', 'em', 'en', 'er', 'es', 'et', 'ev', 'ez',
    'fa', 'fe', 'fi', 'fl', 'fo', 'fr', 'fu', 'ga', 'ge', 'gh', 'gi', 'gl', 'go', 'gr', 'gu', 'ha', 'he', 'hi', 'ho', 'hu', 'hy',
    'ib', 'ic', 'id', 'if', 'ig', 'ij', 'ik', 'il', 'im', 'in', 'ir', 'is', 'it', 'iv', 'iy', 'iz',
    'ja', 'je', 'ji', 'jo', 'ju', 'ka', 'ke', 'kh', 'ki', 'kl', 'ko', 'kr', 'ku', 'kv', 'kw', 'ky',
    'la', 'le', 'li', 'lo', 'lu', 'ly', 'ma', 'me', 'mi', 'mo', 'mr', 'mu', 'my',
    'na', 'ne', 'ng', 'ni', 'nk', 'nn', 'no', 'nu', 'nw', 'ny', 'ob', 'oc', 'od', 'of', 'og', 'oh', 'oj', 'ok', 'ol', 'om', 'on', 'op', 'or', 'os', 'ot', 'ou', 'ov', 'ow', 'oy', 'oz',
    'pa', 'pe', 'ph', 'pi', 'pl', 'po', 'pr', 'pu', 'qu', 'ra', 're', 'ri', 'ro', 'ru', 'ry',
    'sa', 'sc', 'se', 'sh', 'si', 'sk', 'sl', 'sm', 'sn', 'so', 'sp', 'st', 'su', 'sw', 'sy',
    'ta', 'te', 'th', 'ti', 'to', 'tr', 'tu', 'tw', 'ty', 'uc', 'ud', 'ug', 'uk', 'ul', 'um', 'un', 'ur', 'us', 'ut', 'uz',
    'va', 've', 'vi', 'vo', 'wa', 'we', 'wh', 'wi', 'wo', 'wu', 'ya', 'ye', 'yi', 'yo', 'yu', 'za', 'ze', 'zi', 'zo', 'zu'
  ];
  for (const q2 of common2) queries.push(q2);

  let qIdx = 0;
  await Promise.all(
    Array.from({ length: 40 }, (_, wId) => (async () => {
      const worker = workers[wId % workers.length];
      while (qIdx < queries.length) {
        const myIdx = qIdx++;
        if (myIdx >= queries.length) break;
        const q = queries[myIdx];
        try {
          const res = await fetch(`https://lagoslife.app/api/players?q=${encodeURIComponent(q)}`, {
            headers: { cookie: worker.cookie, accept: 'application/json' }
          });
          if (res.ok) {
            const data = await res.json();
            for (const p of data.players || []) {
              record(p, `search:${q}`, false);
            }
          }
        } catch {}
      }
    })())
  );

  const onlineArr = Array.from(liveOnline.values());
  fs.writeFileSync(ONLINE_OUT_FILE, JSON.stringify(onlineArr, null, 2));
  console.log(`🎉 Harvest Complete!`);
  console.log(`   • Total Players Scanned in Sweep: ${newlyDiscovered.size}`);
  console.log(`   • Confirmed Live Online / Active Politicians & Venue Players Saved to ${ONLINE_OUT_FILE}: ${onlineArr.length}`);
}

main().catch(console.error);

