'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('src/js/12-change-me.js', 'utf8');
const scoreSource = source.slice(source.indexOf('function cmHabitDueOn('), source.indexOf('const cmSettingsBeforeAcceptance'));
const mergeStart = source.indexOf('function cmEnsureRecordIds(');
const mergeEnd = source.indexOf('function cmBackupDateLabel(');
const mergeSource = source.slice(mergeStart, mergeEnd);
function scoringContext(state, today) {
  const ctx = { state, today, cmDate: () => ctx.today, cmState: () => ctx.state, cmDayScore: () => null, cmWeeklyScore: () => null, cmScoreLabel: n => n >= 90 ? 'Excellent' : 'Good progress', CM_BN: {}, cmSettings() { return ''; }, cmDashboard() { return ''; }, Date, Math, setTimeout };
  vm.createContext(ctx);
  vm.runInContext(scoreSource + ';globalThis.day=cmAcceptanceDayScore;globalThis.week=cmAcceptanceWeeklyScore', ctx);
  return ctx;
}
function defaultState() {
  return { settings: { firstPlanDate: '2027-01-01', dailyTaskWeight: 70, dailyHabitWeight: 30, weeklyDailyWeight: 60, weeklyTaskWeight: 30, weeklyReviewWeight: 10 }, tasks: [], habits: [], habitLogs: [], reviews: [] };
}

test('completed tasks cannot hide scheduled unlogged habits behind a final 100', () => {
  const state = defaultState();
  state.tasks.push({ id: 't1', module: 'daily', date: '2027-01-01', status: 'completed', priority: 'high' });
  state.habits = Array.from({ length: 5 }, (_, i) => ({ id: 'h' + i, active: true, schedule: 'daily', title: 'Habit ' + i }));
  const result = scoringContext(state, '2027-01-01').day('2027-01-01');
  assert.equal(result.value, 70);
  assert.equal(result.provisional, true);
  assert.equal(result.pendingCount, 5);
});

test('past unlogged scheduled habits are scored zero and identified as not logged', () => {
  const state = defaultState();
  state.tasks.push({ id: 't1', module: 'daily', date: '2027-01-01', status: 'completed', priority: 'high' });
  state.habits = [{ id: 'h1', active: true, schedule: 'daily', title: 'Salah' }];
  const result = scoringContext(state, '2027-01-02').day('2027-01-01');
  assert.equal(result.value, 70);
  assert.equal(result.provisional, false);
  assert.equal(result.label, 'Not logged');
  assert.deepEqual(Array.from(result.notLogged), ['Salah']);
});

test('not applicable, no situation, prefer-not-to-log, and as-needed habits do not affect score', () => {
  const state = defaultState();
  state.habits = [
    { id: 'na', active: true, schedule: 'daily', title: 'N/A' },
    { id: 'situation', active: true, schedule: 'daily', title: 'Situation' },
    { id: 'prefer', active: true, schedule: 'daily', title: 'Prefer' },
    { id: 'need', active: true, schedule: 'as-needed', title: 'As needed' }
  ];
  state.habitLogs = [
    { id: 'l1', habitId: 'na', date: '2027-01-01', status: 'not applicable' },
    { id: 'l2', habitId: 'situation', date: '2027-01-01', status: 'no situation' },
    { id: 'l3', habitId: 'prefer', date: '2027-01-01', status: 'prefer not to log' },
    { id: 'l4', habitId: 'need', date: '2027-01-01', status: 'completed' }
  ];
  const result = scoringContext(state, '2027-01-02').day('2027-01-01');
  assert.equal(result.value, null);
});

test('partial and no-transaction habit outcomes receive the planned half and full credit', () => {
  const state = defaultState();
  state.habits = [{ id: 'partial', active: true, schedule: 'daily', title: 'Partial' }, { id: 'money', active: true, schedule: 'daily', title: 'Money' }];
  state.habitLogs = [{ id: 'l1', habitId: 'partial', date: '2027-01-01', status: 'partial' }, { id: 'l2', habitId: 'money', date: '2027-01-01', status: 'no transaction' }];
  assert.equal(scoringContext(state, '2027-01-02').day('2027-01-01').value, 75);
});

test('task priorities are weighted and postponed tasks score zero on their original day', () => {
  const state = defaultState();
  state.settings.dailyTaskWeight = 100; state.settings.dailyHabitWeight = 0;
  state.tasks = [{ id: 'low', module: 'daily', date: '2027-01-01', status: 'completed', priority: 'low' }, { id: 'high', module: 'daily', date: '2027-01-01', status: 'open', priority: 'high' }];
  assert.equal(scoringContext(state, '2027-01-02').day('2027-01-01').value, 25);
  state.tasks = [{ id: 'postponed', module: 'daily', originalDate: '2027-01-01', date: '2027-01-02', status: 'postponed', priority: 'normal' }];
  assert.equal(scoringContext(state, '2027-01-02').day('2027-01-01').value, 0);
  state.tasks[0].status = 'completed';
  assert.equal(scoringContext(state, '2027-01-02').day('2027-01-02').value, 100);
});

test('first operating week shows partial coverage and waits until Friday ends to score its review', () => {
  const state = defaultState();
  state.habits = [{ id: 'h1', active: true, schedule: 'daily', title: 'Daily' }];
  state.habitLogs = [{ id: 'l1', habitId: 'h1', date: '2027-01-01', status: 'completed' }];
  state.reviews = [{ id: 'r1', type: 'weekly', period: '2026-12-26', status: 'complete' }];
  let result = scoringContext(state, '2027-01-01').week('2026-12-26');
  assert.equal(result.partial, true);
  assert.equal(result.coverage, 1);
  assert.equal(result.coverageTotal, 7);
  assert.equal(result.availableDays, 1);
  assert.equal(result.days, 1);
  assert.equal(result.review, false);
  result = scoringContext(state, '2027-01-02').week('2026-12-26');
  assert.equal(result.review, true);
});

test('two-device record merge keeps distinct updates, tombstones, and savings deposits', () => {
  const ctx = { Date, Math, cmState() { return {}; }, cmWrite() { return Promise.resolve(true); }, setTimeout }; 
  vm.createContext(ctx);
  vm.runInContext(mergeSource + ';globalThis.merge=cmMergeWithTombstones', ctx);
  const local = { settings: { updatedAt: '2027-01-01T00:00:00Z' }, tasks: [{ id: 'keep', title: 'Local', updatedAt: '2027-01-02T00:00:00Z' }, { id: 'gone', updatedAt: '2027-01-01T00:00:00Z' }], goals: [], habits: [], habitLogs: [], reviews: [], finance: [], debts: [], exports: [], categories: [], taskTemplates: {}, savings: { deposits: [{ id: 'dep', status: 'deposited', actualAmount: 100, updatedAt: '2027-01-03T00:00:00Z' }] }, salatLogs: [{ id: 'cm_salat_2027-01-01_Fajr', date: '2027-01-01', prayer: 'Fajr', status: 'completed', updatedAt: '2027-01-01T00:00:00Z' }], tombstones: [{ id: 'tasks::gone', collection: 'tasks', recordId: 'gone', deletedAt: '2027-01-02T00:00:00Z', updatedAt: '2027-01-02T00:00:00Z' }] };
  const remote = { settings: { updatedAt: '2027-01-01T00:00:00Z' }, tasks: [{ id: 'remote', title: 'Remote', updatedAt: '2027-01-04T00:00:00Z' }, { id: 'gone', updatedAt: '2027-01-01T00:00:00Z' }], goals: [], habits: [], habitLogs: [], reviews: [], finance: [], debts: [], exports: [], categories: [], taskTemplates: {}, salatLogs: [{ id: 'cm_salat_2027-01-01_Dhuhr', date: '2027-01-01', prayer: 'Dhuhr', status: 'missed', updatedAt: '2027-01-02T00:00:00Z' }], savings: { deposits: [] }, tombstones: [] };
  let merged = ctx.merge(local, remote);
  assert.deepEqual(Array.from(merged.tasks, task => task.id), ['keep', 'remote']);
  assert.equal(merged.savings.deposits[0].actualAmount, 100);
  assert.deepEqual(Array.from(merged.salatLogs, log => log.prayer).sort(), ['Dhuhr', 'Fajr']);
  merged = ctx.merge(merged, remote);
  assert.deepEqual(Array.from(merged.tasks, task => task.id), ['keep', 'remote']);
});

test('Daily Salat progress follows the current Waqt and completion count', () => {
  const salatSource = source.slice(source.indexOf('const CM_SALAT_PRAYERS='), source.indexOf('function cmSalatTime('));
  const ctx = { cmPreviousDay(date) { const d = new Date(date + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10); }, Date, Math };
  vm.createContext(ctx); vm.runInContext(salatSource + ';globalThis.progress=cmSalatProgressModel', ctx);
  const times = { Fajr: '05:00', Sunrise: '06:15', Dhuhr: '12:00', Asr: '15:30', Maghrib: '18:00', Isha: '19:30' };
  let model = ctx.progress(times, [], new Date('2027-01-01T20:00:00'), '2027-01-01');
  assert.equal(model.due, 5); assert.equal(model.tone, 'red');
  model = ctx.progress(times, [{ date: '2027-01-01', prayer: 'Fajr', status: 'completed' }, { date: '2027-01-01', prayer: 'Dhuhr', status: 'completed', jamaat: true }], new Date('2027-01-01T20:00:00'), '2027-01-01');
  assert.equal(model.completed, 2); assert.equal(model.tone, 'yellow');
  model = ctx.progress(times, [{ date: '2027-01-01', prayer: 'Fajr', status: 'completed' }], new Date('2027-01-01T10:00:00'), '2027-01-01');
  assert.equal(model.due, 1); assert.equal(model.tone, 'green'); assert.equal(model.next, 'Dhuhr');
  model = ctx.progress(times, [], new Date('2027-01-02T04:00:00'), '2027-01-02');
  assert.equal(model.date, '2027-01-01'); assert.equal(model.current, 'Isha');
});

test('Change Me access remains owner-only and Bengali score/status labels are present', () => {
  assert.match(source, /if\(!U\|\|!isA\(\)\)\{if\(err\)err\.textContent=lb\('Admin access is required\.'/);
  for (const label of ['Not logged', 'Provisional', 'No data', 'Completed', 'Missed', 'Deferred', 'Planned']) assert.ok(source.includes("'" + label + "':"), 'missing Bengali mapping for ' + label);
});
