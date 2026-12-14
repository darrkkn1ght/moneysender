const fs = require('fs');
const files = fs.readdirSync('./chunks').filter(f => f.endsWith('.js'));
for (const file of files) {
  const content = fs.readFileSync('./chunks/' + file, 'utf8');
  if (content.includes('Pin what proves it on the board first')) {
    console.log('Found in', file);
    // Find all occurrences of 'act' or 'op:' or 'k:' near this
    let idx = content.indexOf('Pin what proves it on the board first');
    console.log(content.slice(Math.max(0, idx - 1000), Math.min(content.length, idx + 4000)));
  }
}

