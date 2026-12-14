const fs = require('fs');
const files = fs.readdirSync('./chunks').filter(f => f.endsWith('.js'));
for (const file of files) {
  const content = fs.readFileSync('./chunks/' + file, 'utf8');
  if (content.includes('cases') || content.includes('gl/cases')) {
    let idx = content.indexOf('act({');
    while (idx !== -1) {
      console.log('act in', file, content.slice(idx, idx + 100));
      idx = content.indexOf('act({', idx + 5);
    }
  }
}

