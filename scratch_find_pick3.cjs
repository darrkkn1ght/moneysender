const fs = require('fs');
const c = fs.readFileSync('./chunks/40h7b6l97p1_o.js', 'utf8');
const idx = c.indexOf('function w({sc:');
console.log(c.slice(Math.max(0, idx - 800), idx));

