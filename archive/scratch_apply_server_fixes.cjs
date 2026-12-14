const fs = require('fs');

let serverSrc = fs.readFileSync('server.js', 'utf8').replace(/\r\n/g, '\n');

// 1. sendMoney
serverSrc = serverSrc.replace(
`    const body = { to, amount };
    if (twoStepCode && String(twoStepCode).trim()) {
      const codeStr = String(twoStepCode).trim();
      body.pin = codeStr;
      body.code = codeStr;
      body.twoStep = codeStr;
    }`,
`    const body = { to, amount };
    if (twoStepCode && String(twoStepCode).trim()) {
      const codeStr = String(twoStepCode).trim();
      body.pin = codeStr;
    }`
);

// 2. runClientWorker batch
const oldBatchWorkerCheck = `              const effectiveCode = job.twoStepCode || session.account.twoStepCode || null;
              const r = await sendMoney(session.account.cookie, resolved.id, sendAmt, null, effectiveCode);

              if (r.status === 200) {
                sendSuccess = true;
                if (effectiveCode) session.account.twoStepCode = effectiveCode;`;

const newBatchWorkerCheck = `              const effectiveCode = job.pin || job.twoStepCode || session.account.pin || session.account.twoStepCode || null;
              const r = await sendMoney(session.account.cookie, resolved.id, sendAmt, null, effectiveCode);

              if (r.status === 200) {
                sendSuccess = true;
                if (effectiveCode) {
                  session.account.pin = effectiveCode;
                  session.account.twoStepCode = effectiveCode;
                  job.pin = effectiveCode;
                  job.twoStepCode = effectiveCode;
                }`;

serverSrc = serverSrc.replace(oldBatchWorkerCheck, newBatchWorkerCheck);

// 3. runClientWorker single
const oldSingleWorkerCheck = `            const effectiveCode = job.twoStepCode || session.account.twoStepCode || null;
            const r = await sendMoney(session.account.cookie, job.target, sendAmt, null, effectiveCode);

            if (r.status === 200) {
              sendSuccess = true;
              if (effectiveCode) session.account.twoStepCode = effectiveCode;`;

const newSingleWorkerCheck = `            const effectiveCode = job.pin || job.twoStepCode || session.account.pin || session.account.twoStepCode || null;
            const r = await sendMoney(session.account.cookie, job.target, sendAmt, null, effectiveCode);

            if (r.status === 200) {
              sendSuccess = true;
              if (effectiveCode) {
                session.account.pin = effectiveCode;
                session.account.twoStepCode = effectiveCode;
                job.pin = effectiveCode;
                job.twoStepCode = effectiveCode;
              }`;

serverSrc = serverSrc.replace(oldSingleWorkerCheck, newSingleWorkerCheck);

// 4. In error handling in both loops: don't clear pin unless explicitly wrong
const oldBatchErrorPin = `                if (errLower.includes("two-step") || errLower.includes("two step") || errLower.includes("two factor") || errLower.includes("2fa") || errLower.includes("pin") || errLower.includes("passcode") || errLower.includes("verification") || errLower.includes("challenge") || errLower.includes("code required")) {
                  job.status = "PAUSED";
                  job.needsTwoStep = true;
                  job.twoStepCode = null;
                  session.account.twoStepCode = null;
                  job.logs.push(\`[\${new Date().toLocaleTimeString()}] 🛡️ Two-step / PIN required: "\${errMsg}". Enter code or PIN above to resume.\`);
                  activeJobs.delete(job.id);
                  return;
                }`;

const newBatchErrorPin = `                if (errLower.includes("two-step") || errLower.includes("two step") || errLower.includes("two factor") || errLower.includes("2fa") || errLower.includes("pin") || errLower.includes("passcode") || errLower.includes("verification") || errLower.includes("challenge") || errLower.includes("code required")) {
                  job.status = "PAUSED";
                  job.needsTwoStep = true;
                  if (errLower.includes("incorrect") || errLower.includes("invalid") || errLower.includes("wrong")) {
                    job.twoStepCode = null;
                    job.pin = null;
                    session.account.twoStepCode = null;
                    session.account.pin = null;
                  }
                  job.logs.push(\`[\${new Date().toLocaleTimeString()}] 🛡️ Transaction PIN required: "\${errMsg}". Enter your PIN to continue.\`);
                  activeJobs.delete(job.id);
                  return;
                }`;

serverSrc = serverSrc.replace(oldBatchErrorPin, newBatchErrorPin);

const oldSingleErrorPin = `              if (errLower.includes("two-step") || errLower.includes("two step") || errLower.includes("twofactor") || errLower.includes("two factor") || errLower.includes("2fa") || errLower.includes("pin") || errLower.includes("passcode") || errLower.includes("verification") || errLower.includes("challenge") || errLower.includes("code required")) {
                job.status = "PAUSED";
                job.needsTwoStep = true;
                job.twoStepCode = null;
                session.account.twoStepCode = null;
                job.logs.push(\`[\${new Date().toLocaleTimeString()}] 🛡️ Two-step / PIN required: "\${errMsg}". Enter code or PIN above to resume.\`);
                activeJobs.delete(job.id);
                return;
              }`;

const newSingleErrorPin = `              if (errLower.includes("two-step") || errLower.includes("two step") || errLower.includes("twofactor") || errLower.includes("two factor") || errLower.includes("2fa") || errLower.includes("pin") || errLower.includes("passcode") || errLower.includes("verification") || errLower.includes("challenge") || errLower.includes("code required")) {
                job.status = "PAUSED";
                job.needsTwoStep = true;
                if (errLower.includes("incorrect") || errLower.includes("invalid") || errLower.includes("wrong")) {
                  job.twoStepCode = null;
                  job.pin = null;
                  session.account.twoStepCode = null;
                  session.account.pin = null;
                }
                job.logs.push(\`[\${new Date().toLocaleTimeString()}] 🛡️ Transaction PIN required: "\${errMsg}". Enter your PIN to continue.\`);
                activeJobs.delete(job.id);
                return;
              }`;

serverSrc = serverSrc.replace(oldSingleErrorPin, newSingleErrorPin);

// 5. In /api/client/send:
const oldClientSendPin = `  const effectiveCode = twoStepCode || pin || session.account.twoStepCode || null;
  if (effectiveCode) {
    session.account.twoStepCode = String(effectiveCode).trim();
  }`;

const newClientSendPin = `  const effectiveCode = String(pin || twoStepCode || session.account.pin || session.account.twoStepCode || "").trim() || null;
  if (effectiveCode) {
    session.account.pin = effectiveCode;
    session.account.twoStepCode = effectiveCode;
  }`;

serverSrc = serverSrc.replace(oldClientSendPin, newClientSendPin);

serverSrc = serverSrc.replace(
`    twoStepCode: effectiveCode ? String(effectiveCode).trim() : null,
    status: isScheduled ? "SCHEDULED" : "RUNNING",`,
`    pin: effectiveCode ? String(effectiveCode).trim() : null,
    twoStepCode: effectiveCode ? String(effectiveCode).trim() : null,
    status: isScheduled ? "SCHEDULED" : "RUNNING",`
);

// 6. In /api/client/batch:
serverSrc = serverSrc.replace(oldClientSendPin, newClientSendPin);

serverSrc = serverSrc.replace(
`    twoStepCode: effectiveCode ? String(effectiveCode).trim() : null,
    status: isScheduled ? "SCHEDULED" : "RUNNING",
    scheduledTimestamp,
    logs: [
      isScheduled
        ? \`[\${new Date().toLocaleTimeString()}] ⏰ Scheduled bulk transfer queued`,
`    pin: effectiveCode ? String(effectiveCode).trim() : null,
    twoStepCode: effectiveCode ? String(effectiveCode).trim() : null,
    status: isScheduled ? "SCHEDULED" : "RUNNING",
    scheduledTimestamp,
    logs: [
      isScheduled
        ? \`[\${new Date().toLocaleTimeString()}] ⏰ Scheduled bulk transfer queued`
);

// 7. In /api/client/resume:
const oldResumeBody = `  const providedCode = twoStepCode || code;
  if (providedCode) {
    const cleanCode = String(providedCode).trim();
    
    // If account requires 2FA or code is 6 digits, verify directly with LagosLife 2FA endpoint
    if (cleanCode.length === 6 || job.needsTwoStep) {
      try {
        const twoFaRes = await fetch("https://lagoslife.app/api/auth/2fa", {
          method: "POST",
          headers: {
            cookie: session.account.cookie,
            "content-type": "application/json",
            "origin": "https://lagoslife.app",
            "referer": "https://lagoslife.app/",
            "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36"
          },
          body: JSON.stringify({ action: "step", code: cleanCode })
        });
        const twoFaData = await twoFaRes.json().catch(() => ({}));
        
        if (twoFaRes.ok) {
          const newCookies = (typeof twoFaRes.headers.getSetCookie === "function" ? twoFaRes.headers.getSetCookie() : [])
            .map(c => c.split(";")[0]);
          if (newCookies.length) {
            session.account.cookie = mergeCookies(session.account.cookie, newCookies);
          }
          job.logs.push(\`[\${new Date().toLocaleTimeString()}] 🛡️ Two-Step 2FA verified with LagosLife! Session elevated ✅\`);
          job.twoStepCode = cleanCode;
          session.account.twoStepCode = cleanCode;
          job.needsTwoStep = false;
        } else if (twoFaData.error && twoFaData.error !== "Unknown action") {
          job.logs.push(\`[\${new Date().toLocaleTimeString()}] ❌ Two-step verification failed: \${twoFaData.error}\`);
          return res.status(400).json({ error: twoFaData.error, job });
        } else {
          job.twoStepCode = cleanCode;
          session.account.twoStepCode = cleanCode;
          job.needsTwoStep = false;
        }
      } catch (err) {
        console.error("2FA step error:", err.message);
        job.twoStepCode = cleanCode;
        session.account.twoStepCode = cleanCode;
        job.needsTwoStep = false;
      }
    } else {
      job.twoStepCode = cleanCode;
      session.account.twoStepCode = cleanCode;
      job.needsTwoStep = false;
    }
  }`;

const newResumeBody = `  const providedCode = pin || twoStepCode || code;
  if (providedCode) {
    const cleanCode = String(providedCode).trim();
    job.pin = cleanCode;
    job.twoStepCode = cleanCode;
    session.account.pin = cleanCode;
    session.account.twoStepCode = cleanCode;
    job.needsTwoStep = false;
    job.logs.push(\`[\${new Date().toLocaleTimeString()}] 🔒 Transaction PIN registered (\${cleanCode.replace(/./g, '•')}) ✅\`);
  }`;

serverSrc = serverSrc.replace(oldResumeBody, newResumeBody);

fs.writeFileSync('server.js', serverSrc.replace(/\n/g, '\r\n'), 'utf8');
console.log('server.js patched successfully!');
