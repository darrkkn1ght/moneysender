import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, "public")));

function readJsonSafe(file, def = null) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return def;
  }
}

function readLogTail(file, lines = 12) {
  try {
    const raw = fs.readFileSync(file, "utf8");
    const arr = raw.trim().split("\n").filter(Boolean);
    return arr.slice(-lines);
  } catch {
    return [];
  }
}

app.get("/api/radar-data", (req, res) => {
  const activePipelines = [];
  const completedPipelines = [];
  let totalDeliveredToday = 0;
  let totalTxs = 0;

  // 1. Valoflaylay (Active)
  const valo = readJsonSafe("./balances_miles_to_valoflaylay_1t.json");
  if (valo) {
    const isDone = valo.totalDelivered >= valo.totalTarget;
    const item = {
      id: valo.targetId,
      username: valo.targetUsername || "valoflaylay",
      sender: valo.sender || "milespete",
      target: valo.totalTarget || 1_000_000_000_000,
      delivered: valo.totalDelivered || 0,
      txCount: valo.txCount || 0,
      status: isDone ? "COMPLETED" : "ACTIVE",
      avatar: "⚡",
      note: isDone ? "₦1 Trillion Complete" : "Pumping 10B batches"
    };
    totalDeliveredToday += item.delivered;
    totalTxs += item.txCount;
    if (isDone) completedPipelines.push(item);
    else activePipelines.push(item);
  }

  // 2. _iamking_ (Active)
  const king = readJsonSafe("./balances_reze_to_iamking_500b.json");
  if (king) {
    const isDone = king.totalDelivered >= king.totalTarget;
    const item = {
      id: king.targetId,
      username: king.targetUsername || "_iamking_",
      sender: king.sender || "rezeeeee",
      target: king.totalTarget || 500_000_000_000,
      delivered: king.totalDelivered || 0,
      txCount: king.txCount || 0,
      status: isDone ? "COMPLETED" : "ACTIVE",
      avatar: "👑",
      note: isDone ? "₦500 Billion Complete" : "Pumping 10B batches"
    };
    totalDeliveredToday += item.delivered;
    totalTxs += item.txCount;
    if (isDone) completedPipelines.push(item);
    else activePipelines.push(item);
  }

  // 3. Andreanoe (Completed 1 Trillion)
  const andrea = readJsonSafe("./balances_princedavid_to_andreanoe_400b.json");
  const andreaBatch1 = readJsonSafe("./balances_princedavid_to_andreanoe_560b.json");
  let andreaDelivered = 40_000_000_000; // blaq
  let andreaTxs = 4;
  if (andreaBatch1) {
    andreaDelivered += (andreaBatch1.totalDelivered || 0);
    andreaTxs += (andreaBatch1.txCount || 0);
  }
  if (andrea) {
    andreaDelivered += (andrea.totalDelivered || 0);
    andreaTxs += (andrea.txCount || 0);
  }
  const isAndreaDone = andreaDelivered >= 1_000_000_000_000;
  const andreaItem = {
    id: "e9adf1c299d140aa967b",
    username: "andreanoe",
    sender: "princedavid",
    target: 1_000_000_000_000,
    delivered: andreaDelivered,
    txCount: andreaTxs,
    status: isAndreaDone ? "COMPLETED" : "ACTIVE",
    avatar: "🦙",
    note: isAndreaDone ? "₦1 Trillion Complete 🎉" : "Extension in progress"
  };
  totalDeliveredToday += andreaDelivered;
  totalTxs += andreaTxs;
  if (isAndreaDone) completedPipelines.push(andreaItem);
  else activePipelines.push(andreaItem);

  // 4. ZOLA7 (Paused at 500B)
  const zola = readJsonSafe("./balances_reze_to_zola7_1t.json");
  if (zola) {
    const item = {
      id: zola.targetId,
      username: zola.targetUsername || "ZOLA7",
      sender: zola.sender || "rezeeeee",
      target: zola.totalTarget || 1_000_000_000_000,
      delivered: zola.totalDelivered || 0,
      txCount: zola.txCount || 0,
      status: "PAUSED",
      avatar: "🛑",
      note: "Paused at ₦500B by user request"
    };
    totalDeliveredToday += item.delivered;
    totalTxs += item.txCount;
    completedPipelines.push(item);
  }

  // 5. Ycee23 (Completed 1 Trillion)
  const ycee = readJsonSafe("./balances_miles_to_yycee23_1t.json");
  if (ycee) {
    const item = {
      id: ycee.target || "701cde51cc244e88b190",
      username: ycee.username || "yycee23",
      sender: "milespete",
      target: ycee.totalTarget || 1_000_000_000_000,
      delivered: ycee.totalDelivered || 1_000_000_000_000,
      txCount: ycee.txCount || 100,
      status: "COMPLETED",
      avatar: "🔥",
      note: "₦1 Trillion Complete 🎉"
    };
    totalDeliveredToday += item.delivered;
    totalTxs += item.txCount;
    completedPipelines.push(item);
  }

  // 6. Big Baller 1 (Completed 1 Trillion)
  const baller = readJsonSafe("./bigballer_1t_state.json");
  if (baller) {
    const item = {
      id: baller.targetId || "f3e6cd707d3442bc8374",
      username: baller.targetUsername || "big_baller_1",
      sender: "princedavid + rezeeeee",
      target: baller.target || 1_000_000_000_000,
      delivered: baller.totalDelivered || 1_000_000_000_000,
      txCount: 100,
      status: "COMPLETED",
      avatar: "💎",
      note: "₦1 Trillion Complete 🎉"
    };
    totalDeliveredToday += item.delivered;
    totalTxs += item.txCount;
    completedPipelines.push(item);
  }

  // 7. CODEDPAID_ (Completed 250B)
  const coded = readJsonSafe("./codedpaid_250b_state.json");
  if (coded) {
    const item = {
      id: coded.targetId || "434f9571faa840c1bc4c",
      username: coded.targetUsername || "CODEDPAID_",
      sender: "Quad Account Team",
      target: coded.target || 250_000_000_000,
      delivered: coded.totalDelivered || 250_000_000_000,
      txCount: 25,
      status: "COMPLETED",
      avatar: "🛡️",
      note: "₦250 Billion Complete 🎉"
    };
    totalDeliveredToday += item.delivered;
    totalTxs += item.txCount;
    completedPipelines.push(item);
  }

  // 8. Zamanikoko (Completed 500B)
  const zamani = readJsonSafe("./zamanikoko_500b_state.json");
  if (zamani) {
    const item = {
      id: zamani.targetId || "d77c9642f6704f7ab60a",
      username: zamani.targetUsername || "zamanikoko",
      sender: "Quad Account Team",
      target: zamani.target || 500_000_000_000,
      delivered: zamani.totalDelivered || 500_000_000_000,
      txCount: 50,
      status: "COMPLETED",
      avatar: "🎯",
      note: "₦500 Billion Complete 🎉"
    };
    totalDeliveredToday += item.delivered;
    totalTxs += item.txCount;
    completedPipelines.push(item);
  }

  // Tera_d_Trillionare (Active)
  const tera = readJsonSafe("./balances_prince_to_tera_1t.json");
  if (tera) {
    const isDone = tera.totalDelivered >= tera.totalTarget;
    const item = {
      id: tera.targetId || "2bf24eb411ab44c9a3be",
      username: tera.targetUsername || "Tera_d_Trillionare",
      sender: tera.sender || "princedavid",
      target: tera.totalTarget || 1_000_000_000_000,
      delivered: tera.totalDelivered || 0,
      txCount: tera.txCount || 0,
      status: isDone ? "COMPLETED" : "ACTIVE",
      avatar: "🪐",
      note: isDone ? "₦1 Trillion Complete 🎉" : "Pumping 10B batches"
    };
    totalDeliveredToday += item.delivered;
    totalTxs += item.txCount;
    if (isDone) completedPipelines.push(item);
    else activePipelines.push(item);
  }

  // Collect recent logs across running pipelines
  const logs1 = readLogTail("./miles_to_valoflaylay_1t.log", 6);
  const logs2 = readLogTail("./reze_to_iamking_500b.log", 6);
  const logs3 = readLogTail("./prince_to_tera_1t.log", 6);
  const combinedLogs = [...logs1, ...logs2, ...logs3].slice(-18);

  res.json({
    activeCount: activePipelines.length,
    activePipelines,
    completedPipelines,
    totalDeliveredToday,
    totalTxs,
    recentLogs: combinedLogs
  });
});

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "tracker.html"));
});

app.get("/tracker", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "tracker.html"));
});

const server = app.listen(PORT, "0.0.0.0", () => {
  console.log(`🚀 Pipeline Visual Radar running at: http://localhost:${PORT}`);
}).on("error", (err) => {
  if (err.code === "EADDRINUSE") {
    const ALT_PORT = 3333;
    app.listen(ALT_PORT, "0.0.0.0", () => {
      console.log(`🚀 Pipeline Visual Radar running at: http://localhost:${ALT_PORT}`);
    });
  } else {
    console.error("Server error:", err);
  }
});
