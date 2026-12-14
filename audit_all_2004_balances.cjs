const fs = require('fs');

async function main() {
  const accounts = JSON.parse(fs.readFileSync('./data/accounts.json', 'utf8'));
  console.log(`Starting balance audit for ${accounts.length} accounts...`);

  let totalMoney = 0n;
  let activeCount = 0;
  let expiredCount = 0;
  let fundedAccounts = [];
  let zeroOrLowAccounts = 0;

  const CONCURRENCY = 30;
  let index = 0;

  async function worker() {
    while (index < accounts.length) {
      const idx = index++;
      const acc = accounts[idx];
      const uname = (acc.user || acc.name || acc.id || `acc_${idx}`).replace(/^@/, '');
      if (!acc.cookie) {
        expiredCount++;
        continue;
      }

      try {
        const res = await fetch('https://lagoslife.app/api/save', {
          headers: {
            cookie: acc.cookie,
            'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
            accept: 'application/json'
          }
        });

        if (res.ok) {
          activeCount++;
          const data = await res.json().catch(() => ({}));
          const money = BigInt(Math.floor(data.game?.money || 0));
          if (money > 0n) {
            totalMoney += money;
            fundedAccounts.push({
              user: uname,
              name: data.game?.name || acc.name || uname,
              money: Number(money),
              level: data.game?.level || 1,
              job: data.game?.job || 'Unemployed'
            });
          } else {
            zeroOrLowAccounts++;
          }
        } else if (res.status === 401) {
          expiredCount++;
        }
      } catch (err) {
        // network error / skip
      }

      if ((idx + 1) % 200 === 0 || idx + 1 === accounts.length) {
        process.stdout.write(`Scanned ${idx + 1}/${accounts.length} accounts...\r`);
      }
    }
  }

  const workers = Array.from({ length: CONCURRENCY }, () => worker());
  await Promise.all(workers);

  fundedAccounts.sort((a, b) => b.money - a.money);

  const totalNaira = Number(totalMoney);
  const totalB = (totalNaira / 1e9).toFixed(2);
  const totalT = (totalNaira / 1e12).toFixed(4);

  console.log('\n\n========================================');
  console.log('💰 FLEET BALANCE AUDIT SUMMARY');
  console.log('========================================');
  console.log(`Total Accounts Scanned: ${accounts.length}`);
  console.log(`Active Valid Sessions:   ${activeCount}`);
  console.log(`Expired / Inactive:      ${expiredCount}`);
  console.log(`Accounts with Funds:     ${fundedAccounts.length}`);
  console.log(`Zero / Fresh Balances:   ${zeroOrLowAccounts}`);
  console.log('----------------------------------------');
  console.log(`🏆 TOTAL FLEET WEALTH:   ₦${totalNaira.toLocaleString()}`);
  console.log(`                        ~ ₦${totalB} Billion`);
  console.log(`                        ~ ₦${totalT} Trillion`);
  console.log('========================================');

  console.log('\nTop 15 Richest Accounts in Fleet:');
  fundedAccounts.slice(0, 15).forEach((a, i) => {
    const b = (a.money / 1e9).toFixed(2);
    const t = (a.money / 1e12).toFixed(3);
    console.log(`${i + 1}. @${a.user.padEnd(16)} ₦${a.money.toLocaleString()} (${b}B / ${t}T) [${a.name}]`);
  });

  fs.writeFileSync('./data/fleet_balances_audit_result.json', JSON.stringify({
    timestamp: new Date().toISOString(),
    totalAccounts: accounts.length,
    activeValidSessions: activeCount,
    expiredSessions: expiredCount,
    totalNaira: totalNaira.toString(),
    totalTrillion: totalT,
    totalBillion: totalB,
    fundedCount: fundedAccounts.length,
    topFunded: fundedAccounts.slice(0, 50)
  }, null, 2));
}

main().catch(console.error);

