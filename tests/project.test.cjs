const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

const store = new Map();
const elements = new Map();
function makeElement() {
  return {
    addEventListener() {}, append() {}, replaceChildren() {}, setAttribute() {},
    toggleAttribute() {}, contains() { return false; }, style: {setProperty() {}}
  };
}
const browser = vm.createContext({
  localStorage: {getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value)},
  document: {
    querySelector(selector) {
      if (!elements.has(selector)) elements.set(selector, makeElement());
      return elements.get(selector);
    },
    createElement: makeElement, addEventListener() {}
  },
  window: {addEventListener() {}}, setInterval() {}
});
const run = source => vm.runInContext(source, browser);
for (const script of ['planner.js', 'habits.js', 'calendar.js']) {
  run(fs.readFileSync(path.join(__dirname, '..', script), 'utf8'));
}

test('T01 — local date, leap day, year boundary and invalid date', () => {
  assert.equal(run('localToday(new Date(2026, 11, 5, 0, 15))'), '2026-12-05');
  assert.equal(run("shiftDay('2024-02-28', 1)"), '2024-02-29');
  assert.equal(run("shiftDay('2026-12-31', 1)"), '2027-01-01');
  assert.equal(run("shiftDay('0001-01-01', -1)"), null);
  assert.equal(run("validDay('2026-02-29')"), false);
});

test('T02 — tasks are filtered by date and count only completed entries', () => {
  run(`tasks = [
    {id: '1', title: 'Отчёт', date: '2026-12-04', done: true},
    {id: '2', title: 'Письмо', date: '2026-12-04', done: false},
    {id: '3', title: 'Семинар', date: '2026-12-05', done: true}
  ]`);
  assert.equal(run("JSON.stringify(getTaskDaySummary('2026-12-04'))"), '{"total":2,"done":1}');
  assert.equal(run("JSON.stringify(getTaskDaySummary('2026-12-05'))"), '{"total":1,"done":1}');
});

test('T03 — gym counts scheduled occurrences and ignores rest days', () => {
  run("habitMarks = {gym: ['2026-11-30', '2026-12-02'], reading: ['2026-12-04', '2026-12-05']}");
  assert.equal(run("getHabitStreak(habits[1], '2026-12-03', '2026-12-05')"), 2);
  assert.equal(run("getHabitStreak(habits[1], '2026-12-05', '2026-12-05')"), 0);
  assert.equal(run("getHabitStreak(habits[0], '2026-12-05', '2026-12-05')"), 2);
  assert.equal(run("getHabitDaySummary('2026-12-03').total"), 1);
});

test('T04 — open today preserves the previous streak and future dates use today', () => {
  run("habitMarks = {reading: ['2026-12-04']}");
  assert.equal(run("getHabitStreak(habits[0], '2026-12-05', '2026-12-05')"), 1);
  assert.equal(run("getHabitStreak(habits[0], '2026-12-08', '2026-12-05')"), 1);
  run("habitMarks.reading.push('2026-12-05')");
  assert.equal(run("getHabitStreak(habits[0], '2026-12-05', '2026-12-05')"), 2);
});

test('T05 — overall streak responds to tasks, habits and removal of a mark', () => {
  run(`tasks = [{title: 'Отчёт', date: '2026-12-05', done: false}];
    habitMarks = {reading: ['2026-12-04', '2026-12-05'], gym: ['2026-12-04']}`);
  const count = "countStreak('2026-12-05', '2026-12-05', getDaySummary)";
  assert.equal(run(count), 1);
  run('tasks[0].done = true');
  assert.equal(run(count), 2);
  run('habitMarks.reading.pop()');
  assert.equal(run(count), 1);
});

test('T06 — the overall algorithm skips empty days and stops at an incomplete past day', () => {
  assert.equal(run(`countStreak('2026-12-05', '2026-12-05', day => ({
    '2026-12-05': {total: 1, done: 1}, '2026-12-04': {total: 0, done: 0},
    '2026-12-03': {total: 1, done: 1}, '2026-12-02': {total: 1, done: 0}
  })[day])`), 2);
});

test('T07 — storage round trip and fallback for damaged JSON or wrong shape', () => {
  run("writeSaved(taskStorageKey, [{title: 'Отчёт', done: true}])");
  assert.equal(run('readSaved(taskStorageKey, [])[0].done'), true);
  store.set('my-day-tasks', '[в');
  assert.equal(run('readSaved(taskStorageKey, []).length'), 0);
  store.set('my-day-habits', '[]');
  assert.equal(run('Object.keys(readSaved(habitStorageKey, {})).length'), 0);
});

test('T08 — marking a future habit or a gym rest day is ignored', () => {
  run('habitMarks = {}');
  run("updateHabitMark(habits[0], shiftDay(localToday(), 1), true)");
  run("updateHabitMark(habits[1], '2026-12-03', true)");
  assert.equal(run('Object.keys(habitMarks).length'), 0);
});

test('T09 — custom habits count from creation and only on scheduled days', () => {
  store.set('my-day-custom-habits', JSON.stringify([
    {id: 'custom-test', title: 'Вода', days: [5, 6], startedOn: '2026-12-05'},
    {id: 'reading', title: 'Повреждённая запись', days: [0], startedOn: '2026-12-05'}
  ]));
  run("customHabits = readCustomHabits(); habitMarks = {'custom-test': ['2026-12-04', '2026-12-05']}");
  assert.equal(run('customHabits.length'), 1);
  assert.equal(run("getHabitDaySummary('2026-12-04').total"), 2);
  assert.equal(run("getHabitDaySummary('2026-12-05').total"), 2);
  assert.equal(run("getHabitDaySummary('2026-12-06').total"), 1);
  assert.equal(run("getHabitStreak(customHabits[0], '2026-12-05', '2026-12-05')"), 1);
});
