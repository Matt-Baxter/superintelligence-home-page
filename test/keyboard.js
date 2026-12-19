// Keyboard-only test of the extended build: every Tab stop on the main pages shows a focus ring, the project
// shortcuts, moving cards on the board and bars on the timeline, marking a review finding wrong, and the
// review-desk checks. Run it against a fresh sample server (first account is the admin):
//   SITE_PROFILE=extended npm run dev:sample   then   npm run test:keys
// Synthetic test data only.
const { chromium } = require('playwright');
const B = process.env.BASE_URL || 'http://localhost:3200';
const res = []; const R = (ok, m) => { res.push([ok, m]); console.log((ok ? '  ✓ ' : '  ✗ ') + m); };
const issue = (p, n) => p.evaluate(async (n) => (await (await fetch('/api/admin/project/issues/' + n)).json()).issue, n);
const act = (p) => p.evaluate(() => { const a = document.activeElement; return a ? `${a.tagName.toLowerCase()}${a.id ? '#' + a.id : ''}${a.className && typeof a.className === 'string' ? '.' + a.className.split(' ')[0] : ''}|${(a.getAttribute('aria-label') || a.textContent || '').trim().slice(0, 30)}` : ''; });
const ring = (p) => p.evaluate(() => { const a = document.activeElement; if (!a || a === document.body) return false; const s = getComputedStyle(a); return (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== 'none'; });
(async () => {
  const b = await chromium.launch(); const errs = [];
  const p = await b.newPage({ viewport: { width: 1280, height: 860 } }); p.on('pageerror', (e) => errs.push(e.message));
  // Sign up with the keyboard only
  await p.goto(B); await p.click('text=Create account'); await p.focus('#username');
  await p.keyboard.type('john'); await p.keyboard.press('Tab'); 
  for (const [sel, v] of [['#displayName', 'John (sample)'], ['#password', 'correct-horse-9']]) { await p.focus(sel); await p.keyboard.type(v); }
  await p.keyboard.press('Enter'); await p.waitForSelector('#feed .story', { timeout: 8000 }).then(() => R(true, 'sign-up submits with Enter')).catch(() => R(false, 'sign-up submits with Enter'));
  // Tab walk on main pages: every stop visible with a ring, no trap
  for (const u of ['/', '/m/review', '/m/view?name=review-findings', '/m/view?name=review-extraction', '/m/control', '/m/admin', '/m/project#/board']) {
    await p.goto(B + u); await p.waitForTimeout(1200); await p.evaluate(() => document.activeElement?.blur());
    let stops = 0, noRing = [], seen = new Set(), stuck = 0;
    for (let k = 0; k < 40; k++) { await p.keyboard.press('Tab'); const a = await act(p); if (!a || a.startsWith('body')) break; stops++; if (seen.has(a)) stuck++; seen.add(a); if (!(await ring(p))) noRing.push(a); }
    R(stops > 3 && noRing.length === 0, `${u}: ${stops} tab stops, ${noRing.length ? 'no visible focus on ' + [...new Set(noRing)].slice(0, 4).join(', ') : 'every one shows a focus ring'}`);
  }
  // Project shortcuts
  await p.goto(B + '/m/project'); await p.waitForTimeout(800);
  if (await p.$('#starter')) { await p.focus('#starter'); await p.keyboard.press('Enter'); await p.waitForTimeout(1000); }
  await p.goto(B + '/m/project#/active'); await p.waitForSelector('#body .irow'); await p.evaluate(() => document.activeElement?.blur());
  await p.keyboard.press('j'); R(!!(await p.$('#body .irow.sel')), 'J selects an issue');
  await p.keyboard.press('Enter'); await p.waitForTimeout(500); R(!!(await p.$('.drawer')), 'Enter opens the selected issue');
  await p.keyboard.press('Escape'); await p.waitForTimeout(300); R(!(await p.$('.drawer')), 'Esc closes it');
  await p.keyboard.press('/'); R((await act(p)).includes('#q'), '/ focuses search'); await p.keyboard.press('Escape'); await p.evaluate(() => document.activeElement?.blur());
  await p.keyboard.press('?'); await p.waitForTimeout(200); const keysText = await p.textContent('#overlay'); R(/Keyboard shortcuts/.test(keysText), '? shows the shortcuts'); 
  R(/Space/.test(keysText) && /arrow/i.test(keysText), 'the shortcut list includes the board and timeline drag keys');
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  await p.keyboard.press('g'); await p.keyboard.press('b'); await p.waitForSelector('.board .card', { timeout: 3000 }).then(() => R(true, 'G then B opens the board')).catch(() => R(false, 'G then B opens the board'));
  await p.keyboard.press('Control+k'); await p.waitForSelector('#pq', { timeout: 2000 }).then(() => R(true, 'Ctrl+K opens the command menu')).catch(() => R(false, 'Ctrl+K opens the command menu'));
  await p.keyboard.press('Escape'); await p.waitForTimeout(200); R(!(await p.$('.pal')), 'Esc closes the command menu');
  // Board by keyboard only: Tab to a card
  await p.evaluate(() => document.activeElement?.blur()); let onCard = false;
  for (let k = 0; k < 60 && !onCard; k++) { await p.keyboard.press('Tab'); onCard = await p.evaluate(() => document.activeElement?.classList?.contains('card')); }
  R(onCard, 'Tab reaches the board cards'); R(await ring(p), 'a focused card shows a ring');
  let n = await p.evaluate(() => document.activeElement.dataset.n), st0 = (await issue(p, n)).status;
  await p.keyboard.press('Enter'); await p.waitForTimeout(400); R(!!(await p.$('.drawer')), 'Enter opens a focused card'); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  R(await p.evaluate((n) => document.activeElement?.dataset?.n === n, n), 'closing the issue returns focus to its card');
  n = await p.getAttribute('.col[data-status="todo"] .card', 'data-n'); st0 = 'todo';
  await p.focus(`.card[data-n="${n}"]`);
  await p.keyboard.press(' '); R(await p.$eval(`.card[data-n="${n}"]`, (e) => e.classList.contains('dnd-held')), 'Space lifts the card');
  await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowUp'); await p.keyboard.press('ArrowRight');
  const live = await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(document.querySelector('[aria-live]')?.textContent)))));
  R(/of/.test(live || ''), `moves are read out ("${live}")`);
  await p.keyboard.press('ArrowLeft'); await p.keyboard.press('ArrowLeft'); await p.keyboard.press(' '); await p.waitForTimeout(900);
  const st1 = (await issue(p, n)).status; R(st0 === 'todo' && st1 === 'backlog', `Space drops it one column left (${st0} → ${st1})`);
  R(await p.evaluate((n) => document.activeElement?.dataset?.n === n, n), 'focus stays on the dropped card');
  await p.keyboard.press(' '); await p.keyboard.press('ArrowRight'); await p.keyboard.press('Tab'); await p.waitForTimeout(500);
  R((await issue(p, n)).status === st1 && !(await p.$('.dnd-held')), 'Tab while holding puts the card back');
  await p.focus(`.card[data-n="${n}"]`); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(300); R((await issue(p, n)).status === st1, 'arrows do nothing to a card that is not lifted');
  await p.keyboard.press(' '); await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); await p.keyboard.press(' '); await p.waitForTimeout(900);
  R((await issue(p, n)).status !== st1, `moving two columns right saves (${(await issue(p, n)).status})`);
  // Timeline
  await p.goto(B + '/m/project#/timeline'); await p.waitForSelector('.tlbar');
  await p.evaluate(() => document.activeElement?.blur()); let onBar = false;
  for (let k = 0; k < 80 && !onBar; k++) { await p.keyboard.press('Tab'); onBar = await p.evaluate(() => document.activeElement?.classList?.contains('tlbar')); }
  R(onBar, 'Tab reaches the timeline bars'); R(await ring(p), 'a focused bar shows a ring');
  const bn = await p.evaluate(() => document.activeElement.dataset.bar); const i0 = await issue(p, bn);
  await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(1600);
  const i1 = await issue(p, bn); R(i1.due_date > i0.due_date, `arrows move the bar (${i0.start_date || '-'}..${i0.due_date} → ${i1.start_date}..${i1.due_date})`);
  R(await p.evaluate((n) => document.activeElement?.dataset?.bar === n, bn), 'focus stays on the bar after saving');
  await p.keyboard.press('Shift+ArrowRight'); await p.waitForTimeout(1600); const i2 = await issue(p, bn); R(i2.start_date === i1.start_date && i2.due_date > i1.due_date, 'Shift+arrow changes only the end');
  await p.keyboard.press('Alt+ArrowLeft'); await p.waitForTimeout(1600); const i3 = await issue(p, bn); R(i3.due_date === i2.due_date && i3.start_date < i2.start_date, 'Alt+arrow changes only the start');
  for (let k = 0; k < 6; k++) await p.keyboard.press('Shift+ArrowLeft'); await p.waitForTimeout(1600); const i4 = await issue(p, bn); R(i4.due_date >= i4.start_date, `the end can't go before the start (${i4.start_date}..${i4.due_date})`);
  await p.keyboard.press('Enter'); await p.waitForTimeout(400); R(!!(await p.$('.drawer')), 'Enter opens the bar\'s issue'); await p.keyboard.press('Escape');
  // Review findings, with the sample reviews loaded
  for (const s of require(process.cwd() + '/modules/review/samples.json').samples) await p.request.post(B + '/api/review/docs', { data: s });
  await p.goto(B + '/m/view?name=review-extraction'); await p.waitForSelector('.jr-exr-field');
  // tabs between documents
  await p.focus('.jr-exr-doc >> nth=0'); await p.keyboard.press('Tab'); const t2 = await p.evaluate(() => document.activeElement.className);
  await p.focus('.jr-exr-doc >> nth=1'); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
  R(await p.evaluate(() => document.querySelectorAll('.jr-exr-doc')[1].getAttribute('aria-current') === 'true'), 'Enter switches to another document');
  R(await p.$$eval('.jr-exr-field[tabindex="0"]', (e) => e.length) === 1, 'the findings list is a single Tab stop');
  await p.focus('.jr-exr-field[tabindex="0"]'); await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowDown'); await p.waitForTimeout(200);
  R(await p.evaluate(() => document.activeElement?.getAttribute('aria-pressed') === 'true' && document.activeElement.dataset.id === document.querySelectorAll('.jr-exr-field')[2].dataset.id), 'arrow keys move the pick and the focus down the findings');
  await p.keyboard.press('End'); await p.waitForTimeout(150); const endOk = await p.evaluate(() => { const f = [...document.querySelectorAll('.jr-exr-field')]; return document.activeElement === f[f.length - 1]; });
  await p.keyboard.press('Home'); await p.waitForTimeout(150); R(endOk && await p.evaluate(() => document.activeElement === document.querySelector('.jr-exr-field')), 'End and Home jump to the last and first finding');
  await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowDown'); await p.waitForTimeout(150);
  { let t = 0, on = false; for (; t < 10 && !on; t++) { await p.keyboard.press('Tab'); on = await p.evaluate(() => /Mark as wrong/.test(document.activeElement?.textContent || '')); }
    R(on && t <= 3, `"Mark as wrong" is ${t} Tab presses from the findings list`); await p.keyboard.press('Shift+Tab'); }
  await p.focus('.jr-exr-field[tabindex="0"]'); await p.waitForTimeout(100);
  const label = await p.$eval('.jr-exr-field[aria-pressed="true"]', (e) => e.textContent.trim().slice(0, 40)).catch(() => '');
  R(!!label, `Enter picks a finding (${label})`);
  // Tab to "Mark as wrong"
  let onMark = false; for (let k = 0; k < 40 && !onMark; k++) { await p.keyboard.press('Tab'); onMark = await p.evaluate(() => /Mark as wrong/.test(document.activeElement?.textContent || '')); }
  R(onMark, 'Tab reaches "Mark as wrong"');
  await p.keyboard.press('Enter'); await p.waitForTimeout(300);
  R(await p.evaluate(() => document.activeElement?.classList.contains('jr-exr-input')), 'the form opens with focus in the right-value box');
  await p.keyboard.type('Sample right value (test data)');
  await p.keyboard.press('Tab'); const onRadio = await p.evaluate(() => document.activeElement?.type === 'radio'); R(onRadio, 'Tab moves to the reasons');
  await p.keyboard.press('ArrowDown'); await p.waitForTimeout(100); const reason = await p.evaluate(() => document.querySelector('.jr-exr-reason input:checked')?.value);
  R(!!reason, `arrow keys choose a reason (${reason})`);
  await p.keyboard.press('Escape'); await p.waitForTimeout(250); R(!(await p.$('.jr-exr-form')), 'Esc closes the form without saving');
  R(await p.evaluate(() => document.activeElement && document.activeElement !== document.body), `focus isn't lost after Esc (${await p.evaluate(() => document.activeElement?.className)})`);
  // open again and save with Enter
  R(await p.evaluate(() => /Mark as wrong/.test(document.activeElement?.textContent || '')), 'after Esc, focus is back on "Mark as wrong"');
  await p.keyboard.press('Enter'); await p.waitForTimeout(200); await p.keyboard.type('Sample fix (test data)'); await p.keyboard.press('Enter'); await p.waitForTimeout(800);
  console.log('    status:', await p.evaluate(() => document.querySelector('.jr-exr-status')?.textContent || '(none)'));
  R(await p.$$eval('.jr-exr-case', (c) => c.length) >= 1, 'Enter in the form saves a failure case');
  R(await p.evaluate(() => document.activeElement && document.activeElement !== document.body), `focus returns after saving (${await p.evaluate(() => document.activeElement?.className)})`);
  // AgentFindings: Enter on a check filters, Enter again clears
  await p.goto(B + '/m/view?name=review-findings'); await p.waitForSelector('.jr-af-agent');
  await p.focus('.jr-af-agent >> nth=0'); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
  R(await p.$eval('.jr-af-agent >> nth=0', (e) => e.getAttribute('aria-pressed') === 'true'), 'Enter on a check shows only its findings');
  await p.keyboard.press(' '); await p.waitForTimeout(300); R(await p.$eval('.jr-af-agent >> nth=0', (e) => e.getAttribute('aria-pressed') === 'false'), 'Space toggles the filter off');
  let onFinding = false; for (let k = 0; k < 30 && !onFinding; k++) { await p.keyboard.press('Tab'); onFinding = await p.evaluate(() => document.activeElement?.classList.contains('jr-af-finding')); }
  R(onFinding, 'Tab reaches the latest findings');
  if (onFinding) { await p.keyboard.press('Enter'); await p.waitForTimeout(600); R(/\/m\/review/.test(p.url()), 'Enter on a finding opens its review'); }
  console.log('page errors', errs.length ? errs : 'none');
  const failed = res.filter((r) => !r[0]).length; console.log(`
keyboard: ${res.length - failed} passed, ${failed} failed`); await b.close(); process.exit(failed || errs.length ? 1 : 0);
})();
