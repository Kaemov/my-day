'use strict';

const calendarInput = document.querySelector('#day-date');
const weekDays = document.querySelector('#week-days');
const dayDisplay = new Intl.DateTimeFormat('ru-RU', {day: 'numeric', month: 'long', timeZone: 'UTC'});
const dayLabel = new Intl.DateTimeFormat('ru-RU', {dateStyle: 'full', timeZone: 'UTC'});
const weekdays = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
let selectedDay;
let previousToday;

function formatDay(year, month, day) {
  return [String(year).padStart(4, '0'), String(month).padStart(2, '0'), String(day).padStart(2, '0')].join('-');
}

function localToday(now = new Date()) {
  return formatDay(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

function parseDay(date) {
  return new Date(date + 'T12:00:00Z');
}

function validDay(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date.startsWith('0000-')) return false;
  const parsed = parseDay(date);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}

function shiftDay(date, offset) {
  const day = parseDay(date);
  day.setUTCDate(day.getUTCDate() + offset);
  const year = day.getUTCFullYear();
  if (year < 1 || year > 9999) return null;
  return formatDay(year, day.getUTCMonth() + 1, day.getUTCDate());
}

function renderDayProgress() {
  const {total, done} = getDaySummary(selectedDay);
  const percentage = total ? Math.round(done * 100 / total) : 0;
  document.querySelector('#day-progress').textContent = 'По плану выполнено ' + done + ' из ' + total;
  document.querySelector('#day-percent').textContent = percentage + '%';
  document.querySelector('#day-dial').style.setProperty('--angle', percentage * 3.6 + 'deg');
}

function renderCalendar(date, today) {
  const mondayOffset = (parseDay(date).getUTCDay() + 6) % 7;
  const days = weekdays.map((_, index) => shiftDay(date, index - mondayOffset));
  const visible = days.filter(Boolean);
  const first = dayDisplay.format(parseDay(visible[0]));
  const last = dayDisplay.format(parseDay(visible.at(-1)));
  document.querySelector('#week-range').textContent = first + ' — ' + last + ' · ' + visible.at(-1).slice(0, 4);
  document.querySelector('#prev-week').disabled = !shiftDay(date, -7);
  document.querySelector('#next-week').disabled = !shiftDay(date, 7);
  const activeDate = weekDays.contains(document.activeElement);
  weekDays.replaceChildren(...days.map((day, index) => {
    const button = document.createElement('button');
    const number = document.createElement('strong');
    button.type = 'button';
    button.className = 'day';
    button.disabled = !day;
    number.textContent = day ? Number(day.slice(-2)) : '';
    button.append(weekdays[index], number);
    if (day) {
      button.setAttribute('aria-label', dayLabel.format(parseDay(day)));
      button.setAttribute('aria-pressed', String(day === date));
      if (day === today) button.setAttribute('aria-current', 'date');
      button.addEventListener('click', () => selectDay(day));
    }
    return button;
  }));
  if (activeDate) weekDays.querySelector('[aria-pressed="true"]')?.focus();
}

function selectDay(date) {
  if (!validDay(date)) {
    calendarInput.value = selectedDay;
    return;
  }
  const today = localToday();
  selectedDay = date;
  calendarInput.value = date;
  document.querySelector('#day-heading').textContent = dayDisplay.format(parseDay(date));
  const dayName = new Intl.DateTimeFormat('ru-RU', {weekday: 'long', timeZone: 'UTC'}).format(parseDay(date));
  document.querySelector('#day-context').textContent = (date === today ? 'Сегодня · ' : '') + dayName + ' · ' + date.slice(0, 4);
  renderCalendar(date, today);
  renderTasks(date);
  renderHabits(date);
  renderDayProgress();
  if (previousToday !== today) renderOverallStreak();
  previousToday = today;
}

function refreshToday() {
  const today = localToday();
  if (today !== previousToday) selectDay(selectedDay === previousToday ? today : selectedDay);
}

calendarInput.addEventListener('change', () => selectDay(calendarInput.value));
document.querySelector('#reload-day').addEventListener('click', () => window.location.reload());
document.querySelector('#prev-week').addEventListener('click', () => selectDay(shiftDay(selectedDay, -7)));
document.querySelector('#next-week').addEventListener('click', () => selectDay(shiftDay(selectedDay, 7)));
document.querySelector('#today').addEventListener('click', () => selectDay(localToday()));
window.addEventListener('tasks:changed', renderDayProgress);
window.addEventListener('habits:changed', renderDayProgress);
document.addEventListener('visibilitychange', refreshToday);
window.addEventListener('focus', refreshToday);
setInterval(refreshToday, 30_000);
selectDay(localToday());
