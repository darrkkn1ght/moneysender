import fs from "node:fs";

const accounts = JSON.parse(fs.readFileSync("./data/accounts.json", "utf8"));
const miles = accounts[0];

async function check() {
  const res = await fetch("https://lagoslife.app/api/messages", { headers: { cookie: miles.cookie } });
  const data = await res.json();
  const threads = data.threads || [];

  console.log(`=== Top 20 Recent Inbox Messages for Miles Pete ===`);
  for (const t of threads.slice(0, 20)) {
    const text = t.last ? t.last.body : "";
    const isMine = t.last ? t.last.mine : false;
    const fromStr = isMine ? "MilesPete ->" : "<- " + t.username;
    console.log(`[${new Date(t.at).toLocaleTimeString()}] ${fromStr} (@${t.username} / ${t.name}): "${text}" (unread: ${t.unread})`);
  }

  // Check specifically for any thread where last message is an invite
  const invites = threads.filter(t => t.last && /invite|house|home|party|door/i.test(t.last.body));
  console.log(`\n=== Threads with invite phrases (${invites.length}) ===`);
  for (const t of invites.slice(0, 10)) {
    console.log(`- @${t.username}: "${t.last?.body}" at ${new Date(t.at).toLocaleTimeString()}`);
  }
}

check();
