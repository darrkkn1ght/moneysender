import fs from "node:fs";

const additionalChunks = [
  "3763lnpbgavti.js",
  "440tqrtneyf44.js",
  "3bb5h6i843zd7.js",
  "1y1-wzb6qrhis.js"
];

async function run() {
  for (const chunk of additionalChunks) {
    const url = `https://lagoslife.app/_next/static/chunks/${chunk}`;
    const file = `./chunks/${chunk}`;
    if (!fs.existsSync(file)) {
      console.log(`Downloading ${chunk}...`);
      const res = await fetch(url);
      if (res.ok) {
        const text = await res.text();
        fs.writeFileSync(file, text);
        console.log(`Saved ${chunk} (${text.length} bytes)`);
      } else {
        console.log(`Failed ${chunk}: ${res.status}`);
      }
    }
  }

  // Scan all chunks for .world(
  const allFiles = fs.readdirSync("./chunks");
  for (const f of allFiles) {
    const content = fs.readFileSync(`./chunks/${f}`, "utf8");
    let idx = 0;
    while ((idx = content.indexOf(".world(", idx)) !== -1) {
      console.log(`FOUND .world( in ${f} at ${idx}:`);
      console.log(content.slice(Math.max(0, idx - 150), Math.min(content.length, idx + 250)));
      idx += 7;
    }
  }
}

run();
