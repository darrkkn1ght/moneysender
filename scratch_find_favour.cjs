const fs = require('fs');
const files = fs.readdirSync('./chunks').filter(f => f.endsWith('.js'));
for (const file of files) {
  const content = fs.readFileSync('./chunks/' + file, 'utf8');
  if (content.includes('s.shaker') || content.includes('f.shaker') || (content.includes('act(') && content.includes('scene'))) {
    console.log('Match in', file);
    let idx = content.indexOf('favour');
    while (idx !== -1) {
      console.log('favour snippet:', content.slice(Math.max(0, idx - 80), Math.min(content.length, idx + 180)));
      idx = content.indexOf('favour', idx + 6);
    }
  }
}

