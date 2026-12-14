const fs = require('fs');
const files = fs.readdirSync('./chunks').filter(f => f.endsWith('.js'));
for (const file of files) {
  const content = fs.readFileSync('./chunks/' + file, 'utf8');
  if (content.includes('useCases') && content.includes('board')) {
    console.log('Found useCases + board in', file);
    let idx = 0;
    while ((idx = content.indexOf('act(', idx)) !== -1) {
      console.log('act call in', file, content.slice(idx, idx + 100));
      idx += 5;
    }
  }
}

