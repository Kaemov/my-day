'use strict';

const habitStorageKey = 'my-day-habits';
const customHabitStorageKey = 'my-day-custom-habits';
const habitWeekdays = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
const habits = [
  {id: 'reading', title: 'Почитать книгу', schedule: 'Каждый день', icon: '▤', days: [0, 1, 2, 3, 4, 5, 6]},
  {id: 'gym', title: 'Сходить в зал', schedule: 'Пн · Ср · Пт', icon: '↗', days: [1, 3, 5]}
];
let habitMarks = readSaved(habitStorageKey, {});
let customHabits = readCustomHabits();
let habitDate;

function readCustomHabits() {
  return readSaved(customHabitStorageKey, []).filter(habit =>
    typeof habit?.id === 'string' && /^custom-[a-z0-9-]+$/.test(habit.id) &&
    typeof habit.title === 'string' && habit.title.trim() && habit.title.length <= 80 &&
    typeof habit.startedOn === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(habit.startedOn) &&
    Array.isArray(habit.days) && habit.days.length > 0 &&
    habit.days.every(day => Number.isInteger(day) && day >= 0 && day <= 6)
  );
}

function habitIsActive(habit, date) {
  return !habit.startedOn || date >= habit.startedOn;
}

function activeHabits(date) {
  return [...habits, ...customHabits.filter(habit => habitIsActive(habit, date))];
}

function describeCustomSchedule(habit) {
  const days = [1, 2, 3, 4, 5, 6, 0].filter(day => habit.days.includes(day));
  return days.length === 7 ? 'Каждый день' : days.map(day => habitWeekdays[day]).join(' · ');
}

function isScheduled(habit, date) {
  return habitIsActive(habit, date) && habit.days.includes(parseDay(date).getUTCDay());
}

function marksForHabit(id) {
  return Array.isArray(habitMarks[id]) ? habitMarks[id] : [];
}

function getHabitDaySummary(date) {
  const planned = activeHabits(date).filter(habit => isScheduled(habit, date));
  return {total: planned.length, done: planned.filter(habit => marksForHabit(habit.id).includes(date)).length};
}

function getDaySummary(date) {
  const task = getTaskDaySummary(date);
  const habit = getHabitDaySummary(date);
  return {total: task.total + habit.total, done: task.done + habit.done};
}

function countStreak(anchor, today, getSummary, earliest = '0001-01-01') {
  let count = 0;
  for (let date = anchor; date && date >= earliest; date = shiftDay(date, -1)) {
    const {total, done} = getSummary(date);
    if (!total) continue;
    if (done === total) count++;
    else if (date !== today) break;
  }
  return count;
}

function getHabitStreak(habit, date, today = localToday()) {
  const anchor = date > today ? today : date;
  const marks = new Set(marksForHabit(habit.id));
  return countStreak(anchor, today, day => {
    if (!isScheduled(habit, day)) return {total: 0, done: 0};
    return {total: 1, done: Number(marks.has(day))};
  }, habit.startedOn);
}

function updateHabitMark(habit, date, checked) {
  if (date > localToday() || !isScheduled(habit, date)) return;
  const marks = new Set(marksForHabit(habit.id));
  if (checked) marks.add(date);
  else marks.delete(date);
  habitMarks[habit.id] = [...marks];
  writeSaved(habitStorageKey, habitMarks);
  renderHabits(date);
  document.querySelector('#habit-' + habit.id)?.focus();
  renderOverallStreak();
  window.dispatchEvent(new Event('habits:changed'));
}

function renderHabits(date) {
  habitDate = date;
  const today = localToday();
  const cards = activeHabits(date).map(habit => {
    const row = document.createElement('div');
    row.className = 'habit-card';

    const icon = document.createElement('span');
    icon.className = 'habit-mark';
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = habit.icon ?? '✦';

    const copy = document.createElement('div');
    copy.className = 'habit-copy';
    const name = document.createElement('strong');
    name.textContent = habit.title;
    const note = document.createElement('span');
    note.className = 'habit-note';
    const scheduled = isScheduled(habit, date);
    note.textContent = scheduled ? (habit.schedule ?? describeCustomSchedule(habit)) : 'День отдыха';
    if (scheduled && date > today) note.textContent = 'Можно отметить в этот день';
    copy.append(name, note);

    const actions = document.createElement('div');
    actions.className = 'habit-actions';
    const streak = document.createElement('span');
    streak.className = 'streak';
    const count = getHabitStreak(habit, date, today);
    streak.textContent = '🔥 ' + count;
    streak.setAttribute('aria-label', 'Серия «' + habit.title + '» — ' + count);
    streak.toggleAttribute('data-zero', count === 0);
    actions.append(streak);

    if (scheduled) {
      const label = document.createElement('label');
      label.className = 'habit-toggle';
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.id = 'habit-' + habit.id;
      box.setAttribute('aria-label', habit.title);
      box.disabled = date > today;
      box.checked = date <= today && marksForHabit(habit.id).includes(date);
      box.addEventListener('change', () => updateHabitMark(habit, date, box.checked));
      label.append(box);
      actions.append(label);
    }
    row.append(icon, copy, actions);
    return row;
  });
  document.querySelector('#habit-list').replaceChildren(...cards);
}

function renderOverallStreak() {
  const today = localToday();
  const count = countStreak(today, today, getDaySummary);
  const badge = document.querySelector('#overall-streak');
  const number = document.createElement('strong');
  number.id = 'overall-value';
  number.textContent = count;
  badge.replaceChildren('🔥 Серия дней ', number);
}

const habitForm = document.querySelector('#habit-form');
const habitError = document.querySelector('#habit-error');

document.querySelector('#habit-every-day').addEventListener('click', () => {
  for (const day of habitForm.querySelectorAll('input[name="days"]')) day.checked = true;
  habitError.textContent = '';
});

habitForm.addEventListener('input', () => { habitError.textContent = ''; });
habitForm.addEventListener('submit', event => {
  event.preventDefault();
  const data = new FormData(habitForm);
  const title = data.get('title').trim();
  const days = data.getAll('days').map(Number);
  if (!title || title.length > 80) {
    habitError.textContent = 'Введите название привычки до 80 символов.';
    document.querySelector('#habit-title').focus();
    return;
  }
  if (!days.length) {
    habitError.textContent = 'Выберите хотя бы один день недели.';
    habitForm.querySelector('input[name="days"]').focus();
    return;
  }
  const startedOn = localToday();
  customHabits.push({id: 'custom-' + makeEntryId(), title, days, startedOn});
  writeSaved(customHabitStorageKey, customHabits);
  habitForm.reset();
  habitError.textContent = '';
  const settings = document.querySelector('#habit-settings');
  settings.open = false;
  settings.querySelector('summary').focus();
  if (habitDate < startedOn) selectDay(startedOn);
  else renderHabits(habitDate);
  renderOverallStreak();
  window.dispatchEvent(new Event('habits:changed'));
});

window.addEventListener('tasks:changed', () => renderOverallStreak());
window.addEventListener('storage', event => {
  if (event.key === customHabitStorageKey || event.key === null) {
    customHabits = readCustomHabits();
  }
  if (event.key === habitStorageKey || event.key === null) {
    habitMarks = readSaved(habitStorageKey, {});
  }
  if (![habitStorageKey, customHabitStorageKey, null].includes(event.key)) return;
  if (habitDate) renderHabits(habitDate);
  renderOverallStreak();
  window.dispatchEvent(new Event('habits:changed'));
});
