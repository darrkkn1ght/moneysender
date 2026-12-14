import fs from "node:fs";

const cookie = "ll_dev=2l08616a3s395t0d; ll_vid=102f439367af4102b904; ll_session=70b66f750b6356efc6bb3d71787ca6009d49e01c84a58d603441414c7771f467; ll_pass=eyJpIjoiYmM3NDU4Mzc5MzVkNDVlZmJmNDciLCJ1IjoibWlsZXNwZXRlIiwibiI6Ik1pbGVzIFBldGVyIiwidCI6ImI2ZDhfS243OU1QZkZ5dHkiLCJlIjoxNzkzMzgyMjIzNDg0fQ.AD8_F7bnXIaEjYHW3ZVAFhsXYRy_Sgb4O1EIrDg0vpY";

async function main() {
  const res = await fetch("https://lagoslife.app/", { headers: { cookie } });
  const html = await res.text();
  const chunkRegex = /static\/chunks\/([a-zA-Z0-9_\-\.]+)\.js/g;
  const chunkIds = new Set();
  let m;
  while ((m = chunkRegex.exec(html)) !== null) {
    chunkIds.add(m[1]);
  }

  // Also read any chunk that has references to other chunks
  for (const c of chunkIds) {
    const url = `https://lagoslife.app/_next/static/chunks/${c}.js`;
    const r = await fetch(url);
    const t = await r.text();
    let m2;
    const subRegex = /"static\/chunks\/([a-zA-Z0-9_\-\.]+)\.js"/g;
    while ((m2 = subRegex.exec(t)) !== null) {
      chunkIds.add(m2[1]);
    }
  }

  console.log("Total dynamic chunks discovered:", chunkIds.size);

  for (const c of chunkIds) {
    try {
      const url = `https://lagoslife.app/_next/static/chunks/${c}.js`;
      const cRes = await fetch(url);
      const text = await cRes.text();
      if (text.includes("api/city/convoy") || text.includes("Convoy & seats") || text.includes("Start a convoy")) {
        console.log("🔥 MATCH FOUND IN CHUNK:", c);
        const idx = text.indexOf("Convoy & seats");
        console.log(text.slice(Math.max(0, idx - 200), Math.min(text.length, idx + 1500)));
        break;
      }
    } catch {}
  }
}

main();

