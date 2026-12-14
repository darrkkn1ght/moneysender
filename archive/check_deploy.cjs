async function pollRender() {
  for (let i = 0; i < 20; i++) {
    try {
      const res = await fetch('https://moneysender.onrender.com/lagosgist', { cache: 'no-store' });
      const html = await res.text();
      if (html.includes('value="2000"')) {
        console.log('✅ Render has finished deploying!');
        return;
      }
      console.log(`[Attempt ${i + 1}] Still building on Render...`);
    } catch (e) {
      console.log(`[Attempt ${i + 1}] Server restarting...`);
    }
    await new Promise(r => setTimeout(r, 4000));
  }
}
pollRender();

