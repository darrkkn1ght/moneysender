const fs = require('fs');

let clientSrc = fs.readFileSync('public/client.js', 'utf8').replace(/\r\n/g, '\n');

// 1. In setupClientTransferForms, add PIN syncing with localStorage
const oldSetupStart = `function setupClientTransferForms() {
  // Mode switcher tabs
  const tabSingle = $("tab-single");`;

const newSetupStart = `function setupClientTransferForms() {
  // Sync saved PIN from device storage
  const savedPin = localStorage.getItem("lls_user_pin") || "";
  if (savedPin) {
    if ($("single-twostep-input")) $("single-twostep-input").value = savedPin;
    if ($("bulk-twostep-input")) $("bulk-twostep-input").value = savedPin;
  }
  ["single-twostep-input", "bulk-twostep-input"].forEach(id => {
    const el = $(id);
    if (el) {
      el.addEventListener("input", () => {
        const v = el.value.trim();
        if (v) localStorage.setItem("lls_user_pin", v);
        const otherId = id === "single-twostep-input" ? "bulk-twostep-input" : "single-twostep-input";
        if ($(otherId) && $(otherId).value !== v) $(otherId).value = v;
      });
    }
  });

  // Mode switcher tabs
  const tabSingle = $("tab-single");`;

clientSrc = clientSrc.replace(oldSetupStart, newSetupStart);

// 2. In Single send:
const oldSingleSend = `    const twoStepCode = $("single-twostep-input") ? $("single-twostep-input").value.trim() : "";

    showToast(scheduledAt ? "Queuing scheduled transfer..." : "Starting transfer in background...", "info");
    try {
      const res = await fetch(\`\${API}/api/client/send\`, {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({ to, amount, scheduledAt, twoStepCode })
      });`;

const newSingleSend = `    const pin = ($("single-twostep-input") ? $("single-twostep-input").value.trim() : "") || (localStorage.getItem("lls_user_pin") || "");
    if (pin) localStorage.setItem("lls_user_pin", pin);

    showToast(scheduledAt ? "Queuing scheduled transfer..." : "Starting transfer in background...", "info");
    try {
      const res = await fetch(\`\${API}/api/client/send\`, {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({ to, amount, scheduledAt, pin, twoStepCode: pin })
      });`;

clientSrc = clientSrc.replace(oldSingleSend, newSingleSend);

// 3. In Bulk send:
const oldBulkSend = `    const twoStepCode = $("bulk-twostep-input") ? $("bulk-twostep-input").value.trim() : "";

    showToast(scheduledAt ? \`Queuing scheduled bulk for \${rawLines.length} players...\` : \`Launching bulk send to \${rawLines.length} players...\`, "info");
    try {
      const res = await fetch(\`\${API}/api/client/batch\`, {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({ recipients: rawLines, amountPerUser: amountPer, scheduledAt, twoStepCode })
      });`;

const newBulkSend = `    const pin = ($("bulk-twostep-input") ? $("bulk-twostep-input").value.trim() : "") || (localStorage.getItem("lls_user_pin") || "");
    if (pin) localStorage.setItem("lls_user_pin", pin);

    showToast(scheduledAt ? \`Queuing scheduled bulk for \${rawLines.length} players...\` : \`Launching bulk send to \${rawLines.length} players...\`, "info");
    try {
      const res = await fetch(\`\${API}/api/client/batch\`, {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({ recipients: rawLines, amountPerUser: amountPer, scheduledAt, pin, twoStepCode: pin })
      });`;

clientSrc = clientSrc.replace(oldBulkSend, newBulkSend);

// 4. Update card-twostep-box rendering and prefilling saved PIN
const oldCardBoxHtml1 = `        <div class="card-twostep-box" id="twostep-box-\${j.id}">
          <div class="card-twostep-header">🛡️ Two-Step Verification Required:</div>
          <div style="font-size:11px; opacity:0.85; margin: 3px 0 6px 0;">Enter your 6-digit code (from Authenticator App or Email) or PIN</div>
          <div class="card-twostep-controls">
            <input type="text" id="twostep-input-\${j.id}" placeholder="PIN or 6-digit code" maxlength="10" class="mono-input card-twostep-field" autocomplete="off">
            <button class="card-twostep-btn" id="twostep-btn-\${j.id}" onclick="submitCardTwoStep('\${j.id}')">Submit & Send</button>
          </div>
          <div style="margin-top:5px; display:flex; justify-content:space-between; align-items:center;">
            <button type="button" class="btn-resend-twostep" style="background:none; border:none; color:var(--apple-blue, #0071e3); font-size:11px; cursor:pointer; padding:2px 0; text-decoration:underline;" onclick="resendClientEmailCode('\${j.id}')">📧 Resend Email Code</button>
          </div>
        </div>`;

const newCardBoxHtml1 = `        <div class="card-twostep-box" id="twostep-box-\${j.id}">
          <div class="card-twostep-header">🛡️ Transaction PIN Required:</div>
          <div style="font-size:11px; opacity:0.85; margin: 3px 0 6px 0;">Enter your transaction PIN (it will be saved so you won't need to re-enter it)</div>
          <div class="card-twostep-controls">
            <input type="password" id="twostep-input-\${j.id}" value="\${localStorage.getItem('lls_user_pin') || ''}" placeholder="Enter PIN" maxlength="10" class="mono-input card-twostep-field" autocomplete="off">
            <button class="card-twostep-btn" id="twostep-btn-\${j.id}" onclick="submitCardTwoStep('\${j.id}')">Save PIN & Resume</button>
          </div>
        </div>`;

clientSrc = clientSrc.replace(oldCardBoxHtml1, newCardBoxHtml1);

const oldCardBoxHtml2 = `            <div class="card-twostep-box" id="twostep-box-\${j.id}">
              <div class="card-twostep-header">🛡️ Two-Step Verification Required:</div>
              <div style="font-size:11px; opacity:0.85; margin: 3px 0 6px 0;">Enter your 6-digit code (from Authenticator App or Email) or PIN</div>
              <div class="card-twostep-controls">
                <input type="text" id="twostep-input-\${j.id}" placeholder="PIN or 6-digit code" maxlength="10" class="mono-input card-twostep-field" autocomplete="off">
                <button class="card-twostep-btn" id="twostep-btn-\${j.id}" onclick="submitCardTwoStep('\${j.id}')">Submit & Send</button>
              </div>
              <div style="margin-top:5px; display:flex; justify-content:space-between; align-items:center;">
                <button type="button" class="btn-resend-twostep" style="background:none; border:none; color:var(--apple-blue, #0071e3); font-size:11px; cursor:pointer; padding:2px 0; text-decoration:underline;" onclick="resendClientEmailCode('\${j.id}')">📧 Resend Email Code</button>
              </div>
            </div>`;

const newCardBoxHtml2 = `            <div class="card-twostep-box" id="twostep-box-\${j.id}">
              <div class="card-twostep-header">🛡️ Transaction PIN Required:</div>
              <div style="font-size:11px; opacity:0.85; margin: 3px 0 6px 0;">Enter your transaction PIN (it will be saved so you won't need to re-enter it)</div>
              <div class="card-twostep-controls">
                <input type="password" id="twostep-input-\${j.id}" value="\${localStorage.getItem('lls_user_pin') || ''}" placeholder="Enter PIN" maxlength="10" class="mono-input card-twostep-field" autocomplete="off">
                <button class="card-twostep-btn" id="twostep-btn-\${j.id}" onclick="submitCardTwoStep('\${j.id}')">Save PIN & Resume</button>
              </div>
            </div>`;

clientSrc = clientSrc.replace(oldCardBoxHtml2, newCardBoxHtml2);

// 5. In submitCardTwoStep:
const oldSubmitCardTwoStep = `window.submitCardTwoStep = async jobId => {
  const input = document.getElementById(\`twostep-input-\${jobId}\`);
  const code = input ? input.value.trim() : "";
  if (!code) return showToast("Enter your PIN or 2FA code", "error");

  const btn = document.getElementById(\`twostep-btn-\${jobId}\`);
  if (btn) {
    btn.disabled = true;
    btn.textContent = "Verifying...";
  }

  showToast("Submitting PIN/code & resuming...", "info");
  try {
    await resumeClientJob(jobId, code);
  } finally {
    setTimeout(() => {
      const curBtn = document.getElementById(\`twostep-btn-\${jobId}\`);
      if (curBtn && curBtn.disabled) {
        curBtn.disabled = false;
        curBtn.textContent = "Submit & Send";
      }
    }, 1500);
  }
};`;

const newSubmitCardTwoStep = `window.submitCardTwoStep = async jobId => {
  const input = document.getElementById(\`twostep-input-\${jobId}\`);
  const code = (input ? input.value.trim() : "") || (localStorage.getItem("lls_user_pin") || "");
  if (!code) return showToast("Enter your Transaction PIN", "error");

  localStorage.setItem("lls_user_pin", code);
  if ($("single-twostep-input")) $("single-twostep-input").value = code;
  if ($("bulk-twostep-input")) $("bulk-twostep-input").value = code;

  const btn = document.getElementById(\`twostep-btn-\${jobId}\`);
  if (btn) {
    btn.disabled = true;
    btn.textContent = "Resuming...";
  }

  showToast("Saving PIN & resuming transfers...", "info");
  try {
    await resumeClientJob(jobId, code);
  } finally {
    setTimeout(() => {
      const curBtn = document.getElementById(\`twostep-btn-\${jobId}\`);
      if (curBtn && curBtn.disabled) {
        curBtn.disabled = false;
        curBtn.textContent = "Save PIN & Resume";
      }
    }, 1500);
  }
};`;

clientSrc = clientSrc.replace(oldSubmitCardTwoStep, newSubmitCardTwoStep);

// 6. In resumeClientJob:
const oldResumeClientJob = `window.resumeClientJob = async (jobId, twoStepCode = null) => {
  try {
    const code = twoStepCode || (document.getElementById(\`twostep-input-\${jobId}\`) ? document.getElementById(\`twostep-input-\${jobId}\`).value.trim() : "");
    const res = await fetch(\`\${API}/api/client/resume\`, {
      method: "POST",
      headers: getHeaders(),
      body: JSON.stringify({ jobId, twoStepCode: code })
    });`;

const newResumeClientJob = `window.resumeClientJob = async (jobId, twoStepCode = null) => {
  try {
    const code = twoStepCode || (document.getElementById(\`twostep-input-\${jobId}\`) ? document.getElementById(\`twostep-input-\${jobId}\`).value.trim() : "") || (localStorage.getItem("lls_user_pin") || "");
    if (code) {
      localStorage.setItem("lls_user_pin", code);
      if ($("single-twostep-input")) $("single-twostep-input").value = code;
      if ($("bulk-twostep-input")) $("bulk-twostep-input").value = code;
    }
    const res = await fetch(\`\${API}/api/client/resume\`, {
      method: "POST",
      headers: getHeaders(),
      body: JSON.stringify({ jobId, pin: code, twoStepCode: code })
    });`;

clientSrc = clientSrc.replace(oldResumeClientJob, newResumeClientJob);

fs.writeFileSync('public/client.js', clientSrc.replace(/\n/g, '\r\n'), 'utf8');
console.log('Patched public/client.js successfully!');

