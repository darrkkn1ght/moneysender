(async function scrapeOnlinePlayers() {
  console.log("%c[LagosLife Scraper] 🚀 Initializing Live Player Harvester...", "color:#10b981; font-weight:bold; font-size:15px;");

  const results = new Map();
  const onlineOnly = new Map();

  function record(p, source) {
    if (!p) return;
    const id = p.id || p._id || p.with;
    if (!id || typeof id !== "string") return;
    const cleanId = id.trim().toLowerCase();
    if (!/^[0-9a-f]{20}$/.test(cleanId)) return;

    const isOnline = Boolean(p.online || p.atHome);
    const existing = results.get(cleanId);

    if (!existing) {
      const entry = {
        id: cleanId,
        username: p.username || null,
        name: p.name || null,
        online: isOnline,
        atHome: Boolean(p.atHome),
        source: source
      };
      results.set(cleanId, entry);
      if (isOnline) onlineOnly.set(cleanId, entry);
    } else {
      if (p.username && !existing.username) existing.username = p.username;
      if (p.name && (!existing.name || existing.name === "Player")) existing.name = p.name;
      if (isOnline) {
        existing.online = true;
        onlineOnly.set(cleanId, existing);
      }
      if (p.atHome) existing.atHome = true;
    }
  }

  // Floating UI Banner
  const banner = document.createElement("div");
  banner.id = "ll-scraper-banner";
  banner.style = "position:fixed;bottom:20px;right:20px;z-index:999999;background:#0f172a;color:#fff;padding:16px 20px;border-radius:16px;box-shadow:0 10px 30px rgba(0,0,0,0.5);border:1px solid #334155;font-family:sans-serif;font-size:13px;max-width:320px;pointer-events:none;";
  banner.innerHTML = `
    <div style="font-weight:bold;color:#38bdf8;margin-bottom:6px;display:flex;align-items:center;gap:6px;">
      <span style="font-size:16px;">⚡</span> Scraping Active Players...
    </div>
    <div id="ll-scraper-status" style="color:#94a3b8;font-size:12px;margin-bottom:8px;">Starting discovery...</div>
    <div style="background:#1e293b;border-radius:8px;height:6px;overflow:hidden;">
      <div id="ll-scraper-bar" style="background:#10b981;height:100%;width:5%;transition:width 0.2s;"></div>
    </div>
    <div id="ll-scraper-counts" style="margin-top:8px;font-weight:600;color:#f8fafc;font-size:12px;">Total: 0 | Online: 0</div>
  `;
  document.body.appendChild(banner);

  const statusEl = document.getElementById("ll-scraper-status");
  const barEl = document.getElementById("ll-scraper-bar");
  const countsEl = document.getElementById("ll-scraper-counts");

  function updateUI(status, pct) {
    if (statusEl) statusEl.textContent = status;
    if (barEl) barEl.style.width = `${Math.min(100, Math.max(5, pct))}%`;
    if (countsEl) countsEl.textContent = `Total: ${results.size} | 🟢 Online: ${onlineOnly.size}`;
  }

  // 1. Map Homes
  try {
    updateUI("Extracting live map homes...", 10);
    console.log("%c[1/5] Fetching Map Homes...", "color:#38bdf8;");
    const hRes = await fetch("/api/homes?map=1");
    if (hRes.ok) {
      const hData = await hRes.json();
      const list = hData.homes || [];
      for (const h of list) record(h, "map_homes");
      console.log(`  -> Processed ${list.length} homes.`);
    }
  } catch (e) {
    console.warn("Homes failed:", e);
  }

  // 2. World Roaming Hubs
  try {
    updateUI("Scanning active world zones...", 25);
    console.log("%c[2/5] Scanning Game World Hubs...", "color:#38bdf8;");
    const zones = ["bananaIsland", "island", "mainland", "lekki", "clubEko", "shrine", "beach", "unilag", "ekoHotels", "market"];
    for (const loc of zones) {
      try {
        const wRes = await fetch("/api/world", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ location: loc })
        });
        if (wRes.ok) {
          const wData = await wRes.json();
          for (const g of (wData.guests || [])) record(g, `world_${loc}`);
          for (const p of (wData.players || [])) record(p, `world_${loc}`);
        }
      } catch {}
    }
  } catch (e) {
    console.warn("World scan error:", e);
  }

  // 3. User Inbox & Recent Contacts
  try {
    updateUI("Checking inbox active threads...", 35);
    console.log("%c[3/5] Checking Inbox Threads...", "color:#38bdf8;");
    const mRes = await fetch("/api/messages");
    if (mRes.ok) {
      const mData = await mRes.json();
      for (const t of (mData.threads || [])) record(t, "inbox_thread");
    }
  } catch (e) {
    console.warn("Messages scan error:", e);
  }

  // 4. Gov Election Candidates
  try {
    updateUI("Scanning election board...", 40);
    const gRes = await fetch("/api/gov?full=1");
    if (gRes.ok) {
      const gData = await gRes.json();
      if (gData.governor) record(gData.governor, "governor");
      for (const c of (gData.candidates || [])) record(c, "candidate");
    }
  } catch (e) {}

  // 5. Fast Prefix Sweep (0-9, a-z)
  const prefixes = [
    "a","b","c","d","e","f","g","h","i","j","k","l","m","n","o","p","q","r","s","t","u","v","w","x","y","z",
    "0","1","2","3","4","5","6","7","8","9"
  ];
  
  console.log("%c[5/5] Running Prefix Sweep to find all online players...", "color:#38bdf8;");
  for (let i = 0; i < prefixes.length; i++) {
    const q = prefixes[i];
    const pct = 40 + Math.round(((i + 1) / prefixes.length) * 55);
    updateUI(`Searching letter "${q}" (${i+1}/${prefixes.length})...`, pct);
    
    try {
      const pRes = await fetch(`/api/players?q=${encodeURIComponent(q)}`);
      if (pRes.ok) {
        const pData = await pRes.json();
        const players = pData.players || [];
        for (const p of players) {
          record(p, `search_${q}`);
        }
      }
    } catch {}
    await new Promise(r => setTimeout(r, 60)); // Fast polite delay
  }

  updateUI("Finalizing & Exporting...", 100);
  console.log(`%c🎉 Harvest Complete! Total Discovered: ${results.size} | Confirmed Online: ${onlineOnly.size}`, "color:#10b981; font-weight:bold; font-size:16px;");

  const allList = Array.from(results.values());
  const onlineList = Array.from(onlineOnly.values());

  // Function to download JSON
  function downloadJson(data, filename) {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  // Trigger downloads
  downloadJson(onlineList, "scraped_online_players.json");
  downloadJson(allList, "scraped_all_players.json");

  // Copy online IDs to clipboard
  try {
    const onlineIds = onlineList.map(p => p.id).join("\n");
    await navigator.clipboard.writeText(onlineIds);
    console.log("%c📋 All online player IDs copied to your clipboard!", "color:#a855f7; font-weight:bold;");
  } catch {}

  // Update banner to completed state
  if (banner) {
    banner.style.pointerEvents = "auto";
    banner.innerHTML = `
      <div style="font-weight:bold;color:#10b981;margin-bottom:6px;display:flex;align-items:center;gap:6px;">
        <span style="font-size:18px;">✅</span> Scraping Complete!
      </div>
      <div style="color:#e2e8f0;font-size:13px;line-height:1.4;">
        Discovered <b>${allList.length}</b> total profiles.<br/>
        🟢 <b>${onlineList.length}</b> players are currently ONLINE!
      </div>
      <div style="margin-top:10px;font-size:11px;color:#94a3b8;">
        Downloaded <b>scraped_online_players.json</b><br/>
        Online IDs copied to clipboard.
      </div>
      <button onclick="this.parentElement.remove()" style="margin-top:10px;width:100%;background:#334155;color:#fff;border:none;padding:6px;border-radius:8px;font-size:12px;cursor:pointer;">
        Close
      </button>
    `;
  }

  window.__LL_ONLINE_PLAYERS = onlineList;
  window.__LL_ALL_PLAYERS = allList;
  console.log("Global variables set: window.__LL_ONLINE_PLAYERS and window.__LL_ALL_PLAYERS");
})();
