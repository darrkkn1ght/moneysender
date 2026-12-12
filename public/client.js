/* =========================================================
   LagosLife Treasury VIP — Client Controller
   ========================================================= */

const API = window.location.origin;
let clientToken = localStorage.getItem("lls_vip_token") || null;
let currentAccount = null;

const $ = id => document.getElementById(id);

function getHeaders() {
  const h = { "content-type": "application/json" };
  if (clientToken) h["x-client-token"] = clientToken;
  return h;
}

function fmtMoney(n) {
  if (n === null || n === undefined || isNaN(n)) return "₦0";
  const num = Number(n);
  if (num >= 1e15) return `₦${(num / 1e15).toFixed(2)}Q`;
  if (num >= 1e12) return `₦${(num / 1e12).toFixed(2)}T`;
  if (num >= 1e9) return `₦${(num / 1e9).toFixed(2)}B`;
  if (num >= 1e6) return `₦${(num / 1e6).toFixed(2)}M`;
  return `₦${num.toLocaleString()}`;
}

function parseAmount(raw) {
  if (!raw) return 0;
  let s = String(raw).trim().toLowerCase().replace(/,/g, "").replace(/₦/g, "").replace(/^ngn\s*/i, "").replace(/\s*naira$/i, "").replace(/\s+/g, "");
  const m = s.match(/^([0-9]*\.?[0-9]+)\s*(q|quadrillion|t|trillion|trn|b|billion|bn|bil|m|million|mn|mil|k|thousand)?$/i);
  if (m) {
    const val = parseFloat(m[1]);
    if (!Number.isFinite(val) || val <= 0) return 0;
    const unit = (m[2] || "").toLowerCase();
    if (unit.startsWith("q")) return Math.round(val * 1e15);
    if (unit.startsWith("t")) return Math.round(val * 1e12);
    if (unit.startsWith("b")) return Math.round(val * 1e9);
    if (unit.startsWith("m")) return Math.round(val * 1e6);
    if (unit.startsWith("k")) return Math.round(val * 1e3);
    return Math.round(val);
  }
  return 0;
}

function showToast(msg, type = "info") {
  const container = $("toast-container");
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.textContent = msg;
  container.appendChild(el);
  setTimeout(() => el.remove(), 4000);
}

// ---------------------------------------------------------
// Init
// ---------------------------------------------------------
document.addEventListener("DOMContentLoaded", async () => {
  setupTabs();
  setupAuthEvents();
  setupActions();
  setupScheduleHandlers();

  // Check URL query for 1-tap mobile import (?import=cookie...)
  const params = new URLSearchParams(window.location.search);
  const importCookie = params.get("import");
  if (importCookie) {
    showToast("Importing session from mobile link...", "info");
    await handleCookieImport(importCookie);
    window.history.replaceState({}, document.title, window.location.pathname);
    return;
  }

  if (clientToken) {
    await refreshClientSession();
  } else {
    showAuthView();
  }

  // Poll active transfers every 2.5s if logged in
  setInterval(() => {
    if (clientToken) refreshClientSession();
  }, 2500);
});

function showAuthView() {
  $("auth-section").classList.remove("hidden");
  $("dashboard-section").classList.add("hidden");
  $("header-account-pill").classList.add("hidden");
}

function showDashboardView(account) {
  currentAccount = account;
  $("auth-section").classList.add("hidden");
  $("dashboard-section").classList.remove("hidden");
  $("header-account-pill").classList.remove("hidden");
  $("user-display-name").textContent = `@${account.user}`;
  $("meta-user").textContent = `${account.name} (@${account.user})`;
  $("client-balance").textContent = fmtMoney(account.money);
}

// ---------------------------------------------------------
// Two-Factor (2FA) Modal Helpers
// ---------------------------------------------------------
let currentTwoFactorChallenge = null;

function openTwoFactorModal(challenge, method, to) {
  currentTwoFactorChallenge = challenge;
  $("twofactor-code-input").value = "";
  
  if (method === "email") {
    $("twofactor-desc").textContent = to 
      ? `We emailed a 6-digit verification code to ${to}. Enter it below to complete connection:` 
      : "A 6-digit verification code was emailed to your address. Enter it below:";
    $("twofactor-resend-row").classList.remove("hidden");
  } else {
    $("twofactor-desc").textContent = "Type the 6-digit code your authenticator app shows for Lagos Life:";
    $("twofactor-resend-row").classList.add("hidden");
  }

  $("twofactor-modal").classList.remove("hidden");
  setTimeout(() => $("twofactor-code-input").focus(), 150);
}

function closeTwoFactorModal() {
  currentTwoFactorChallenge = null;
  $("twofactor-modal").classList.add("hidden");
}

// ---------------------------------------------------------
// Session API Calls
// ---------------------------------------------------------
async function refreshClientSession() {
  if (!clientToken) return;
  try {
    const res = await fetch(`${API}/api/client/status`, { headers: getHeaders() });
    if (res.ok) {
      const data = await res.json();
      showDashboardView(data.account);
      renderJobs(data.jobs || []);
    } else if (res.status === 401) {
      clientToken = null;
      localStorage.removeItem("lls_vip_token");
      showAuthView();
    }
  } catch (err) {
    console.error("Session refresh error:", err);
  }
}

async function handleCookieImport(cookie) {
  try {
    const res = await fetch(`${API}/api/client/import-cookie`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ cookie: cookie.trim() })
    });
    const data = await res.json();
    if (res.ok) {
      clientToken = data.token;
      localStorage.setItem("lls_vip_token", data.token);
      showToast(`Welcome ${data.account.name}!`, "success");
      showDashboardView(data.account);
    } else {
      showToast(data.error || "Failed to import session", "error");
    }
  } catch (err) {
    showToast(err.message, "error");
  }
}

// ---------------------------------------------------------
// Auth Tabs & Handlers
// ---------------------------------------------------------
function setupTabs() {
  // Auth tabs (Login vs Cookie)
  document.querySelectorAll(".auth-tab-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".auth-tab-btn").forEach(b => b.classList.remove("active"));
      document.querySelectorAll(".auth-tab-content").forEach(c => c.classList.remove("active"));
      btn.classList.add("active");
      const target = $(`auth-tab-${btn.dataset.auth}`);
      if (target) target.classList.add("active");
    });
  });

  // Mode tabs (Single vs Bulk vs Spray)
  document.querySelectorAll(".mode-tab-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".mode-tab-btn").forEach(b => b.classList.remove("active"));
      document.querySelectorAll(".mode-content").forEach(c => c.classList.remove("active"));
      btn.classList.add("active");
      const target = $(`mode-${btn.dataset.mode}`);
      if (target) target.classList.add("active");
    });
  });

  // Auto-select Auto-Sprayer tab if user visited /sprayer or #sprayer
  if (window.location.pathname.toLowerCase().includes("spray") || window.location.hash.toLowerCase().includes("spray")) {
    const sprayTabBtn = document.querySelector('.mode-tab-btn[data-mode="spray"]');
    if (sprayTabBtn) sprayTabBtn.click();
  }

  // Amount Chips for Single
  document.querySelectorAll("[data-amt]").forEach(chip => {
    chip.addEventListener("click", () => {
      document.querySelectorAll("[data-amt]").forEach(c => c.classList.remove("active"));
      chip.classList.add("active");
      const val = chip.dataset.amt;
      $("amount-input").value = fmtMoney(val).replace("₦", "");
    });
  });

  // Amount Chips for Bulk
  document.querySelectorAll("[data-bulk-amt]").forEach(chip => {
    chip.addEventListener("click", () => {
      document.querySelectorAll("[data-bulk-amt]").forEach(c => c.classList.remove("active"));
      chip.classList.add("active");
      $("bulk-amount-per").value = fmtMoney(chip.dataset.bulkAmt).replace("₦", "").replace(".00", "");
    });
  });
}

function setupAuthEvents() {
  // Direct Login Submit
  $("btn-submit-login").addEventListener("click", async () => {
    const user = $("login-username").value.trim().replace(/^@/, "");
    const pass = $("login-password").value;
    if (!user || !pass) return showToast("Enter your username and password", "error");

    showToast("Connecting to LagosLife...", "info");
    try {
      const res = await fetch(`${API}/api/client/login`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ username: user, password: pass })
      });
      const data = await res.json();
      if (data.twoFactorRequired) {
        openTwoFactorModal(data.challenge, data.method, data.to);
        showToast("Two-step login code required 🛡️", "info");
        return;
      }
      if (res.ok) {
        clientToken = data.token;
        localStorage.setItem("lls_vip_token", data.token);
        showToast(`Connected as ${data.account.name}!`, "success");
        showDashboardView(data.account);
      } else {
        showToast(data.error || "Login failed. Check credentials.", "error");
      }
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  // Two-Factor Modal Submit
  $("btn-twofactor-submit").addEventListener("click", async () => {
    const code = $("twofactor-code-input").value.trim();
    if (!code) return showToast("Enter your 6-digit code", "error");
    if (!currentTwoFactorChallenge) return showToast("Session expired. Please sign in again.", "error");

    showToast("Verifying two-step code...", "info");
    try {
      const res = await fetch(`${API}/api/client/2fa`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ challenge: currentTwoFactorChallenge, code })
      });
      const data = await res.json();
      if (res.ok && data.token) {
        closeTwoFactorModal();
        clientToken = data.token;
        localStorage.setItem("lls_vip_token", data.token);
        showToast(`Connected as ${data.account.name}! 🛡️`, "success");
        showDashboardView(data.account);
      } else {
        showToast(data.error || "Invalid verification code", "error");
      }
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  // Two-Factor Code Enter Key
  $("twofactor-code-input").addEventListener("keydown", e => {
    if (e.key === "Enter") {
      e.preventDefault();
      $("btn-twofactor-submit").click();
    }
  });

  // Two-Factor Modal Cancel
  $("btn-twofactor-cancel").addEventListener("click", () => {
    closeTwoFactorModal();
    showToast("Two-step verification cancelled", "info");
  });

  // Two-Factor Resend Email Code
  $("btn-twofactor-resend").addEventListener("click", async () => {
    if (!currentTwoFactorChallenge) return;
    showToast("Requesting new email code...", "info");
    try {
      const res = await fetch(`${API}/api/client/2fa/resend`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ challenge: currentTwoFactorChallenge })
      });
      const data = await res.json();
      if (res.ok) {
        showToast(`New verification code sent${data.to ? ` to ${data.to}` : ""}! 📧`, "success");
      } else {
        showToast(data.error || "Failed to resend code", "error");
      }
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  // Cookie Import Submit
  $("btn-submit-cookie").addEventListener("click", async () => {
    const raw = $("cookie-input").value.trim();
    if (!raw) return showToast("Paste your cookie string", "error");
    await handleCookieImport(raw);
  });

  // Copy Bookmarklet Code
  $("btn-copy-code").addEventListener("click", () => {
    const code = $("bookmarklet-code").textContent;
    navigator.clipboard.writeText(code);
    showToast("Bookmarklet code copied! Paste in lagoslife.app address bar", "success");
  });

  // Logout / Disconnect
  $("btn-logout").addEventListener("click", async () => {
    if (confirm("Disconnect and wipe your session from this server?")) {
      try {
        await fetch(`${API}/api/client/logout`, { method: "POST", headers: getHeaders() });
      } catch {}
      clientToken = null;
      localStorage.removeItem("lls_vip_token");
      currentAccount = null;
      showToast("Session wiped successfully", "info");
      showAuthView();
    }
  });

  // Refresh Balance Button
  $("btn-refresh-balance").addEventListener("click", async () => {
    await refreshClientSession();
    showToast("Balance updated", "info");
  });
}

// ---------------------------------------------------------
// Actions (Send & Bulk)
// ---------------------------------------------------------
function setupActions() {
  // Auto-populate and sync saved Transaction PIN across Single, Bulk & Spray forms
  const savedPin = localStorage.getItem("lls_user_pin") || "";
  const pinIds = ["single-pin-input", "bulk-pin-input", "spray-pin-input"];
  if (savedPin) {
    pinIds.forEach(id => {
      if ($(id)) $(id).value = savedPin;
    });
  }

  pinIds.forEach(id => {
    const el = $(id);
    if (el) {
      el.addEventListener("input", () => {
        const v = el.value.trim();
        if (v) localStorage.setItem("lls_user_pin", v);
        pinIds.forEach(otherId => {
          if (otherId !== id && $(otherId) && $(otherId).value !== v) {
            $(otherId).value = v;
          }
        });
      });
    }
  });

  // Recipient Lookup
  $("btn-resolve").addEventListener("click", () => resolveRecipient($("target-input").value));
  $("target-input").addEventListener("blur", () => resolveRecipient($("target-input").value));

  // Single Transfer Launch
  $("btn-send-single").addEventListener("click", async () => {
    const to = $("target-input").value.trim();
    const rawAmt = $("amount-input").value.trim();
    if (!to || !rawAmt) return showToast("Recipient and amount required", "error");

    const amount = parseAmount(rawAmt);
    if (amount <= 0) return showToast("Invalid amount", "error");

    let scheduledAt = null;
    const schedToggle = $("client-single-schedule-toggle");
    if (schedToggle && schedToggle.checked) {
      const schedTime = $("client-single-schedule-time")?.value;
      if (!schedTime) return showToast("Please select a target date and time", "error");
      const targetTs = new Date(schedTime).getTime();
      if (isNaN(targetTs) || targetTs <= Date.now()) {
        return showToast("Scheduled time must be in the future", "error");
      }
      scheduledAt = new Date(targetTs).toISOString();
    }

    const pin = ($("single-pin-input") ? $("single-pin-input").value.trim() : "") || (localStorage.getItem("lls_user_pin") || "");
    const twoStepCode = $("single-twostep-input") ? $("single-twostep-input").value.trim() : "";
    if (pin) {
      localStorage.setItem("lls_user_pin", pin);
      if ($("bulk-pin-input")) $("bulk-pin-input").value = pin;
    }

    showToast(scheduledAt ? "Queuing scheduled transfer..." : "Starting transfer in background...", "info");
    try {
      const res = await fetch(`${API}/api/client/send`, {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({ to, amount, scheduledAt, pin, twoStepCode })
      });
      const data = await res.json();
      if (res.ok) {
        showToast(scheduledAt ? "Transfer scheduled successfully! ⏰" : "Transfer actively streaming!", "success");
        $("amount-input").value = "";
        refreshClientSession();
      } else {
        showToast(data.error || "Failed to start transfer", "error");
      }
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  // Bulk Transfer Launch
  $("btn-send-bulk").addEventListener("click", async () => {
    const rawLines = $("bulk-recipients").value
      .split(/\r?\n|,(?!\d{3})\s*/)
      .map(s => s.trim().replace(/^\s*(?:\d+[\.\)]\s+|[\-\*\•]+\s*)/, "").replace(/^[\"\'\s]+|[\"\'\,\s]+$/g, "").trim())
      .filter(Boolean);
    const rawAmtStr = $("bulk-amount-per").value.trim();
    const amountPer = parseAmount(rawAmtStr);
    if (rawLines.length === 0) return showToast("Paste at least one username", "error");
    if (rawAmtStr && amountPer <= 0) return showToast("Invalid amount per person (e.g. 100B, 1T, 5T)", "error");

    let scheduledAt = null;
    const schedToggle = $("client-bulk-schedule-toggle");
    if (schedToggle && schedToggle.checked) {
      const schedTime = $("client-bulk-schedule-time")?.value;
      if (!schedTime) return showToast("Please select a target date and time", "error");
      const targetTs = new Date(schedTime).getTime();
      if (isNaN(targetTs) || targetTs <= Date.now()) {
        return showToast("Scheduled time must be in the future", "error");
      }
      scheduledAt = new Date(targetTs).toISOString();
    }

    const pin = ($("bulk-pin-input") ? $("bulk-pin-input").value.trim() : "") || (localStorage.getItem("lls_user_pin") || "");
    const twoStepCode = $("bulk-twostep-input") ? $("bulk-twostep-input").value.trim() : "";
    if (pin) {
      localStorage.setItem("lls_user_pin", pin);
      if ($("single-pin-input")) $("single-pin-input").value = pin;
    }

    showToast(scheduledAt ? `Queuing scheduled bulk for ${rawLines.length} players...` : `Launching bulk send to ${rawLines.length} players...`, "info");
    try {
      const res = await fetch(`${API}/api/client/batch`, {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({ recipients: rawLines, amountPerUser: amountPer, scheduledAt, pin, twoStepCode })
      });
      const data = await res.json();
      if (res.ok) {
        showToast(scheduledAt ? "Bulk transfer scheduled successfully! ⏰" : `Bulk distribution running for ${rawLines.length} players!`, "success");
        $("bulk-recipients").value = "";
        refreshClientSession();
      } else {
        showToast(data.error || "Bulk send failed", "error");
      }
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  // ---------------------------------------------------------
  // Auto-Sprayer (Money Gun) Controls
  // ---------------------------------------------------------
  function formatCompactNaira(amount) {
    const n = Number(amount) || 0;
    const fmt = (v, suffix) => {
      const s = v.toFixed(2).replace(/\.00$/, "").replace(/(\.\d)0$/, "$1");
      return `₦${s}${suffix}`;
    };
    if (n >= 1e12) return fmt(n / 1e12, "T");
    if (n >= 1e9) return fmt(n / 1e9, "B");
    if (n >= 1e6) return fmt(n / 1e6, "M");
    if (n >= 1e3) return fmt(n / 1e3, "K");
    return `₦${n.toLocaleString()}`;
  }

  let scannedPartyGuests = [];
  const selectedGuestIds = new Set();

  function getParsedPastedUsernames() {
    const raw = $("spray-bulk-usernames")?.value || "";
    return [...new Set(raw.split(/[\s,;]+/).map(u => u.trim().replace(/^@/, "")).filter(Boolean))];
  }

  function updateSprayButtonLabel() {
    const stack = Number($("spray-stack-input")?.value) || 1000000000;
    const count = Number($("spray-count-input")?.value) || 100;
    const pastedCount = getParsedPastedUsernames().length;
    const queueCount = selectedGuestIds.size + pastedCount;
    const bulkMode = $("spray-bulk-mode")?.value || "rotate";
    const effectiveCount = (queueCount > 0 && bulkMode === "per_person") ? (count * queueCount) : count;
    const total = stack * effectiveCount;
    const btnLabel = $("spray-btn-label");
    if (btnLabel) {
      if (queueCount > 0) {
        btnLabel.textContent = `💸 Bulk Spray ${queueCount} People (${effectiveCount}x = ${formatCompactNaira(total)} Total)`;
      } else {
        btnLabel.textContent = `💸 Spray ${count}x (${formatCompactNaira(total)} Total)`;
      }
    }
  }

  function renderScannedPartyGuests() {
    const listEl = $("spray-guests-list");
    const statusEl = $("spray-guests-status");
    if (!listEl) return;
    if (scannedPartyGuests.length === 0) {
      listEl.innerHTML = "";
      if (statusEl) statusEl.innerHTML = "Tap <b>Scan People at Party</b> to load everyone inside &amp; queue them up.";
      updateSprayButtonLabel();
      return;
    }
    if (statusEl) {
      statusEl.innerHTML = `Found <b>${scannedPartyGuests.length}</b> at party — <b>${selectedGuestIds.size}</b> queued`;
    }
    listEl.innerHTML = scannedPartyGuests.map(g => {
      const checked = selectedGuestIds.has(g.id);
      const badge = g.role === "Host" ? "👑" : g.role === "Cohost" ? "🎉" : (g.inRoom ? "🟢" : "🎟️");
      return `<button type="button" class="btn-chip spray-guest-chip ${checked ? "active-chip" : ""}" data-guest-id="${g.id}" style="font-size:11px; padding:4px 9px;">${checked ? "☑" : "☐"} ${badge} @${g.username}</button>`;
    }).join("");
    listEl.querySelectorAll(".spray-guest-chip").forEach(btn => {
      btn.addEventListener("click", () => {
        const gid = btn.dataset.guestId;
        if (selectedGuestIds.has(gid)) selectedGuestIds.delete(gid);
        else selectedGuestIds.add(gid);
        renderScannedPartyGuests();
      });
    });
    updateSprayButtonLabel();
  }

  if ($("spray-stack-input")) $("spray-stack-input").addEventListener("input", updateSprayButtonLabel);
  if ($("spray-count-input")) $("spray-count-input").addEventListener("input", updateSprayButtonLabel);
  if ($("spray-bulk-usernames")) $("spray-bulk-usernames").addEventListener("input", updateSprayButtonLabel);
  if ($("spray-bulk-mode")) $("spray-bulk-mode").addEventListener("change", updateSprayButtonLabel);

  if ($("btn-spray-select-all")) {
    $("btn-spray-select-all").addEventListener("click", () => {
      scannedPartyGuests.forEach(g => selectedGuestIds.add(g.id));
      renderScannedPartyGuests();
    });
  }
  if ($("btn-spray-clear-all")) {
    $("btn-spray-clear-all").addEventListener("click", () => {
      selectedGuestIds.clear();
      renderScannedPartyGuests();
    });
  }

  if ($("btn-scan-party-guests")) {
    $("btn-scan-party-guests").addEventListener("click", async () => {
      const partyKind = $("spray-party-kind") ? $("spray-party-kind").value : "house";
      const hostOrVenue = $("spray-host-input") ? $("spray-host-input").value.trim() : "";
      const target = $("spray-target-input") ? $("spray-target-input").value.trim() : "";
      if (!hostOrVenue && !target) {
        return showToast("Tap a Live Event above or enter the Host @username first", "error");
      }
      const statusEl = $("spray-guests-status");
      if (statusEl) statusEl.textContent = "⏳ Scanning people at party...";
      try {
        const res = await fetch(`${API}/api/client/spray/scan-guests`, {
          method: "POST",
          headers: getHeaders(),
          body: JSON.stringify({ partyKind, hostOrVenue, target, eventCode: selectedEventCode })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          if (statusEl) statusEl.textContent = data.error || "Failed to scan party guests";
          return showToast(data.error || "Failed to scan party guests", "error");
        }
        scannedPartyGuests = Array.isArray(data.guests) ? data.guests : [];
        selectedGuestIds.clear();
        scannedPartyGuests.forEach(g => selectedGuestIds.add(g.id));
        renderScannedPartyGuests();
        if (data.roomAccess === 403 && statusEl) {
          statusEl.innerHTML += ` <span style="color:#b45309;">(Door locked 403 — showing event faces only; tap Scan again once let in)</span>`;
        }
        showToast(`Scanned ${scannedPartyGuests.length} people at ${data.hostLabel || "party"}!`, "success");
      } catch (err) {
        if (statusEl) statusEl.textContent = err.message;
        showToast(err.message, "error");
      }
    });
  }

  document.querySelectorAll(".spray-stack-chip").forEach(chip => {
    chip.addEventListener("click", () => {
      document.querySelectorAll(".spray-stack-chip").forEach(c => c.classList.remove("active-chip"));
      chip.classList.add("active-chip");
      if ($("spray-stack-input")) $("spray-stack-input").value = chip.dataset.sprayStack;
      updateSprayButtonLabel();
    });
  });

  document.querySelectorAll(".spray-count-chip").forEach(chip => {
    chip.addEventListener("click", () => {
      document.querySelectorAll(".spray-count-chip").forEach(c => c.classList.remove("active-chip"));
      chip.classList.add("active-chip");
      if ($("spray-count-input")) $("spray-count-input").value = chip.dataset.sprayCount;
      updateSprayButtonLabel();
    });
  });

  let selectedEventCode = null;

  function applySprayPartyKindUI() {
    if (!$("spray-party-kind")) return;
    const isVenue = $("spray-party-kind").value === "venue";
    if ($("spray-host-label")) {
      $("spray-host-label").textContent = isVenue ? "Event Venue / Club ID" : "Party Host Username or ID";
    }
    if ($("spray-host-input")) {
      $("spray-host-input").placeholder = isVenue
        ? "e.g. boatCruise, lagRoyalHall, abjAsokoroHall, quilox"
        : "@host_username (auto-switches if at a venue!)";
    }
    if ($("spray-venue-chips")) {
      $("spray-venue-chips").style.display = isVenue ? "flex" : "none";
    }
    if ($("spray-host-hint")) {
      $("spray-host-hint").textContent = isVenue
        ? "Select a Venue chip above or tap a Live Event card to auto-fill."
        : "Type the Host @username or tap a Live Event above — we auto-enter the house/venue for you!";
    }
    if ($("spray-target-input")) {
      $("spray-target-input").placeholder = isVenue
        ? "@username of Celebrant / Player to spray"
        : "Defaults to Event/Party Host if left empty";
    }
  }

  if ($("spray-party-kind")) {
    $("spray-party-kind").addEventListener("change", applySprayPartyKindUI);
  }

  document.querySelectorAll(".spray-venue-chip").forEach(chip => {
    chip.addEventListener("click", () => {
      document.querySelectorAll(".spray-venue-chip").forEach(c => c.classList.remove("active-chip"));
      chip.classList.add("active-chip");
      if ($("spray-party-kind")) $("spray-party-kind").value = "venue";
      if ($("spray-host-input")) $("spray-host-input").value = chip.dataset.venue;
      applySprayPartyKindUI();
    });
  });

  async function loadLiveSprayEvents(silent = false) {
    const listEl = $("spray-live-events-list");
    if (!silent) showToast("Scanning LagosLife events, venues & active houses...", "info");
    if (listEl) {
      listEl.innerHTML = `<div style="font-size:12px; color:#6b7280;">⏳ Scanning live events & parties...</div>`;
    }
    try {
      const res = await fetch(`${API}/api/client/detect-party`, { headers: getHeaders() });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (listEl) listEl.innerHTML = `<div style="font-size:12px; color:#dc2626;">Sign in first to scan live events.</div>`;
        return;
      }

      const events = Array.isArray(data.events) ? data.events : [];
      const activeHomes = Array.isArray(data.activeHomes) ? data.activeHomes : [];

      if (listEl) {
        if (events.length === 0 && activeHomes.length === 0) {
          listEl.innerHTML = `<div style="font-size:12px; color:#6b7280;">No scheduled events found right now. Type any Host @username below!</div>`;
        } else {
          let html = "";
          for (const ev of events) {
            const timeBadge = ev.isLiveNow
              ? `<span style="background:#16a34a;color:#fff;padding:2px 6px;border-radius:99px;font-size:10px;font-weight:700;">🟢 LIVE</span>`
              : `<span style="background:#f59e0b22;color:#b45309;padding:2px 6px;border-radius:99px;font-size:10px;font-weight:600;">⏰ in ${Math.max(0, Math.floor(ev.minsUntil / 60))}h ${Math.max(0, ev.minsUntil % 60)}m</span>`;
            const locBadge = ev.partyKind === "venue"
              ? `${ev.placeEmoji || "🍾"} ${ev.placeLabel} (<code>${ev.place}</code>)`
              : `🏠 House (@${ev.host?.username || "host"})`;

            const hostUser = ev.host?.username || "";
            const cohostUser = ev.cohost?.username || "";
            html += `
              <div style="background:#fff; border:1px solid #e5e7eb; border-radius:10px; padding:8px 10px; display:flex; flex-direction:column; gap:6px;">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap;">
                  <strong style="font-size:13px; color:#111827;">${ev.title}</strong>
                  ${timeBadge}
                </div>
                <div style="font-size:11px; color:#4b5563;">${locBadge}</div>
                <div style="display:flex; gap:6px; flex-wrap:wrap;">
                  ${hostUser ? `<button type="button" class="btn-chip spray-pick-ev-btn" style="font-size:11px; padding:4px 10px; background:#eff6ff; color:#1d4ed8; border:1px solid #bfdbfe;" data-ev-code="${ev.code}" data-ev-kind="${ev.partyKind}" data-ev-loc="${ev.partyKind === "venue" ? ev.place : hostUser}" data-ev-target="${hostUser}">💸 Spray @${hostUser}</button>` : ""}
                  ${cohostUser ? `<button type="button" class="btn-chip spray-pick-ev-btn" style="font-size:11px; padding:4px 10px; background:#fdf2f8; color:#be185d; border:1px solid #fbcfe8;" data-ev-code="${ev.code}" data-ev-kind="${ev.partyKind}" data-ev-loc="${ev.partyKind === "venue" ? ev.place : hostUser}" data-ev-target="${cohostUser}">💸 Spray @${cohostUser}</button>` : ""}
                </div>
              </div>
            `;
          }
          if (activeHomes.length > 0) {
            html += `<div style="font-size:11px; font-weight:700; color:#4b5563; margin-top:4px;">🏠 Players Currently at Home (Tap to Spray at House):</div><div style="display:flex; gap:6px; flex-wrap:wrap;">`;
            for (const h of activeHomes) {
              html += `<button type="button" class="btn-chip spray-pick-ev-btn" style="font-size:11px; padding:4px 8px;" data-ev-code="" data-ev-kind="house" data-ev-loc="${h.username}" data-ev-target="${h.username}">🏠 @${h.username}</button>`;
            }
            html += `</div>`;
          }
          listEl.innerHTML = html;

          listEl.querySelectorAll(".spray-pick-ev-btn").forEach(btn => {
            btn.addEventListener("click", () => {
              const evKind = btn.dataset.evKind || "house";
              const evLoc = btn.dataset.evLoc || "";
              const evTarget = btn.dataset.evTarget || "";
              selectedEventCode = btn.dataset.evCode || null;
              if ($("spray-party-kind")) $("spray-party-kind").value = evKind;
              if ($("spray-host-input")) $("spray-host-input").value = evLoc;
              if ($("spray-target-input")) $("spray-target-input").value = evTarget;
              applySprayPartyKindUI();
              showToast(`Locked onto @${evTarget} (${evKind === "venue" ? `Venue: ${evLoc}` : `House: @${evLoc}`})!`, "success");
            });
          });
        }
      }

      if (!silent) {
        if (events.length > 0) {
          const first = events.find(e => e.isLiveNow) || events[0];
          selectedEventCode = first.code;
          if ($("spray-party-kind")) $("spray-party-kind").value = first.partyKind;
          if ($("spray-host-input")) $("spray-host-input").value = first.partyKind === "venue" ? first.place : (first.host?.username || "");
          if ($("spray-target-input")) $("spray-target-input").value = first.host?.username || "";
          applySprayPartyKindUI();
          showToast(`Loaded ${events.length} events! Tap any Celebrant button to lock on.`, "success");
        } else if (data.partyHost || data.venue) {
          if (data.partyHost) {
            if ($("spray-party-kind")) $("spray-party-kind").value = "house";
            if ($("spray-host-input")) $("spray-host-input").value = data.partyHost;
          } else if (data.venue) {
            if ($("spray-party-kind")) $("spray-party-kind").value = "venue";
            if ($("spray-host-input")) $("spray-host-input").value = data.venue;
          }
          applySprayPartyKindUI();
          showToast(`Detected active location: ${data.partyHost || data.venue}`, "success");
        }
      }
    } catch (err) {
      if (!silent) showToast("Type the Host @username directly in the box.", "info");
    }
  }

  if ($("btn-detect-party")) {
    $("btn-detect-party").addEventListener("click", () => loadLiveSprayEvents(false));
  }

  document.querySelectorAll('.mode-tab-btn[data-mode="spray"]').forEach(btn => {
    btn.addEventListener("click", () => loadLiveSprayEvents(true));
  });
  if (window.location.pathname.toLowerCase().includes("spray") || window.location.hash.toLowerCase().includes("spray")) {
    setTimeout(() => loadLiveSprayEvents(true), 600);
  }

  if ($("btn-start-spray")) {
    $("btn-start-spray").addEventListener("click", async () => {
      const partyKind = $("spray-party-kind") ? $("spray-party-kind").value : "house";
      const hostOrVenue = $("spray-host-input") ? $("spray-host-input").value.trim() : "";
      const target = $("spray-target-input") ? $("spray-target-input").value.trim() : "";
      const stackAmount = Number($("spray-stack-input")?.value) || 1000000000;
      const stackId = stackAmount >= 25000000000 ? "b50"
        : stackAmount >= 500000000 ? "b1"
        : stackAmount >= 25000000 ? "m50"
        : stackAmount >= 2500000 ? "m5"
        : stackAmount >= 250000 ? "k500"
        : stackAmount >= 25000 ? "k50"
        : stackAmount >= 2500 ? "k5" : "k1";
      const count = Number($("spray-count-input")?.value) || 100;
      const delayMs = Number($("spray-speed-select")?.value) || 350;
      const pin = ($("spray-pin-input") ? $("spray-pin-input").value.trim() : "") || (localStorage.getItem("lls_user_pin") || "");

      const selectedTargets = scannedPartyGuests.filter(g => selectedGuestIds.has(g.id)).map(g => ({ id: g.id, username: g.username }));
      const pastedUsernames = getParsedPastedUsernames();
      const skipIfNotInParty = $("spray-skip-absent") ? $("spray-skip-absent").checked : true;
      const bulkMode = $("spray-bulk-mode") ? $("spray-bulk-mode").value : "rotate";

      if (!hostOrVenue && !target && selectedTargets.length === 0 && pastedUsernames.length === 0) {
        return showToast("Tap a Live Event above or enter the Host @username", "error");
      }
      if (pin) {
        localStorage.setItem("lls_user_pin", pin);
      }

      showToast(`Arming Money Gun: ${count}x sprays (${stackId})...`, "info");
      try {
        const res = await fetch(`${API}/api/client/spray`, {
          method: "POST",
          headers: getHeaders(),
          body: JSON.stringify({
            partyKind,
            hostOrVenue,
            target,
            targets: selectedTargets,
            pastedUsernames,
            skipIfNotInParty,
            bulkMode,
            stackAmount,
            stackId,
            count,
            delayMs,
            pin,
            eventCode: selectedEventCode
          })
        });
        const rawText = await res.text();
        let data = {};
        try {
          data = rawText ? JSON.parse(rawText) : {};
        } catch {
          throw new Error(`Server error (${res.status}): Please refresh or wait 10s if Render is restarting.`);
        }
        if (res.ok) {
          const queuedCount = Array.isArray(data.queued) ? data.queued.length : 0;
          const skippedCount = Array.isArray(data.skipped) ? data.skipped.length : 0;
          const summaryMsg = queuedCount > 0
            ? `💸 Bulk Sprayer firing on ${queuedCount} people${skippedCount > 0 ? ` (skipped ${skippedCount} not at party)` : ""}!`
            : `💸 Auto-Sprayer firing ${count}x sprays! Check Active Transfers below.`;
          showToast(summaryMsg, "success");
          refreshClientSession();
        } else {
          showToast(data.error || "Failed to start Auto-Sprayer", "error");
        }
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  }

  if ($("btn-copy-sprayer-widget")) {
    $("btn-copy-sprayer-widget").addEventListener("click", async () => {
      const savedPinVal = localStorage.getItem("lls_user_pin") || "";
      const scriptCode = `(function(){if(document.getElementById("ll-moneygun")){document.getElementById("ll-moneygun").remove()}let s={on:false,timer:null,payload:null,url:"/api/spray/party",sent:0,max:100,speed:300,pin:${JSON.stringify(savedPinVal)}};const orig=window.fetch;window.fetch=async function(...a){const u=typeof a[0]==="string"?a[0]:(a[0]?.url||"");const o=a[1]||{};if(u.includes("/spray")&&o.method==="POST"&&o.body&&!o._mg){try{s.url=u;s.payload=JSON.parse(o.body);if(s.payload.pin)s.pin=s.payload.pin;uUI()}catch(e){}}return orig.apply(this,a)};const b=document.createElement("div");b.id="ll-moneygun";b.style.cssText="position:fixed;bottom:20px;right:20px;z-index:999999;background:#11131a;border:2px solid #d4af37;border-radius:14px;padding:14px;width:270px;color:#fff;font-family:sans-serif;box-shadow:0 12px 32px rgba(0,0,0,0.85)";b.innerHTML='<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><strong style="color:#f3d266">💸 Money Gun (100x)</strong><span id="mg-st" style="font-size:11px;padding:2px 8px;border-radius:99px;background:#333">Armed</span></div><div id="mg-info" style="font-size:12px;color:#aaa;margin-bottom:10px">Tap <b>Spray</b> once in-game to lock onto the Host/Target, then hit Start!</div><div style="display:flex;gap:6px;margin-bottom:8px"><input id="mg-max" type="number" value="100" min="1" max="5000" style="width:50%;padding:6px;border-radius:6px;border:1px solid #333;background:#1b1f2a;color:#fff;font-size:12px" title="Spray Count"><select id="mg-spd" style="width:50%;padding:6px;border-radius:6px;border:1px solid #333;background:#1b1f2a;color:#fff;font-size:12px"><option value="250">250ms ⚡</option><option value="350" selected>350ms 🚀</option><option value="600">600ms 🍾</option></select></div><button id="mg-btn" style="width:100%;padding:10px;border:none;border-radius:8px;background:linear-gradient(135deg,#d4af37,#b5891c);color:#000;font-weight:bold;cursor:pointer">▶ Start 100x Auto-Spray</button>';document.body.appendChild(b);function uUI(){const st=document.getElementById("mg-st"),inf=document.getElementById("mg-info"),btn=document.getElementById("mg-btn");if(s.payload){st.textContent=s.on?"Spraying":"Locked ✅";st.style.background=s.on?"#16a34a":"#2563eb";inf.innerHTML="Target Locked! Sent: <b>"+s.sent+" / "+s.max+"</b>"}btn.textContent=s.on?"⏹ Stop ("+s.sent+"/"+s.max+")":"▶ Start "+s.max+"x Auto-Spray";btn.style.background=s.on?"#dc2626":"linear-gradient(135deg,#d4af37,#b5891c)";btn.style.color=s.on?"#fff":"#000"}document.getElementById("mg-max").oninput=e=>{s.max=Number(e.target.value)||100;uUI()};document.getElementById("mg-spd").onchange=e=>{s.speed=Number(e.target.value)||350};document.getElementById("mg-btn").onclick=()=>{if(!s.payload){alert("Tap Spray ONCE inside the party first so Money Gun locks onto the exact Party & Host!");return}if(s.on){s.on=false;clearInterval(s.timer);uUI();return}s.on=true;s.sent=0;s.max=Number(document.getElementById("mg-max").value)||100;s.speed=Number(document.getElementById("mg-spd").value)||350;uUI();s.timer=setInterval(async()=>{if(!s.on||s.sent>=s.max){s.on=false;clearInterval(s.timer);uUI();return}const p={...s.payload,stack:s.payload?.stack||"b50",...(s.pin?{pin:s.pin}:{})};try{const r=await orig(s.url,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(p),_mg:true});if(r.ok){s.sent++;uUI()}}catch(e){}},s.speed)}})();`;
      try {
        await navigator.clipboard.writeText(scriptCode);
        showToast("Copied In-Game Money Gun script! Paste in LagosLife console.", "success");
      } catch (e) {
        showToast("Could not copy automatically", "error");
      }
    });
  }
}

// ---------------------------------------------------------
// Schedule UI Handlers
// ---------------------------------------------------------
function setupScheduleHandlers() {
  const configs = [
    {
      toggle: $("client-single-schedule-toggle"),
      panel: $("client-single-schedule-panel"),
      input: $("client-single-schedule-time"),
      preview: $("client-single-schedule-preview"),
      btnLabel: $("client-single-btn-label"),
      defaultLabel: "🚀 Launch Background Transfer",
      scheduledLabel: "⏰ Queue Scheduled Transfer"
    },
    {
      toggle: $("client-bulk-schedule-toggle"),
      panel: $("client-bulk-schedule-panel"),
      input: $("client-bulk-schedule-time"),
      preview: $("client-bulk-schedule-preview"),
      btnLabel: $("client-bulk-btn-label"),
      defaultLabel: "👥 Distribute to All",
      scheduledLabel: "⏰ Queue Scheduled Bulk"
    }
  ];

  configs.forEach(cfg => {
    if (!cfg.toggle) return;

    cfg.toggle.addEventListener("change", () => {
      if (cfg.toggle.checked) {
        cfg.panel.classList.remove("hidden");
        if (cfg.btnLabel) cfg.btnLabel.textContent = cfg.scheduledLabel;
        if (!cfg.input.value) {
          const d = new Date(Date.now() + 30 * 60 * 1000);
          cfg.input.value = formatDateTimeLocal(d);
        }
        updateSchedulePreview(cfg);
      } else {
        cfg.panel.classList.add("hidden");
        if (cfg.btnLabel) cfg.btnLabel.textContent = cfg.defaultLabel;
        if (cfg.preview) cfg.preview.textContent = "";
      }
    });

    if (cfg.input) {
      cfg.input.addEventListener("input", () => updateSchedulePreview(cfg));
    }
  });

  // Preset chips
  document.querySelectorAll(".btn-preset-chip").forEach(chip => {
    chip.addEventListener("click", () => {
      const target = chip.dataset.target; // client-single or client-bulk
      const input = $(`${target}-schedule-time`);
      const cfg = configs.find(c => c.input === input);
      if (!input || !cfg) return;

      const offset = chip.dataset.offset;
      const preset = chip.dataset.preset;
      const now = new Date();

      if (offset) {
        const targetDate = new Date(now.getTime() + parseInt(offset, 10) * 60 * 1000);
        input.value = formatDateTimeLocal(targetDate);
      } else if (preset === "tonight12") {
        const targetDate = new Date(now);
        targetDate.setHours(24, 0, 0, 0);
        input.value = formatDateTimeLocal(targetDate);
      } else if (preset === "tomorrow6") {
        const targetDate = new Date(now);
        targetDate.setDate(targetDate.getDate() + 1);
        targetDate.setHours(6, 0, 0, 0);
        input.value = formatDateTimeLocal(targetDate);
      }

      updateSchedulePreview(cfg);
    });
  });
}

function formatDateTimeLocal(d) {
  const pad = n => String(n).padStart(2, "0");
  const year = d.getFullYear();
  const month = pad(d.getMonth() + 1);
  const day = pad(d.getDate());
  const hours = pad(d.getHours());
  const minutes = pad(d.getMinutes());
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

function updateSchedulePreview(cfg) {
  if (!cfg.input || !cfg.preview) return;
  const val = cfg.input.value;
  if (!val) {
    cfg.preview.textContent = "";
    return;
  }

  const targetDate = new Date(val);
  const diffMs = targetDate.getTime() - Date.now();
  if (isNaN(diffMs) || diffMs <= 0) {
    cfg.preview.innerHTML = `<span style="color:var(--danger)">⚠️ Please choose a future time</span>`;
    return;
  }

  const hours = Math.floor(diffMs / (1000 * 60 * 60));
  const mins = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
  const timeStr = targetDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const dateStr = targetDate.toLocaleDateString([], { month: 'short', day: 'numeric' });

  let countdown = "";
  if (hours > 0) countdown = `${hours}h ${mins}m`;
  else countdown = `${mins}m`;

  cfg.preview.innerHTML = `<span>⏳ Commencing <strong>${dateStr} at ${timeStr}</strong> (in ~${countdown})</span>`;
}

async function resolveRecipient(query) {
  if (!query) return;
  const prevBox = $("target-preview");
  const prevName = $("target-name");
  const prevId = $("target-id");

  try {
    const res = await fetch(`${API}/api/resolve-recipient?q=${encodeURIComponent(query)}`);
    if (res.ok) {
      const data = await res.json();
      prevBox.classList.remove("hidden");
      prevName.textContent = data.name ? `${data.name} (@${data.username})` : `@${data.username}`;
      prevId.textContent = data.id;
      return data.id;
    }
  } catch {}
}

function buildTwoStepBoxHtml(j) {
  const is2fa = j.twoStepType === "2fa";
  const headerText = is2fa ? "🛡️ Two-Step 2FA Verification Required:" : "🛡️ Transaction PIN / Verification Required:";
  const subText = is2fa
    ? "Enter your 6-digit 2FA code (from Authenticator App or Email)"
    : "Enter your Transaction PIN (saved once for all chunks) or 6-digit 2FA code";
  const defaultVal = is2fa ? "" : (localStorage.getItem("lls_user_pin") || "");
  return `
    <div class="card-twostep-box" id="twostep-box-${j.id}" data-twostep-type="${j.twoStepType || 'pin'}">
      <div class="card-twostep-header">${headerText}</div>
      <div style="font-size:11px; opacity:0.85; margin: 3px 0 6px 0;">${subText}</div>
      <div class="card-twostep-controls">
        <input type="text" id="twostep-input-${j.id}" value="${defaultVal}" placeholder="PIN or 6-digit 2FA code" maxlength="10" class="mono-input card-twostep-field" autocomplete="off">
        <button class="card-twostep-btn" id="twostep-btn-${j.id}" onclick="submitCardTwoStep('${j.id}')">Submit & Send</button>
      </div>
      <div style="margin-top:5px; display:flex; justify-content:space-between; align-items:center;">
        <button type="button" class="btn-resend-twostep" style="background:none; border:none; color:var(--apple-blue, #0071e3); font-size:11px; cursor:pointer; padding:2px 0; text-decoration:underline;" onclick="resendClientEmailCode('${j.id}')">📧 Resend Email 2FA Code</button>
      </div>
    </div>
  `;
}

function formatDurationShort(ms) {
  const totalSec = Math.max(1, Math.ceil(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

function formatJobEta(j) {
  const isCompleted = j.status === "COMPLETED" || (j.total > 0 && j.remaining === 0);
  if (isCompleted) {
    return j.finishedAt
      ? `✅ Finished at ${new Date(j.finishedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
      : "✅ Finished";
  }
  if (j.status === "CANCELLED") return "🛑 Cancelled";
  if (j.status === "FAILED") return "⚠️ Stopped";

  const remTxs = Math.max(0, (j.totalTxs || 1) - (j.txCount || 0));
  const perTxMs = j.avgChunkMs || ((j.delayMs || 250) + 450);
  const estRemMs = j.estimatedFinishAt && j.status === "RUNNING"
    ? Math.max(0, j.estimatedFinishAt - Date.now())
    : remTxs * perTxMs;

  if (j.status === "SCHEDULED" && j.scheduledTimestamp) {
    const finishAt = new Date(j.scheduledTimestamp + estRemMs);
    return `⏱️ Est. duration: ~${formatDurationShort(estRemMs)} • Finishes ~${finishAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
  }
  if (j.status === "PAUSED") {
    return `⏸️ Paused (~${formatDurationShort(estRemMs)} left once resumed)`;
  }
  if (remTxs <= 0) return "⏱️ Finishing up...";
  const finishAt = new Date(Date.now() + estRemMs);
  return `⏱️ ETA: ~${formatDurationShort(estRemMs)} left (finishes ~${finishAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })})`;
}

// ---------------------------------------------------------
// Render Active Jobs
// ---------------------------------------------------------
function renderJobs(jobs) {
  const container = $("client-jobs-list");
  const badge = $("client-active-badge");
  const scheduled = jobs.filter(j => j.status === "SCHEDULED");
  const running = jobs.filter(j => j.status === "RUNNING");
  const paused = jobs.filter(j => j.status === "PAUSED");
  const awaitingCode = jobs.filter(j => j.status === "PAUSED" && j.remaining > 0 && !!j.needsTwoStep);

  if (badge) {
    if (awaitingCode.length > 0) {
      badge.textContent = `${awaitingCode.length} Needs PIN / 2FA`;
      badge.className = "active-badge badge-warning-pill";
    } else {
      badge.className = "active-badge";
      const parts = [];
      if (running.length > 0) parts.push(`${running.length} Running`);
      if (scheduled.length > 0) parts.push(`${scheduled.length} Scheduled`);
      if (paused.length > 0) parts.push(`${paused.length} Paused`);
      badge.textContent = parts.length > 0 ? parts.join(", ") : "0 Active";
    }
  }

  if (!jobs || jobs.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">☕</div>
        <p>No active transfers running right now. Choose a recipient and amount above!</p>
      </div>
    `;
    return;
  }

  // Remove empty state if present
  const emptyState = container.querySelector(".empty-state");
  if (emptyState) emptyState.remove();

  // Remove stale cards
  const activeIds = new Set(jobs.slice(0, 10).map(j => j.id));
  container.querySelectorAll(".job-card[data-job-id]").forEach(card => {
    if (!activeIds.has(card.dataset.jobId)) card.remove();
  });

  jobs.slice(0, 10).forEach(j => {
    const isScheduled = j.status === "SCHEDULED";
    const isCancelled = j.status === "CANCELLED";
    const isCompleted = j.status === "COMPLETED" || (j.total > 0 && j.remaining === 0);
    const isRunning = j.status === "RUNNING";
    const isPaused = j.status === "PAUSED";
    const needsTwoStep = isPaused && !isCancelled && !isCompleted && j.remaining > 0 && !!j.needsTwoStep;
    const pct = j.total > 0 ? Math.min(100, Math.round(((j.total - j.remaining) / j.total) * 100)) : 0;

    let countdownText = "";
    if (isScheduled && j.scheduledTimestamp) {
      const diffMs = j.scheduledTimestamp - Date.now();
      if (diffMs > 0) {
        const h = Math.floor(diffMs / 3600000);
        const m = Math.floor((diffMs % 3600000) / 60000);
        const s = Math.floor((diffMs % 60000) / 1000);
        countdownText = `⏳ Starts in: ${h > 0 ? `${h}h ` : ''}${m}m ${s}s`;
      } else {
        countdownText = `⏳ Starting imminently...`;
      }
    }

    const lastLog = j.logs && j.logs.length > 0 ? j.logs[j.logs.length - 1] : (isScheduled ? "Scheduled" : isPaused ? "Paused" : "Sending...");
    const etaText = formatJobEta(j);

    let actionButtons = "";
    if (isScheduled) {
      actionButtons = `
        <div class="job-actions">
          <button class="btn-pause btn-start-now-job" onclick="startNowClientJob('${j.id}')">Start Now</button>
          <button class="btn-stop" onclick="stopClientJob('${j.id}')">Cancel</button>
        </div>
      `;
    } else if (isRunning) {
      actionButtons = `
        <div class="job-actions">
          <button class="btn-pause" onclick="pauseClientJob('${j.id}')">Pause</button>
          <button class="btn-stop" onclick="stopClientJob('${j.id}')">Stop</button>
        </div>
      `;
    } else if (isPaused || needsTwoStep || j.status === "FAILED") {
      actionButtons = `
        <div class="job-actions">
          <button class="btn-resume" onclick="resumeClientJob('${j.id}')">${j.status === "FAILED" ? "Retry" : "Resume"}</button>
          <button class="btn-stop" onclick="stopClientJob('${j.id}')">${j.status === "FAILED" ? "Dismiss" : "Stop"}</button>
        </div>
      `;
    } else if (isCompleted) {
      actionButtons = `
        <div class="job-actions" style="align-items:center;">
          ${j.receiptId ? `<button class="btn-pause" onclick="shareReceipt('${j.receiptId}')" title="Share verified proof">🧾 Receipt</button>` : ""}
          <span style="font-size:11px; color:var(--apple-green); font-weight:700;">Completed</span>
          <button class="btn-dismiss-job" onclick="dismissClientJob('${j.id}')" title="Dismiss">✕</button>
        </div>
      `;
    } else if (isCancelled) {
      actionButtons = `
        <div class="job-actions" style="align-items:center;">
          ${j.receiptId ? `<button class="btn-pause" onclick="shareReceipt('${j.receiptId}')" title="View receipt">🧾 Receipt</button>` : ""}
          <span style="font-size:11px; color:var(--text-tertiary); font-weight:600;">Cancelled</span>
          <button class="btn-dismiss-job" onclick="dismissClientJob('${j.id}')" title="Dismiss">✕</button>
        </div>
      `;
    } else {
      actionButtons = `
        <div class="job-actions" style="align-items:center;">
          <span style="font-size:11px; color:var(--apple-red); font-weight:600;">${j.status}</span>
          <button class="btn-dismiss-job" onclick="dismissClientJob('${j.id}')" title="Dismiss">✕</button>
        </div>
      `;
    }

    let card = container.querySelector(`.job-card[data-job-id="${j.id}"]`);

    if (!card) {
      card = document.createElement("div");
      card.className = `job-card ${isScheduled ? 'scheduled' : ''}`;
      card.dataset.jobId = j.id;

      const twoStepBoxHtml = needsTwoStep ? buildTwoStepBoxHtml(j) : "";

      card.innerHTML = `
        <div class="job-header">
          <span class="job-title">
            ${isScheduled ? '<span class="badge-scheduled">Scheduled</span> ' : ''}
            To ${j.originalInput || j.targetLabel || j.target}
          </span>
          <div class="job-actions-slot">${actionButtons}</div>
        </div>
        <div class="twostep-slot">${twoStepBoxHtml}</div>
        <div class="progress-bar-bg">
          <div class="progress-bar-fill" style="width: ${pct}%; ${isScheduled ? 'background: var(--apple-purple);' : isPaused || needsTwoStep ? 'background: var(--apple-amber);' : ''}"></div>
        </div>
        <div class="job-meta">
          <span class="job-progress-text">${isScheduled ? countdownText : `Progress: ${pct}% (${j.txCount || 0} / ${j.totalTxs || 1} TXs)`}</span>
          <span class="job-remaining-text">Remaining: ${fmtMoney(j.remaining)}</span>
        </div>
        <div class="job-eta" style="font-size:11px; color:var(--text-secondary); margin-top:4px; font-weight:500;">${etaText}</div>
        <div class="job-log">${lastLog}</div>
      `;
      container.appendChild(card);

      const newInput = card.querySelector(`#twostep-input-${j.id}`);
      if (newInput) {
        newInput.addEventListener("keydown", e => {
          if (e.key === "Enter") {
            e.preventDefault();
            submitCardTwoStep(j.id);
          }
        });
      }
    } else {
      // In-place stable updates: preserve inputs and prevent blinking
      const actionsSlot = card.querySelector(".job-actions-slot");
      if (actionsSlot && actionsSlot.innerHTML !== actionButtons) {
        actionsSlot.innerHTML = actionButtons;
      }

      const twoStepSlot = card.querySelector(".twostep-slot");
      if (twoStepSlot) {
        const existingTwoStepBox = twoStepSlot.querySelector(".card-twostep-box");
        if (needsTwoStep && !existingTwoStepBox) {
          twoStepSlot.innerHTML = buildTwoStepBoxHtml(j);
          const input = twoStepSlot.querySelector(`#twostep-input-${j.id}`);
          if (input) {
            input.addEventListener("keydown", e => {
              if (e.key === "Enter") {
                e.preventDefault();
                submitCardTwoStep(j.id);
              }
            });
            setTimeout(() => input.focus(), 50);
          }
        } else if (needsTwoStep && existingTwoStepBox) {
          const btn = existingTwoStepBox.querySelector(".card-twostep-btn");
          if (btn && btn.disabled && (isPaused || j.status === 'PAUSED')) {
            btn.disabled = false;
            btn.textContent = "Submit & Send";
          }
        } else if (!needsTwoStep && existingTwoStepBox) {
          existingTwoStepBox.remove();
        }
      }

      const progressFill = card.querySelector(".progress-bar-fill");
      if (progressFill) {
        progressFill.style.width = `${pct}%`;
        progressFill.style.background = isScheduled ? 'var(--apple-purple)' : (isPaused || needsTwoStep) ? 'var(--apple-amber)' : '';
      }

      const progressText = card.querySelector(".job-progress-text");
      if (progressText) {
        progressText.textContent = isScheduled ? countdownText : `Progress: ${pct}% (${j.txCount || 0} / ${j.totalTxs || 1} TXs)`;
      }

      const remainingText = card.querySelector(".job-remaining-text");
      if (remainingText) {
        remainingText.textContent = `Remaining: ${fmtMoney(j.remaining)}`;
      }

      const etaEl = card.querySelector(".job-eta");
      if (etaEl && etaEl.textContent !== etaText) {
        etaEl.textContent = etaText;
      }

      const logEl = card.querySelector(".job-log");
      if (logEl && logEl.textContent !== lastLog) {
        logEl.textContent = lastLog;
      }
    }
  });
}

window.submitCardTwoStep = async jobId => {
  const input = document.getElementById(`twostep-input-${jobId}`);
  const box = document.getElementById(`twostep-box-${jobId}`);
  const type = box ? box.dataset.twostepType : "pin";
  const code = input ? input.value.trim() : "";
  if (!code) return showToast("Enter your PIN or 2FA code", "error");

  if (type !== "2fa") {
    localStorage.setItem("lls_user_pin", code);
    if ($("single-pin-input")) $("single-pin-input").value = code;
    if ($("bulk-pin-input")) $("bulk-pin-input").value = code;
  }

  const btn = document.getElementById(`twostep-btn-${jobId}`);
  if (btn) {
    btn.disabled = true;
    btn.textContent = "Verifying...";
  }

  showToast("Submitting & resuming transfer...", "info");
  try {
    await resumeClientJob(jobId, code);
  } finally {
    setTimeout(() => {
      const curBtn = document.getElementById(`twostep-btn-${jobId}`);
      if (curBtn && curBtn.disabled) {
        curBtn.disabled = false;
        curBtn.textContent = "Submit & Send";
      }
    }, 1500);
  }
};

window.resendClientEmailCode = async jobId => {
  try {
    showToast("Requesting email code from LagosLife...", "info");
    const res = await fetch(`${API}/api/client/resend-code`, {
      method: "POST",
      headers: getHeaders(),
      body: JSON.stringify({ jobId })
    });
    const data = await res.json();
    if (res.ok) {
      showToast(data.message || "Code sent to your email!", "success");
    } else {
      showToast(data.error || "Failed to trigger email code", "error");
    }
  } catch (err) {
    showToast(err.message, "error");
  }
};

window.dismissClientJob = async jobId => {
  try {
    const res = await fetch(`${API}/api/client/dismiss`, {
      method: "POST",
      headers: getHeaders(),
      body: JSON.stringify({ jobId })
    });
    if (res.ok) {
      await refreshClientSession();
    }
  } catch {}
};

window.startNowClientJob = async jobId => {
  try {
    const res = await fetch(`${API}/api/client/start-now`, {
      method: "POST",
      headers: getHeaders(),
      body: JSON.stringify({ jobId })
    });
    const data = await res.json();
    if (res.ok) {
      showToast("Transfer launched immediately", "success");
      refreshClientSession();
    } else {
      showToast(data.error || "Failed to trigger job", "error");
    }
  } catch (err) {
    showToast(err.message, "error");
  }
};

window.pauseClientJob = async jobId => {
  try {
    const res = await fetch(`${API}/api/client/pause`, {
      method: "POST",
      headers: getHeaders(),
      body: JSON.stringify({ jobId })
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      showToast("Transfer paused", "info");
      refreshClientSession();
    } else {
      showToast(data.error || "Failed to pause transfer", "error");
    }
  } catch (err) {
    showToast(err.message, "error");
  }
};

window.resumeClientJob = async (jobId, twoStepCode = null) => {
  try {
    const code = twoStepCode || (document.getElementById(`twostep-input-${jobId}`) ? document.getElementById(`twostep-input-${jobId}`).value.trim() : "") || (localStorage.getItem("lls_user_pin") || "");
    const res = await fetch(`${API}/api/client/resume`, {
      method: "POST",
      headers: getHeaders(),
      body: JSON.stringify({ jobId, pin: code, twoStepCode: code })
    });
    const data = await res.json();
    if (res.ok) {
      showToast("Transfer resumed!", "success");
      await refreshClientSession();
    } else {
      showToast(data.error || "Failed to resume transfer", "error");
      const btn = document.getElementById(`twostep-btn-${jobId}`);
      if (btn) {
        btn.disabled = false;
        btn.textContent = "Submit & Send";
      }
    }
  } catch (err) {
    showToast(err.message, "error");
    const btn = document.getElementById(`twostep-btn-${jobId}`);
    if (btn) {
      btn.disabled = false;
      btn.textContent = "Submit & Send";
    }
  }
};

window.stopClientJob = async jobId => {
  try {
    const res = await fetch(`${API}/api/client/stop`, {
      method: "POST",
      headers: getHeaders(),
      body: JSON.stringify({ jobId })
    });
    if (res.ok) {
      showToast("Transfer stopped", "info");
      refreshClientSession();
    }
  } catch (err) {
    showToast(err.message, "error");
  }
};

// ---------------------------------------------------------
// VLC-Style Voluntary Donate Modal (@milespete)
// ---------------------------------------------------------
(function setupDonateModal() {
  const modal = $("donate-modal");
  const openBtn = $("btn-open-donate");
  const bannerBtn = $("btn-banner-donate");
  const footerBtn = $("btn-footer-donate");
  const closeBtn = $("btn-donate-close");
  const copyBtn = $("btn-copy-donate-handle");
  const inAppSec = $("donate-inapp-section");
  const amtInput = $("donate-amount-input");
  const sendBtn = $("btn-send-donate");
  if (!modal) return;

  function openDonate() {
    const loggedInUser = String(currentAccount?.user || currentAccount?.username || "").toLowerCase().replace(/^@/, "");
    const canTipInApp = Boolean(clientToken && currentAccount && loggedInUser !== "milespete");
    if (inAppSec) inAppSec.classList.toggle("hidden", !canTipInApp);
    modal.classList.remove("hidden");
  }

  function closeDonate() {
    modal.classList.add("hidden");
  }

  openBtn?.addEventListener("click", openDonate);
  bannerBtn?.addEventListener("click", openDonate);
  footerBtn?.addEventListener("click", openDonate);
  closeBtn?.addEventListener("click", closeDonate);
  modal.addEventListener("click", (e) => {
    if (e.target === modal) closeDonate();
  });

  copyBtn?.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText("milespete");
      showToast("Copied @milespete to clipboard!", "success");
    } catch {
      showToast("Handle: @milespete", "info");
    }
  });

  document.querySelectorAll("[data-donate-amt]").forEach((chip) => {
    chip.addEventListener("click", () => {
      document.querySelectorAll("[data-donate-amt]").forEach((c) => c.classList.remove("active"));
      chip.classList.add("active");
      if (amtInput) amtInput.value = fmtMoney(chip.dataset.donateAmt).replace("₦", "").replace(".00", "");
    });
  });

  sendBtn?.addEventListener("click", async () => {
    const raw = (amtInput?.value || "").trim();
    const amount = parseAmount(raw);
    if (!amount || amount <= 0) return showToast("Enter a valid tip amount (e.g. 50B)", "error");
    sendBtn.disabled = true;
    sendBtn.textContent = "Sending tip...";
    try {
      const pin = ($("single-pin-input")?.value || "").trim() || undefined;
      const res = await fetch(`${API}/api/client/send`, {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({ to: "milespete", amount, pin })
      });
      const data = await res.json();
      if (res.ok) {
        showToast("Thank you for supporting Treasury! 💛", "success");
        if (amtInput) amtInput.value = "";
        closeDonate();
        refreshClientSession();
      } else {
        showToast(data.error || "Could not start tip transfer", "error");
      }
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      sendBtn.disabled = false;
      sendBtn.textContent = "Send Voluntary Tip to @milespete";
    }
  });
})();


// ---------------------------------------------------------
// Shareable Receipts, Public Config & Owner Daily Stats
// ---------------------------------------------------------
window.shareReceipt = async (receiptId) => {
  const url = `${window.location.origin}/receipt/${encodeURIComponent(receiptId)}`;
  try {
    if (navigator.share) {
      await navigator.share({ title: `MoneySender Receipt ${receiptId}`, url });
      return;
    }
  } catch {}
  try {
    await navigator.clipboard.writeText(url);
    showToast(`Receipt link copied (${receiptId})! Opening receipt...`, "success");
  } catch {}
  window.open(url, "_blank", "noopener");
};

async function loadPublicConfig() {
  try {
    const res = await fetch(`${API}/api/public/config`);
    if (!res.ok) return;
    const cfg = await res.json();
    if (cfg.communityUrl) {
      const btn = $("btn-community-link");
      const barLink = $("site-announcement-link");
      if (btn) btn.href = cfg.communityUrl;
      if (barLink) barLink.href = cfg.communityUrl;
    }
    if (cfg.announcement && !sessionStorage.getItem("ms_hide_announcement")) {
      const bar = $("site-announcement-bar");
      const barLink = $("site-announcement-link");
      if (barLink) barLink.textContent = cfg.announcement;
      if (bar) bar.classList.remove("hidden");
    }
  } catch {}
}

document.addEventListener("DOMContentLoaded", () => {
  loadPublicConfig();
  $("btn-dismiss-announcement")?.addEventListener("click", () => {
    sessionStorage.setItem("ms_hide_announcement", "1");
    $("site-announcement-bar")?.classList.add("hidden");
  });
  setupAuto2faAndHistory();
});

function escapeHtml(str) {
  return String(str ?? "").replace(/[&<>"']/g, (m) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[m]));
}

async function loadAuto2fa() {
  if (!clientToken) return;
  try {
    const res = await fetch(`${API}/api/client/auto2fa`, { headers: { "x-client-token": clientToken } });
    if (!res.ok) return;
    const d = await res.json();
    const input = $("auto2fa-alias-input");
    if (input) input.value = d.aliasEmail || "";
    const box = $("auto2fa-confirm-box");
    if (box) {
      if (d.confirmCode || d.confirmLink || d.lastCodeAt) {
        const parts = [];
        if (d.confirmCode) parts.push(`<strong>Gmail Confirmation Code:</strong> <code>${escapeHtml(d.confirmCode)}</code>`);
        if (d.confirmLink) parts.push(`<a href="${escapeHtml(d.confirmLink)}" target="_blank" rel="noopener" style="color:#86efac;font-weight:700;text-decoration:underline;">Click to Confirm Gmail Forwarding</a>`);
        if (d.lastCodeAt) parts.push(`<span>Last 2FA code received: ${new Date(d.lastCodeAt).toLocaleString()}</span>`);
        box.innerHTML = parts.join(" · ");
        box.classList.remove("hidden");
      } else {
        box.classList.add("hidden");
      }
    }
    const gUser = $("auto2fa-gmail-user");
    const gStatus = $("auto2fa-gmail-status");
    const gClear = $("btn-clear-gmail-imap");
    if (d.gmailConnected && d.gmailUser) {
      if (gUser && !gUser.value) gUser.value = d.gmailUser;
      if (gStatus) gStatus.innerHTML = `<span style="color:#86efac;">✅ Direct Gmail IMAP connected (${escapeHtml(d.gmailUser)})</span>`;
      if (gClear) gClear.classList.remove("hidden");
    } else {
      if (gStatus) gStatus.innerHTML = `Create a 16-char App Password at <code>myaccount.google.com/apppasswords</code> (never your main Gmail password).`;
      if (gClear) gClear.classList.add("hidden");
    }
  } catch {}
}

async function loadUserHistory() {
  if (!clientToken) return;
  const list = $("client-history-list");
  if (!list) return;
  try {
    const res = await fetch(`${API}/api/client/history`, { headers: { "x-client-token": clientToken } });
    if (!res.ok) return;
    const d = await res.json();
    const recs = d.receipts || [];
    if (!recs.length) {
      list.innerHTML = `<div class="empty-state"><p>No past transfer records yet.</p></div>`;
      return;
    }
    list.innerHTML = recs.map((r) => {
      const when = new Date(Number(r.finished_at || r.started_at || Date.now())).toLocaleString();
      const target = escapeHtml(r.target_label || (r.target_user ? `@${r.target_user}` : "Recipient"));
      return `
        <div class="glass-card" style="padding:12px 14px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
          <div>
            <div style="font-weight:700;font-size:0.9rem;">${target} <span style="opacity:0.65;font-size:0.78rem;">(${escapeHtml(r.status || "")})</span></div>
            <div style="font-size:0.78rem;color:#94a3b8;">Delivered ${fmtMoney(r.delivered_amount || 0)} / ${fmtMoney(r.total_amount || 0)} · ${when}</div>
          </div>
          <a href="/receipt/${encodeURIComponent(r.receipt_id)}" target="_blank" rel="noopener" class="btn btn-secondary btn-mini" style="text-decoration:none;">🧾 Receipt</a>
        </div>
      `;
    }).join("");
  } catch {}
}

function setupAuto2faAndHistory() {
  $("btn-copy-auto2fa")?.addEventListener("click", async () => {
    const val = $("auto2fa-alias-input")?.value || "";
    if (!val || val === "Loading...") return;
    try {
      await navigator.clipboard.writeText(val);
      showToast("Copied your Auto-2FA forwarding email!", "success");
    } catch {
      showToast(val, "info");
    }
  });
  $("btn-refresh-auto2fa")?.addEventListener("click", () => {
    loadAuto2fa();
    showToast("Refreshed Auto-2FA status", "info");
  });
  $("btn-save-gmail-imap")?.addEventListener("click", async () => {
    const gmailUser = $("auto2fa-gmail-user")?.value.trim() || "";
    const gmailAppPass = $("auto2fa-gmail-pass")?.value.trim() || "";
    if (!gmailUser || !gmailAppPass) return showToast("Enter Gmail address and App Password", "error");
    showToast("Verifying Gmail IMAP connection...", "info");
    try {
      const res = await fetch(`${API}/api/client/auto2fa/gmail`, {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({ gmailUser, gmailAppPass })
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) return showToast(d.error || "Gmail connection failed", "error");
      if ($("auto2fa-gmail-pass")) $("auto2fa-gmail-pass").value = "";
      showToast(`Connected ${d.gmailUser} for Auto-2FA!`, "success");
      loadAuto2fa();
    } catch (err) {
      showToast(err.message, "error");
    }
  });
  $("btn-clear-gmail-imap")?.addEventListener("click", async () => {
    try {
      const res = await fetch(`${API}/api/client/auto2fa/gmail`, {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({ gmailUser: "", gmailAppPass: "" })
      });
      if (res.ok) {
        if ($("auto2fa-gmail-user")) $("auto2fa-gmail-user").value = "";
        if ($("auto2fa-gmail-pass")) $("auto2fa-gmail-pass").value = "";
        showToast("Disconnected Gmail IMAP", "info");
        loadAuto2fa();
      }
    } catch {}
  });
  $("btn-refresh-history")?.addEventListener("click", () => {
    loadUserHistory();
    showToast("Refreshed history", "info");
  });
  setInterval(() => {
    if (clientToken && !$("dashboard-section")?.classList.contains("hidden")) {
      if (!$("auto2fa-alias-input")?.value || $("auto2fa-alias-input").value === "Loading...") loadAuto2fa();
      if ($("client-history-list")?.textContent.includes("Loading your transfer history")) loadUserHistory();
    }
  }, 2500);
}
