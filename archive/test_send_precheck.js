import fs from 'node:fs';
import crypto from 'node:crypto';

const TARGET_UID = 'd883105f506d4611b421'; // Teedavid7

async function testSend(name, cookie, pin = null) {
  try {
    const body = { to: TARGET_UID, amount: 1000 };
    if (pin) body.pin = pin;
    const res = await fetch('https://lagoslife.app/api/send', {
      method: 'POST',
      headers: {
        cookie,
        'content-type': 'application/json',
        accept: 'application/json',
        'idempotency-key': crypto.randomUUID(),
        'user-agent': 'Mozilla/5.0'
      },
      body: JSON.stringify(body)
    });
    const data = await res.json().catch(() => ({}));
    console.log(`[${name}] Status: ${res.status}`, data);
    return { ok: res.status === 200, status: res.status, data };
  } catch (e) {
    console.log(`[${name}] Error:`, e.message);
    return { ok: false, error: e.message };
  }
}

async function run() {
  const accounts = JSON.parse(fs.readFileSync('./data/accounts.json', 'utf8'));
  const burners = JSON.parse(fs.readFileSync('./data/campaign_burners.json', 'utf8'));

  const miles = accounts.find(a => a.user === 'milespete');
  const prince = accounts.find(a => a.user === 'princedavid');
  const danyeko = accounts.find(a => a.user === 'danyeko');
  const burner1 = burners[0]; // dylanmos
  const burner2 = burners[7]; // callmeoba

  console.log('Testing Miles Pete (with pin 4343)...');
  await testSend('Miles Pete (pin 4343)', miles.cookie, '4343');

  console.log('Testing PrinceDavid (no pin)...');
  await testSend('PrinceDavid (no pin)', prince.cookie);

  console.log('Testing Danyeko (no pin)...');
  await testSend('Danyeko (no pin)', danyeko.cookie);

  console.log('Testing Burner dylanmos (no pin)...');
  await testSend('Burner dylanmos (no pin)', burner1.cookie);

  console.log('Testing Burner callmeoba (no pin)...');
  await testSend('Burner callmeoba (no pin)', burner2.cookie);
}

run();
