const fs = require('fs');
const c = fs.readFileSync('./chunks/40h7b6l97p1_o.js', 'utf8');
const idx = c.indexOf('<p');
console.log('Index of <p:', idx);
let i = 0;
while ((i = c.indexOf('scene', i)) !== -1) {
  const line = c.slice(Math.max(0, i - 50), Math.min(c.length, i + 100));
  if (line.includes('act(') || line.includes('done') || line.includes('open')) {
    console.log('Scene at', i, line);
  }
  i += 5;
}

