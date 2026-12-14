import fs from "node:fs";

const file = "./chunks/0pxpp1bgwi8v9.js";
const content = fs.readFileSync(file, "utf8");
const idx = content.indexOf("L=new Set");
if (idx !== -1) {
  console.log(content.slice(idx - 100, idx + 400));
} else {
  const escortIdx = content.indexOf("escort:!!x&&");
  console.log(content.slice(escortIdx - 500, escortIdx + 100));
}

