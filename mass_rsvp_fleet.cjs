const fs = require('fs');

async function massRsvp() {
  const accs = JSON.parse(fs.readFileSync('data/accounts.json', 'utf8'));
  const eventCode = '4ecb52e3';
  const candidates = accs.filter(a => a.user !== 'milespete' && a.cookie).slice(0, 100);

  console.log(`Starting mass RSVP of ${candidates.length} guests for event ${eventCode}...`);

  let successCount = 0;
  let failCount = 0;
  const CONCURRENCY = 10;
  let ptr = 0;

  async function worker() {
    while (ptr < candidates.length) {
      const guest = candidates[ptr++];
      try {
        const res = await fetch('https://lagoslife.app/api/events', {
          method: 'POST',
          headers: {
            cookie: guest.cookie,
            'content-type': 'application/json',
            'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
            accept: 'application/json'
          },
          body: JSON.stringify({
            action: 'rsvp',
            code: eventCode,
            going: true
          })
        });

        if (res.ok) {
          successCount++;
          process.stdout.write(`\r✅ RSVP'd: ${successCount} guests (Latest: @${guest.user})`);
        } else {
          failCount++;
        }
      } catch (e) {
        failCount++;
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  console.log(`\nRSVP Complete! Total attending: ${successCount}, Failed: ${failCount}`);
}

massRsvp().catch(console.error);

