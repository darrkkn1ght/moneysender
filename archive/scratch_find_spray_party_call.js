import fs from "node:fs";
import path from "node:path";

function walk(dir) {
  let res = [];
  for (const f of fs.readdirSync(dir)) {
    if (f === 'node_modules' || f === '.git') continue;
    const full = path.join(dir, f);
    if (fs.statSync(full).isDirectory()) {
      res = res.concat(walk(full));
    } else if (f.endsWith('.js')) {
      res.push(full);
    }
  }
  return res;
}

const files = walk('./chunks');
for (const file of files) {
  try {
    const content = fs.readFileSync(file, 'utf8');
    const idx = content.indexOf('.sprayParty');
    if (idx !== -1) {
      console.log(`=== Found .sprayParty in ${file} at ${idx} ===`);
      console.log(content.slice(Math.max(0, idx - 200), Math.min(content.length, idx + 800)));
    }
  } catch {}
}

