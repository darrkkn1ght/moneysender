async function testCaptcha() {
  const res = await fetch('https://lagoslife.app/api/captcha?for=signup');
  const d = await res.json().catch(() => ({}));
  console.log('Captcha status:', res.status, d);
}
testCaptcha();
