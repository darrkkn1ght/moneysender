import fs from 'node:fs';
import path from 'node:path';

function harvestCookies() {
  const dir = './';
  const files = fs.readdirSync(dir);
  const foundCookies = new Map(); // cookie string -> source file

  const cookieRegex = /(ll_session=[A-Za-z0-9_.-]+(?:;\s*ll_pass=[A-Za-z0-9_.-]+)?)/g;
  const fullCookieRegex = /(ll_dev=[^;]+;\s*(?:ll_vid=[^;]+;\s*)?ll_session=[^;]+(?:;\s*ll_pass=[^;]+)?)/g;

  for (const f of files) {
    if (!f.endsWith('.js') && !f.endsWith('.json')) continue;
    if (f.includes('node_modules')) continue;

    try {
      const content = fs.readFileSync(path.join(dir, f), 'utf8');
      
      // Match full cookie headers
      const matches = content.match(fullCookieRegex) || [];
      for (const m of matches) {
        if (!foundCookies.has(m)) {
          foundCookies.set(m, f);
        }
      }

      // Also check if any standalone ll_session exists
      const sessionMatches = content.match(/ll_session=([a-f0-9]{32,64}[^\s"';,]*)/g) || [];
      for (const sm of sessionMatches) {
        if (!foundCookies.has(sm)) {
          foundCookies.set(sm, f);
        }
      }
    } catch {}
  }

  console.log(`=== HARVESTED UNIQUE COOKIE STRINGS: ${foundCookies.size} ===`);
  const list = Array.from(foundCookies.entries()).map(([cookie, file]) => ({ cookie, file }));
  fs.writeFileSync('./harvested_fleet_cookies.json', JSON.stringify(list, null, 2));
}

harvestCookies();
