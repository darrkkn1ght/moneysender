import fs from 'node:fs';

const accounts = JSON.parse(fs.readFileSync('./data/accounts.json', 'utf8'));
const miles = accounts.find(a => a.user === 'milespete' || a.id === 'acc_1');

async function main() {
  const res = await fetch('https://lagoslife.app/api/messages', {
    headers: {
      cookie: miles.cookie,
      accept: 'application/json',
      'user-agent': 'Mozilla/5.0'
    }
  });

  const data = await res.json();
  const reqs = (data.threads || []).filter(t => t.req);

  // Check state of already sent
  let sentState = { sent: {} };
  try {
    sentState = JSON.parse(fs.readFileSync('./message_requests_10b_state.json', 'utf8'));
  } catch {}

  const compiled = reqs.map((r, i) => {
    const isPaid = Boolean(sentState.sent[r.id]);
    return {
      index: i + 1,
      username: `@${r.username || 'unknown'}`,
      uid: r.id,
      name: r.name || '',
      online: Boolean(r.online),
      message: r.last ? r.last.body : '',
      paid: isPaid,
      tx: isPaid ? sentState.sent[r.id].tx : null,
      time: r.at ? new Date(r.at).toLocaleTimeString() : ''
    };
  });

  fs.writeFileSync('./compiled_message_requests.json', JSON.stringify(compiled, null, 2));

  const textLines = compiled.map(c => 
    `${c.index}. ${c.username} (UID: ${c.uid}) [${c.paid ? 'PAID: ' + c.tx : 'UNPAID'}] - "${c.message}"`
  );
  fs.writeFileSync('./compiled_message_requests.txt', textLines.join('\n'));

  console.log(`TOTAL_REQUESTS: ${compiled.length}`);
  console.log(`PAID: ${compiled.filter(c => c.paid).length}`);
  console.log(`UNPAID: ${compiled.filter(c => !c.paid).length}`);
}

main().catch(console.error);

