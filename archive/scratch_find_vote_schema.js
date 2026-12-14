import fs from 'node:fs';

const accounts = JSON.parse(fs.readFileSync('./data/accounts.json', 'utf8'));
const bigace = accounts.find(a => a.user.toLowerCase() === 'bigola2823');

async function main() {
  const r = await fetch('https://lagoslife.app/', { headers: { cookie: bigace.cookie } });
  const html = await r.text();
  const scripts = [...new Set([...html.matchAll(/\/_next\/static\/[^\s"'\\]+\.js/g)].map(m => m[0]))];

  const allChunkUrls = new Set(scripts);
  for (const s of scripts) {
    const sr = await fetch(`https://lagoslife.app${s}`);
    const js = await sr.text();
    // Look for chunk mapping in webpack runtime or buildManifest
    const subChunks = [...js.matchAll(/static\/chunks\/[a-zA-Z0-9_.-]+\.js/g)].map(m => `/_next/${m[0]}`);
    for (const sc of subChunks) allChunkUrls.add(sc);
  }

  console.log('Total chunks discovered:', allChunkUrls.size);
  for (const c of allChunkUrls) {
    const cr = await fetch(`https://lagoslife.app${c}`);
    if (!cr.ok) continue;
    const js = await cr.text();
    if (js.includes('/api/parties')) {
      console.log('FOUND /api/parties in chunk:', c);
      const matches = [...js.matchAll(/.{0,200}\/api\/parties.{0,400}/g)];
      for (const m of matches) {
        console.log('--- MATCH ---');
        console.log(m[0]);
      }
    }
  }
}

main().catch(console.error);
