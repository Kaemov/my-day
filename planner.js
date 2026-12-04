'use strict';

const taskStorageKey = 'my-day-tasks';
const taskForm = document.querySelector('#task-form');
const taskTitleInput = document.querySelector('#task-title');
const taskList = document.querySelector('#task-list');
let taskDate;
let tasks = readSaved(taskStorageKey, []);

function readSaved(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    if (Array.isArray(fallback)) return Array.isArray(value) ? value : fallback;
    return value && typeof value === 'object' && !Array.isArray(value) ? value : fallback;
  } catch (error) {
    if (!(error instanceof SyntaxError)) showStorageWarning();
    return fallback;
  }
}

function showStorageWarning() {
  document.querySelector('#storage-warning').hidden = false;
}

function writeSaved(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    showStorageWarning();
  }
}

function makeEntryId() {
  return typeof globalThis.crypto?.randomUUID === 'function'
    ? globalThis.crypto.randomUUID()
    : Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
}

function tasksForDay(date) {
  return tasks.filter(task => task && task.date === date && typeof task.title === 'string');
}

function getTaskDaySummary(date) {
  const planned = tasksForDay(date);
  return {total: planned.length, done: planned.filter(task => task.done === true).length};
}

function updateTaskProgress() {
  const {done, total} = getTaskDaySummary(taskDate);
  document.querySelector('#task-progress').textContent = 'Выполнено ' + done + ' из ' + total;
}

function saveTaskChanges() {
  writeSaved(taskStorageKey, tasks);
  updateTaskProgress();
  window.dispatchEvent(new Event('tasks:changed'));
}

function renderTasks(date) {
  taskDate = date;
  const planned = tasksForDay(date);
  taskList.replaceChildren(...planned.map(task => {
    const item = document.createElement('li');
    const label = document.createElement('label');
    const checkbox = document.createElement('input');
    const text = document.createElement('span');
    checkbox.type = 'checkbox';
    checkbox.checked = task.done === true;
    text.textContent = task.title;
    checkbox.addEventListener('change', () => {
      task.done = checkbox.checked;
      saveTaskChanges();
    });
    label.append(checkbox, text);
    item.append(label);
    return item;
  }));
  document.querySelector('#task-empty').hidden = planned.length > 0;
  updateTaskProgress();
}

taskForm.addEventListener('submit', event => {
  event.preventDefault();
  const title = taskTitleInput.value.trim();
  if (!title || !taskDate) {
    taskTitleInput.setCustomValidity('Введите название дела.');
    taskTitleInput.reportValidity();
    return;
  }
  tasks.push({id: makeEntryId(), title, date: taskDate, done: false});
  renderTasks(taskDate);
  saveTaskChanges();
  taskForm.reset();
  taskTitleInput.focus();
});

taskTitleInput.addEventListener('input', () => taskTitleInput.setCustomValidity(''));

window.addEventListener('storage', event => {
  if (event.key === taskStorageKey || event.key === null) {
    tasks = readSaved(taskStorageKey, []);
    if (taskDate) renderTasks(taskDate);
    window.dispatchEvent(new Event('tasks:changed'));
  }
});
