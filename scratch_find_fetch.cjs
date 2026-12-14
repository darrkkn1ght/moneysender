const fs = require('fs');
const files = fs.readdirSync('./chunks').filter(f => f.endsWith('.js'));
for (const file of files) {
  const content = fs.readFileSync('./chunks/' + file, 'utf8');
  if (content.includes('"fetch"') && content.includes('favour')) {
    console.log('Match fetch in', file);
    let idx = content.indexOf('"fetch"');
    while (idx !== -1) {
      console.log(content.slice(Math.max(0, idx - 100), Math.min(content.length, idx + 250)));
      idx = content.indexOf('"fetch"', idx + 7);
    }
  }
}

