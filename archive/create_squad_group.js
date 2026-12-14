import fs from "node:fs";

const ACCOUNTS_FILE = "./data/accounts.json";

async function main() {
  const groupName = process.env.NAME || "VIP Convoy Squad";
  const emoji = process.env.EMOJI || "🚨";
  
  // Confirmed usernames to invite
  const invites = [
    "_iamking_",
    "big_baller_1",
    "kutchi",
    "freeman32", // freman32
    "ay_cam"
  ];

  let cookie = process.env.COOKIE;
  if (!cookie) {
    try {
      const accs = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, "utf8"));
      const miles = accs.find(a => a.user === "milespete" || a.id === "acc_1");
      cookie = miles?.cookie;
    } catch {}
  }

  if (!cookie) {
    console.error("❌ No session cookie found for milespete.");
    process.exit(1);
  }

  console.log(`🚀 Creating squad "${groupName}" (${emoji}) with invites:`, invites);

  // 1. Create Squad
  const res = await fetch("https://lagoslife.app/api/squads", {
    method: "POST",
    headers: {
      "cookie": cookie,
      "content-type": "application/json",
      "accept": "application/json",
      "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
    },
    body: JSON.stringify({
      op: "create",
      name: groupName,
      emoji: emoji,
      invite: invites
    })
  });

  const data = await res.json().catch(() => ({}));
  console.log("Response status:", res.status);
  console.log("Response data:", data);

  if (res.ok && data.squad) {
    console.log(`✅ Squad created successfully! ID: ${data.squad.id}`);
  } else if (res.status === 401) {
    console.log("❌ Cookie expired. Please provide your fresh cookie from the browser.");
  }
}

main().catch(err => console.error("Error:", err));

