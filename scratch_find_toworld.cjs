const fs = require('fs');
const files = fs.readdirSync('./chunks').filter(f => f.endsWith('.js'));
for (const file of files) {
  const c = fs.readFileSync('./chunks/' + file, 'utf8');
  if (c.includes('toWorld') && c.includes('location')) {
    console.log('toWorld in', file);
    let idx = c.indexOf('toWorld');
    while (idx !== -1) {
      console.log(c.slice(Math.max(0, idx - 60), Math.min(c.length, idx + 120)));
      idx = c.indexOf('toWorld', idx + 7);
    }
  }
}

