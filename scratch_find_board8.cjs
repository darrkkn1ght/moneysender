const fs = require('fs');
const content = fs.readFileSync('./chunks/3-n7t00e1lkr_.js', 'utf8');
console.log(content.slice(2000, 3100));

