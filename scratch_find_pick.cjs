const fs = require('fs');
const c = fs.readFileSync('./chunks/40h7b6l97p1_o.js', 'utf8');
let idx = c.indexOf('"pick"');
while (idx !== -1) {
  console.log(c.slice(Math.max(0, idx - 120), Math.min(c.length, idx + 250)));
  idx = c.indexOf('"pick"', idx + 6);
}

