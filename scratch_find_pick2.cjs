const fs = require('fs');
const c = fs.readFileSync('./chunks/40h7b6l97p1_o.js', 'utf8');
const idx = c.indexOf('{k:"pick"');
console.log(c.slice(Math.max(0, idx - 400), Math.min(c.length, idx + 400)));

