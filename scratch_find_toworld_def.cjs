const fs = require('fs');
const files = fs.readdirSync('./chunks').filter(f => f.endsWith('.js'));
for (const file of files) {
  const c = fs.readFileSync('./chunks/' + file, 'utf8');
  if (c.includes('toWorld') && c.includes('location')) {
    let idx = c.indexOf('function toWorld');
    if (idx === -1) idx = c.indexOf('toWorld:');
    if (idx === -1) idx = c.indexOf('toWorld=');
    if (idx !== -1) {
      console.log('Definition in', file, c.slice(idx - 20, idx + 100));
    }
  }
}

