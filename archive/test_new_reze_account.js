import crypto from "node:crypto";

const COOKIE = "ll_dev=5f3n1l1q1l345y3h; ll_vid=b69141504ae04d81b660; ll_session=0a99b556d6a9de053fc9d822cbd458e131071b5ed41060700d6580bdcf58cc30; ll_pass=eyJpIjoiODIwYzBiNzkzNjU2NDg3MmJiNDMiLCJ1IjoicmV6ZWVlZWUiLCJuIjoiUmV6ZSIsInQiOiJxcTA0ZVl0QXlSb2t3WEdxIiwiZSI6MTc5MjU0MTU0ODk1N30.lRZwlwk6cR26-MD34kVOI9-8JJBUTcrohDzQcWi2j28";

async function testSend() {
  const res = await fetch("https://lagoslife.app/api/send", {
    method: "POST",
    headers: {
      "cookie": COOKIE,
      "content-type": "application/json",
      "accept": "application/json",
      "idempotency-key": crypto.randomUUID(),
      "user-agent": "Mozilla/5.0"
    },
    body: JSON.stringify({ to: "bc745837935d45efbf47", amount: 1000 })
  });
  const data = await res.json().catch(() => ({}));
  console.log("Send test status:", res.status, data);
}

testSend();
