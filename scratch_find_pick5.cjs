const fs = require('fs');
const c = fs.readFileSync('./chunks/40h7b6l97p1_o.js', 'utf8');
const idx = c.indexOf('<w');
console.log('Search <w:', idx);
let i = 0;
while ((i = c.indexOf('function ', i)) !== -1) {
  const line = c.slice(i, i + 60);
  if (line.includes('Scene') || line.includes('Play') || line.includes('done')) {
    console.log('Found function at', i, line);
  }
  i += 9;
}

