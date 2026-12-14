const fs = require('fs');
const files = fs.readdirSync('./chunks').filter(f => f.endsWith('.js'));
for (const file of files) {
  const content = fs.readFileSync('./chunks/' + file, 'utf8');
  if (content.includes('s.yard') || content.includes('s.shop') || content.includes('s.ngoziGen')) {
    console.log('Scene match in', file);
    let idx = content.indexOf('s.yard');
    if (idx === -1) idx = content.indexOf('s.shop');
    while (idx !== -1) {
      console.log(content.slice(Math.max(0, idx - 100), Math.min(content.length, idx + 200)));
      idx = content.indexOf('s.shop', idx + 10);
    }
  }
}

