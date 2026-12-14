const fs = require('fs');
const content = fs.readFileSync('./chunks/06h960co-n5mg.js', 'utf8');

// Look for 'board' or 'call' or 'pin' or 'pick'
const exported = content.slice(content.indexOf('e.s(["WHY"'), content.indexOf('e.s(["WHY"') + 1500);
console.log('EXPORTED:', exported);

