import fs from "node:fs";

const txt = fs.readFileSync("./chunks/1dy56cw-tm2s6.js", "utf8");
console.log("Length:", txt.length);
["horsehair", "ZUKO_CLUES", "prize hunt", "hunt", "riddle"].forEach(word => {
  let idx = 0;
  while ((idx = txt.toLowerCase().indexOf(word.toLowerCase(), idx)) !== -1) {
    console.log(`Matched ${word} at ${idx}:`);
    console.log(txt.slice(Math.max(0, idx - 100), Math.min(txt.length, idx + 300)));
    idx += word.length + 10;
  }
});
