import fs from "fs";
import path from "path";

async function findModule() {
  const res = await fetch("https://lagoslife.app/");
  const html = await res.text();
  const scripts = [...html.matchAll(/src="([^"]+\.js)"/g)].map(m => m[1]);
  for (const s of scripts) {
    const url = s.startsWith("http") ? s : "https://lagoslife.app" + s;
    const r = await fetch(url);
    const text = await r.text();
    if (text.includes("twoFactorDo")) {
      console.log("FOUND twoFactorDo in:", url);
      const idx = text.indexOf("twoFactorDo");
      console.log(text.slice(Math.max(0, idx - 100), idx + 300));
    }
  }
}
findModule();
