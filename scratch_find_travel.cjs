const fs = require('fs');
const files = fs.readdirSync('./chunks').filter(f => f.endsWith('.js'));
for (const f of files) {
  const c = fs.readFileSync('./chunks/' + f, 'utf8');
  if (c.includes('/api/travel') || c.includes('toWorld') || c.includes('setLocation') || c.includes('location')) {
    let idx = c.indexOf('/api/travel');
    if (idx !== -1) {
      console.log('Travel endpoint in', f, c.slice(idx - 40, idx + 80));
    }
  }
}

