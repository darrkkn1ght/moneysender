import fs from 'node:fs';

const accounts = JSON.parse(fs.readFileSync('./data/accounts.json', 'utf8'));
const miles = accounts.find(a => a.user === 'milespete');

async function checkInbox() {
  const res = await fetch('https://lagoslife.app/api/messages', {
    headers: { cookie: miles.cookie }
  });
  const data = await res.json().catch(() => ({}));
  const threads = data.threads || [];
  console.log(`Threads in Miles inbox: ${threads.length}`);
  
  if (threads.length > 0) {
    const t0 = threads[0];
    console.log(`Thread with @${t0.username}:`);
    const threadRes = await fetch(`https://lagoslife.app/api/messages?with=${t0.id}`, {
      headers: { cookie: miles.cookie }
    });
    const threadData = await threadRes.json().catch(() => ({}));
    const msgs = threadData.messages || [];
    console.log(`Last message in thread:`);
    console.log(msgs.slice(-1)[0]?.body);
  }
}

checkInbox();
