const COOKIE = "ll_dev=2l08616a3s395t0d; ll_vid=102f439367af4102b904; ll_session=5f9b10ad4378b89d9e23ca49481ebc7e271c9e90674fbce2e671de35b2168a6c; ll_pass=eyJpIjoiYmM3NDU4Mzc5MzVkNDVlZmJmNDciLCJ1IjoibWlsZXNwZXRlIiwibiI6Ik1pbGVzIFBldGVyIiwidCI6IndPSXBFME9JR0ZRcTZ0a3AiLCJlIjoxNzk0MTYwMTY3NzQyfQ.50MbZp8CS-tAvNnKC5cthdPwqRjqmVXAe_k1VK_pAKA";

const TARGET_POST_IDS = [
  "489619d18d1e46909ed6",
  "c5218893e73645c6ad6b",
  "ea7239652030458bb47c",
  "e482158091584322a562",
  "006b76ffb7f748779774",
  "97237ec8e4b04447b138",
  "5e42595c75fb4bc1813a",
  "00c9d0d4427546e9a6e1",
  "c232bf03dfd74338b797",
  "ac5e9df6f7ae4fcb89f6",
  "47c524feb0cf4e81ba0f",
  "4c6db4db90454e52a77a",
  "23001a0af7854500b653",
  "5f758190be4049e9a78e",
  "fc6f08ffbb30408a8368",
  "ddaadccd30b049e48326",
  "aae14ac2840f4970ab25"
];

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function deletePost(id) {
  const res = await fetch("https://lagoslife.app/api/gist", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "cookie": COOKIE,
      "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
      "origin": "https://lagoslife.app",
      "referer": "https://lagoslife.app/"
    },
    body: JSON.stringify({ action: "delete", id })
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok && !!data.ok, status: res.status, data };
}

async function run() {
  console.log(`Starting deletion of ${TARGET_POST_IDS.length} money-selling posts...`);
  let count = 0;
  for (const id of TARGET_POST_IDS) {
    const res = await deletePost(id);
    if (res.ok) {
      count++;
      console.log(`✅ [${count}/${TARGET_POST_IDS.length}] Deleted post ${id}`);
    } else {
      console.warn(`❌ [${count}/${TARGET_POST_IDS.length}] Failed to delete ${id}:`, res.status, res.data);
    }
    await sleep(300);
  }
  console.log(`\n🎉 Successfully wiped all ${count}/${TARGET_POST_IDS.length} target posts!`);
}

run().catch(console.error);

