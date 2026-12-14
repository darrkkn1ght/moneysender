import fs from "node:fs";

function inspect(file) {
  const content = fs.readFileSync(file, "utf8");
  console.log(`=== Inspecting ${file} ===`);
  
  // Find ZUKO_CLUES definition
  const idx = content.indexOf("ZUKO_CLUES");
  if (idx !== -1) {
    console.log("--- Around ZUKO_CLUES ---");
    console.log(content.slice(Math.max(0, idx - 1500), Math.min(content.length, idx + 2000)));
  }
}

inspect("./chunks/2j6r7mx7u2h_f.js");
inspect("./chunks/1dy56cw-tm2s6.js");
