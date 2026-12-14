const fs = require('fs');
const content = fs.readFileSync('./chunks/3-n7t00e1lkr_.js', 'utf8');

let idx = 0;
while ((idx = content.indexOf('pins', idx)) !== -1) {
  console.log('--- pins at', idx);
  console.log(content.slice(Math.max(0, idx - 200), Math.min(content.length, idx + 400)));
  idx += 4;
}

