const fs = require('fs');
const c = fs.readFileSync('./chunks/40h7b6l97p1_o.js', 'utf8');
const idx = c.indexOf('function p({sc:');
console.log('p defined at', idx);
// Find all occurrences of (0,t.jsx)(p,{ or (p,{
let i = 0;
while ((i = c.indexOf('(p,{', i)) !== -1) {
  console.log('(p,{ at', i, c.slice(Math.max(0, i - 100), Math.min(c.length, i + 200)));
  i += 4;
}

