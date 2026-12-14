const fs = require('fs');
const files = ['06gyib6rllrx6.js', '3-n7t00e1lkr_.js', '31qqu0m8fli-b.js', '354cl9r810905.js'];
for (const file of files) {
  const content = fs.readFileSync('./chunks/' + file, 'utf8');
  if (content.includes('Make your call') || content.includes('options') && content.includes('pins')) {
    console.log('Match in', file);
    let idx = content.indexOf('options');
    while (idx !== -1) {
      const s = content.slice(Math.max(0, idx - 100), Math.min(content.length, idx + 200));
      if (s.includes('board') || s.includes('pins')) {
        console.log('Found:', s);
      }
      idx = content.indexOf('options', idx + 7);
    }
  }
}

