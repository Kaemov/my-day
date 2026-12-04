const assert = require('node:assert/strict');
const {chromium} = require('playwright');

async function run() {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({viewport: {width: 360, height: 900}, timezoneId: 'Europe/Moscow'});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.clock.setFixedTime(new Date('2026-12-05T12:00:00+03:00'));
    await page.goto(process.env.MY_DAY_TEST_URL ?? 'http://127.0.0.1:8000/');
    const date = page.locator('#day-date');
    const choose = day => date.fill(day);
    const task = page.getByRole('checkbox', {name: 'Сдать отчёт'});
    const reading = page.getByRole('checkbox', {name: 'Почитать книгу'});
    const gym = page.getByRole('checkbox', {name: 'Сходить в зал'});
    const taskProgress = page.locator('#task-progress');
    const overall = page.locator('#overall-value');

    assert.equal(await date.inputValue(), '2026-12-05');
    assert.equal(await page.locator('#week-days button').count(), 7);
    await page.getByRole('button', {name: 'Следующая неделя'}).click();
    assert.equal(await date.inputValue(), '2026-12-12');
    await page.getByRole('button', {name: 'Предыдущая неделя'}).click();
    assert.equal(await date.inputValue(), '2026-12-05');
    await page.locator('#week-days button').first().click();
    assert.equal(await date.inputValue(), '2026-11-30');
    await page.getByRole('button', {name: 'Сегодня', exact: true}).click();
    assert.equal(await date.inputValue(), '2026-12-05');

    await choose('2026-12-06');
    assert.equal(await reading.isDisabled(), true);
    const title = page.getByRole('textbox', {name: 'Название дела'});
    await title.fill('   ');
    await page.getByRole('button', {name: 'Добавить'}).click();
    assert.equal(await page.locator('#task-list li').count(), 0);
    await title.fill('  Сдать отчёт  ');
    await title.press('Enter');
    assert.equal(await task.count(), 1);
    await task.check();
    assert.equal(await taskProgress.textContent(), 'Выполнено 1 из 1');
    await choose('2026-12-05');
    assert.equal(await task.count(), 0);

    for (const day of ['2026-11-30', '2026-12-02']) {
      await choose(day);
      await gym.check();
    }
    await choose('2026-12-03');
    assert.equal(await gym.count(), 0);
    assert.equal(await page.locator('.streak').nth(1).textContent(), '🔥 2');
    await choose('2026-12-04');
    assert.equal(await page.locator('.streak').nth(1).textContent(), '🔥 0');
    await gym.check();
    await reading.check();
    await choose('2026-12-05');
    assert.equal(await overall.textContent(), '1');
    await reading.check();
    assert.equal(await overall.textContent(), '2');
    await reading.uncheck();
    assert.equal(await overall.textContent(), '1');
    await reading.check();
    await choose('2026-12-06');
    assert.equal(await overall.textContent(), '2');
    await page.reload();
    assert.equal(await reading.isChecked(), true);
    assert.equal(await overall.textContent(), '2');
    await choose('2026-12-06');
    assert.equal(await task.isChecked(), true);

    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= 360), true);
    await page.reload();
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.textContent), 'К содержанию');
    await date.focus();
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.className), 'day');
    await page.keyboard.press('Enter');
    assert.equal(await date.inputValue(), '2026-11-30');

    await page.evaluate(() => {
      Storage.prototype.setItem = () => { throw new DOMException('Denied', 'QuotaExceededError'); };
    });
    await title.fill('Дело при отказе записи');
    await title.press('Enter');
    assert.equal(await page.locator('#storage-warning').isVisible(), true);
    assert.deepEqual(errors, []);
    console.log('M01–M07: браузерные проверки прошли');
  } finally {
    await browser.close();
  }
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
