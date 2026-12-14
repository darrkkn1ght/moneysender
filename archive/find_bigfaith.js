import fs from "node:fs/promises";

async function main() {
  const accounts = JSON.parse(await fs.readFile("./data/accounts.json", "utf8"));
  const prince = accounts.find(a => a.user === "princedavid");
  const cookie = prince ? prince.cookie : "";

  const queries = ["Bigfaith_esq", "bigfaith", "bigfaith_esq", "Bigfaith"];
  for (const q of queries) {
    try {
      const res = await fetch(`https://lagoslife.app/api/players?q=${encodeURIComponent(q)}`, {
        headers: { cookie, accept: "application/json", "user-agent": "Mozilla/5.0" }
      });
      const data = await res.json();
      console.log(`Lookup result for "${q}":`, JSON.stringify(data, null, 2));
      if (Array.isArray(data) && data.length > 0) break;
      if (data.players && data.players.length > 0) break;
    } catch (e) {
      console.error(`Lookup error for ${q}:`, e.message);
    }
  }
}

main();
