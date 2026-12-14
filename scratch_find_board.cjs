const fs = require('fs');
const content = fs.readFileSync('./chunks/06h960co-n5mg.js', 'utf8');

// Search for accuse / call / board actions
let idx = 0;
while ((idx = content.indexOf('call', idx)) !== -1) {
  const snippet = content.slice(Math.max(0, idx - 80), Math.min(content.length, idx + 120));
  if (snippet.includes('board') || snippet.includes('op:') || snippet.includes('k:')) {
    console.log('Snippet at', idx, snippet);
  }
  idx += 4;
}

// Search for 'pin'
idx = 0;
while ((idx = content.indexOf('pin', idx)) !== -1) {
  const snippet = content.slice(Math.max(0, idx - 80), Math.min(content.length, idx + 120));
  if (snippet.includes('board') || snippet.includes('op:') || snippet.includes('k:')) {
    console.log('Pin snippet at', idx, snippet);
  }
  idx += 3;
}

