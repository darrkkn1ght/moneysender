import fs from "node:fs";

const content = fs.readFileSync("./chunks/0-65o91keb5h5.js", "utf8");
console.log(content.slice(38500, 41000));
