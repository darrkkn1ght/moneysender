const fs = require('fs');
const content = fs.readFileSync('./chunks/06h960co-n5mg.js', 'utf8');

let idx = 0;
while ((idx = content.indexOf('Make your call', idx)) !== -1) {
  console.log('--- FOUND "Make your call" at', idx);
  console.log(content.slice(Math.max(0, idx - 400), Math.min(content.length, idx + 400)));
  idx += 14;
}

idx = 0;
while ((idx = content.indexOf('board', idx)) !== -1) {
  const s = content.slice(Math.max(0, idx - 50), Math.min(content.length, idx + 100));
  if (s.includes('call') || s.includes('act') || s.includes('k:')) {
    console.log('--- board match at', idx, s);
  }
  idx += 5;
}

