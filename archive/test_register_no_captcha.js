async function testRegisterNoCaptcha() {
  const username = 'testlldc_' + Math.floor(Math.random() * 100000);
  const body = {
    username,
    password: 'Password123!',
    name: 'Test Citizen',
    email: username + '@gmail.com',
    adult: true,
    born: '2000-01-01'
  };

  const res = await fetch('https://lagoslife.app/api/auth/register', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json',
      'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    },
    body: JSON.stringify(body)
  });

  const data = await res.json().catch(() => ({}));
  console.log('Register without captcha status:', res.status, data);
  console.log('Set-Cookie headers:', res.headers.get('set-cookie'));
}

testRegisterNoCaptcha().catch(console.error);
