import fs from "node:fs";

const content = fs.readFileSync("./chunks/0-65o91keb5h5.js", "utf8");
const idx = content.indexOf("useMapNames");
console.log("0-65o91keb5h5.js around useMapNames:\n", content.slice(Math.max(0, idx - 400), idx + 800));
