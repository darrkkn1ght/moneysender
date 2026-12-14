import fs from 'node:fs';

async function main() {
  const sr = await fetch('https://lagoslife.app/_next/static/chunks/0ddappltt1hhc.js');
  const js = await sr.text();
  const idx = js.indexOf('voteToken');
  console.log('voteToken context in 0ddappltt1hhc.js:', js.slice(Math.max(0, idx - 300), idx + 600));

  // Also check module 374122 or wherever voteToken comes from
  const r = await fetch('https://lagoslife.app/');
  const html = await r.text();
  const scripts = [...new Set([...html.matchAll(/\/_next\/static\/[^\s"'\\]+\.js/g)].map(m => m[0]))];
  const allChunkUrls = new Set(scripts);
  for (const s of scripts) {
    const js2 = await (await fetch(`https://lagoslife.app${s}`)).text();
    for (const sc of [...js2.matchAll(/static\/chunks\/[a-zA-Z0-9_.-]+\.js/g)].map(m => `/_next/${m[0]}`)) {
      allChunkUrls.add(sc);
    }
  }
  for (const c of allChunkUrls) {
    const js3 = await (await fetch(`https://lagoslife.app${c}`)).text();
    if (js3.includes('voteToken')) {
      console.log('=== voteToken in', c, '===');
      for (const m of js3.matchAll(/.{0,200}voteToken.{0,400}/g)) {
        console.log(m[0]);
      }
    }
  }
}

main().catch(console.error);

