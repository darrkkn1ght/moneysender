// Quilox Automated Spender — Paste into LagosLife Browser DevTools Console while in the Quilox menu
// Dynamically finds and repeatedly clicks the most expensive enabled Quilox option
// Stop anytime by running: window.stopQuiloxSpender()

(async function runQuiloxSpender(options = {}) {
  const COUNT = options.count ?? 20;       // How many times to buy
  const DELAY_MS = options.delayMs ?? 900; // Delay between purchases (ms)
  const TARGET_LABEL = options.target ?? null; // Optional: force a specific button label

  window.__quiloxSpenderStop = false;
  window.stopQuiloxSpender = () => {
    window.__quiloxSpenderStop = true;
    console.warn("[Quilox Spender] Stop requested.");
  };

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function parsePrice(text) {
    const m = text.match(/₦\s*([\d,]+(?:\.\d+)?)\s*([mkb])?/i);
    if (!m) return 0;
    let num = Number(m[1].replace(/,/g, ""));
    const unit = (m[2] || "").toLowerCase();
    if (unit === "k") num *= 1e3;
    else if (unit === "m") num *= 1e6;
    else if (unit === "b") num *= 1e9;
    return num;
  }

  function findSpendButton() {
    const buttons = Array.from(document.querySelectorAll("button")).filter(
      (b) => !b.disabled && b.offsetParent !== null
    );

    if (TARGET_LABEL) {
      const exact = buttons.find((b) =>
        (b.innerText || "").toLowerCase().includes(TARGET_LABEL.toLowerCase())
      );
      if (exact) return { btn: exact, text: exact.innerText.replace(/\s+/g, " ").trim() };
    }

    // Pick the visible enabled button with the highest ₦ price (supports ₦500m, ₦1,000,000, etc.)
    const priced = buttons
      .map((b) => {
        const text = (b.innerText || "").replace(/\s+/g, " ").trim();
        return { btn: b, price: parsePrice(text), text };
      })
      .filter((x) => x.price > 0)
      .sort((a, b) => b.price - a.price);

    return priced[0] || null;
  }

  console.log(
    `%c[Quilox Spender] Starting: up to ${COUNT} purchases (${DELAY_MS}ms delay). Run window.stopQuiloxSpender() to stop.`,
    "color:#a855f7; font-weight:bold; font-size:13px;"
  );

  let bought = 0;
  for (let i = 1; i <= COUNT; i++) {
    if (window.__quiloxSpenderStop) break;

    const hit = findSpendButton();
    if (!hit) {
      console.error(
        `[Quilox Spender] No enabled priced button found. Make sure you are in Lagos with the Quilox menu open and enough cash!`
      );
      break;
    }

    hit.btn.click();
    bought++;
    console.log(`[Quilox Spender] #${bought}/${COUNT} -> ${hit.text}`);
    await sleep(DELAY_MS);
  }

  console.log(
    `%c[Quilox Spender] Done! Completed ${bought} purchase(s).`,
    "color:#16a34a; font-weight:bold; font-size:13px;"
  );
})();
