const puppeteer = require('puppeteer-core');
(async () => {
  const browser = await puppeteer.launch({
    executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
    headless: 'new',
    defaultViewport: { width: 1440, height: 900 }
  });
  const page = await browser.newPage();

  // 1. Connexion Direction
  try {
    console.log('Connexion Direction...');
    await page.goto('https://iml-digital.vercel.app/connexion', { waitUntil: 'networkidle2', timeout: 30000 });
    await page.type('input[type="email"], input[name="email"], input#email', 'directeur@imldigit.com');
    await page.type('input[type="password"], input[name="password"], input#password', 'ImlDigit2026!');
    await Promise.all([
      page.waitForNavigation({ waitUntil: 'networkidle2', timeout: 30000 }).catch(() => {}),
      page.click('button[type="submit"]')
    ]);
    await new Promise(r => setTimeout(r, 4000));
    await page.screenshot({ path: 'annexe_09_dashboard_direction.png' });
    console.log('Dashboard Direction capturé !');
  } catch(e) { console.error('Erreur Direction:', e.message); }

  // 2. Déconnexion / Connexion Agent
  try {
    console.log('Connexion Agent...');
    await page.goto('https://iml-digital.vercel.app/connexion', { waitUntil: 'networkidle2', timeout: 30000 });
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    await page.goto('https://iml-digital.vercel.app/connexion', { waitUntil: 'networkidle2', timeout: 30000 });
    await page.type('input[type="email"], input[name="email"], input#email', 'agent@imldigit.com');
    await page.type('input[type="password"], input[name="password"], input#password', 'ImlDigit2026!');
    await Promise.all([
      page.waitForNavigation({ waitUntil: 'networkidle2', timeout: 30000 }).catch(() => {}),
      page.click('button[type="submit"]')
    ]);
    await new Promise(r => setTimeout(r, 4000));
    await page.screenshot({ path: 'annexe_10_dashboard_agent.png' });
    console.log('Dashboard Agent capturé !');

    // Page Rendez-vous / Planification
    await page.goto('https://iml-digital.vercel.app/rendez-vous', { waitUntil: 'networkidle2', timeout: 30000 }).catch(() => {});
    await new Promise(r => setTimeout(r, 4000));
    await page.screenshot({ path: 'annexe_11_planification_rdv.png' });
    console.log('Planning RDV capturé !');

    // Page Candidatures Agent
    await page.goto('https://iml-digital.vercel.app/candidatures', { waitUntil: 'networkidle2', timeout: 30000 }).catch(() => {});
    await new Promise(r => setTimeout(r, 4000));
    await page.screenshot({ path: 'annexe_12_candidatures_agent.png' });
    console.log('Candidatures Agent capturé !');
  } catch(e) { console.error('Erreur Agent:', e.message); }

  await browser.close();
})();
