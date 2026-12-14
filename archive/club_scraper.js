import fs from 'node:fs';

const ACCOUNTS_FILE = './data/accounts.json';
const MEGA_CONTACTS_FILE = './mega_contacts_list.json';
const CLUB_PLAYERS_FILE = './club_scraped_players.json';
const LOG_FILE = './club_scraper.log';

function log(msg) {
  const line = `[${new Date().toLocaleTimeString()}] ${msg}`;
  console.log(line);
  try {
    fs.appendFileSync(LOG_FILE, line + '\n');
  } catch {}
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

function loadMegaContacts() {
  try {
    return JSON.parse(fs.readFileSync(MEGA_CONTACTS_FILE, 'utf8'));
  } catch {
    return [];
  }
}

function saveMegaContacts(contacts) {
  try {
    fs.writeFileSync(MEGA_CONTACTS_FILE, JSON.stringify(contacts, null, 2));
  } catch {}
}

function loadClubPlayers() {
  try {
    return JSON.parse(fs.readFileSync(CLUB_PLAYERS_FILE, 'utf8'));
  } catch {
    return [];
  }
}

function saveClubPlayers(players) {
  try {
    fs.writeFileSync(CLUB_PLAYERS_FILE, JSON.stringify(players, null, 2));
  } catch {}
}

async function getPlayerLocation(cookie) {
  try {
    const res = await fetch('https://lagoslife.app/api/save', {
      headers: { cookie, 'user-agent': 'Mozilla/5.0' }
    });
    if (res.ok) {
      const data = await res.json();
      return {
        location: data.game?.location,
        travel: data.game?.travel,
        money: data.game?.money
      };
    }
  } catch (e) {
    log('Error checking location: ' + e.message);
  }
  return { location: null, travel: null };
}

async function main() {
  log('========================================================================');
  log('🪩 QUILOX / CLUB LIVE PLAYER HARVESTER');
  log('========================================================================');

  const accounts = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, 'utf8'));
  const miles = accounts.find(a => a.user === 'milespete');
  if (!miles) {
    log('❌ Miles account not found!');
    process.exit(1);
  }

  const fleetUids = new Set(accounts.map(a => a.uid).filter(Boolean));
  const megaContacts = loadMegaContacts();
  const knownIds = new Set(megaContacts.map(p => p.id).filter(Boolean));
  const clubPlayers = loadClubPlayers();
  const clubPlayerIds = new Set(clubPlayers.map(p => p.id).filter(Boolean));

  log(`📊 Initial DB: ${megaContacts.length} mega contacts, ${clubPlayers.length} club players.`);
  log('👀 Watching for Miles arrival at the club...');

  let atClub = false;
  while (!atClub) {
    const locInfo = await getPlayerLocation(miles.cookie);
    log(`📍 Current status: Location = ${locInfo.location || 'unknown'}, Travel = ${locInfo.travel ? JSON.stringify(locInfo.travel) : 'none'}`);

    if (locInfo.location && (locInfo.location.toLowerCase().includes('club') || locInfo.location.toLowerCase().includes('quilox'))) {
      atClub = true;
      log(`🎉 Miles has arrived at ${locInfo.location}! Starting active scraping...`);
      break;
    }

    await sleep(5000);
  }

  // Active polling loop while at club
  let cycle = 0;
  while (true) {
    cycle++;
    try {
      const locInfo = await getPlayerLocation(miles.cookie);
      if (!locInfo.location || (!locInfo.location.toLowerCase().includes('club') && !locInfo.location.toLowerCase().includes('quilox'))) {
        log(`ℹ️ Miles left the club (now at ${locInfo.location}). Pausing harvester.`);
        break;
      }

      // 1. Scan online message threads from fleet accounts to catch active people in the world
      let newCount = 0;
      for (const acc of accounts) {
        if (!acc.cookie) continue;
        try {
          const res = await fetch('https://lagoslife.app/api/messages', {
            headers: { cookie: acc.cookie, 'user-agent': 'Mozilla/5.0' }
          });
          if (res.ok) {
            const data = await res.json();
            for (const t of (data.threads || [])) {
              if (t.id && t.online && !fleetUids.has(t.id)) {
                if (!clubPlayerIds.has(t.id)) {
                  const playerObj = {
                    id: t.id,
                    username: t.username || '',
                    name: t.name || '',
                    discoveredAt: new Date().toISOString(),
                    source: 'club_active_online'
                  };
                  clubPlayers.push(playerObj);
                  clubPlayerIds.add(t.id);
                  saveClubPlayers(clubPlayers);

                  if (!knownIds.has(t.id)) {
                    megaContacts.push({
                      id: t.id,
                      username: t.username || '',
                      name: t.name || '',
                      online: true,
                      discoveredAt: new Date().toISOString()
                    });
                    knownIds.add(t.id);
                    saveMegaContacts(megaContacts);
                  }
                  log(`   ✨ New Active Player Captured: @${t.username} (${t.name || t.id})`);
                  newCount++;
                }
              }
            }
          }
        } catch {}
      }

      log(`[Cycle #${cycle}] Harvest complete. Total captured this session: ${clubPlayers.length} (New this cycle: ${newCount}). Total Mega: ${megaContacts.length}`);
    } catch (e) {
      log('Harvest cycle error: ' + e.message);
    }

    await sleep(10000);
  }
}

main();
