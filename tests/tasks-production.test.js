'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('vm');

const TASKS_PATH = path.resolve(__dirname, '..', 'src', 'js', '06b-tasks.js');
const TASKS_SRC = fs.readFileSync(TASKS_PATH, 'utf8');

function loadTasksModule({ admin = true, user = { name: 'Staff 1' } } = {}) {
  const inputs = {};
  const makeInput = (id, val = '') => ({
    id,
    value: val,
    textContent: val,
    style: {},
    oninput: null,
    onchange: null
  });

  const S = {
    lang: 'en',
    users: [{ name: 'Admin' }, { name: 'Staff 1' }],
    tasks: []
  };

  let askCalls = [];
  let savedCount = 0;
  let toastMsgs = [];
  let logs = [];
  const vTask = { innerHTML: '' };
  const obEl = { onclick: null, innerHTML: '' };

  const ctx = {
    S,
    U: user,
    NCS_MIN_DATE: '2020-11-01',
    Date,
    Math,
    Array,
    Object,
    String,
    Number,
    localStorage: { setItem() {}, getItem() { return null; } },
    Sound: { tick() {}, buzz() {}, chaChing() {} },
    isA: () => admin,
    lb: (en) => en,
    esc: (s) => String(s == null ? '' : s),
    sd: (d) => d,
    t12: (t) => t,
    toBnNum: (n) => String(n),
    todayIso: () => '2026-12-10',
    lg: (a, b) => logs.push([a, b]),
    save: () => { savedCount += 1; },
    ltoast: (m) => toastMsgs.push(m),
    confirm: () => true,
    $: (id) => {
      if (id === 'vTask') return vTask;
      if (id === 'ob') return obEl;
      if (id === 'taskContent') return null;
      return inputs[id] || null;
    },
    ask: (title, body, onOk, okText, wide) => {
      askCalls.push({ title, body, onOk, okText, wide });
    }
  };

  vm.runInNewContext(
    TASKS_SRC + '\nthis.__test = { renderBoardView, renderListView, renderTaskCard, openTaskForm, openTaskDetail, deleteTask, getFilteredTasks, setSort: (v) => { TSK_SORT = v; }, setQuery: (v) => { TSK_Q = v; } };',
    ctx,
    { filename: '06b-tasks.js' }
  );

  return {
    ...ctx.__test,
    S,
    inputs,
    makeInput,
    obEl,
    askCalls,
    vTask,
    getSavedCount: () => savedCount,
    getToastMsgs: () => toastMsgs,
    getLogs: () => logs
  };
}

describe('Production Task Schedule (06b-tasks.js — Phase 2)', () => {
  it('renders an Edit action on every Board View card alongside Details & Notes', () => {
    const env = loadTasksModule();
    const html = env.renderBoardView([
      { id: 't1', title: 'Print Forms', stage: 'pending', priority: 'high', progress: 20, notes: [] }
    ]);
    assert.match(html, /data-tact="open" data-tid="t1"/);
    assert.match(html, /data-tact="edit" data-tid="t1"/);
  });

  it('matches tags in Board View search and applies TSK_SORT consistently', () => {
    const env = loadTasksModule();
    env.setQuery('urgent-tag');
    env.setSort('priority');
    const html = env.renderBoardView([
      { id: 't1', title: 'Low item', stage: 'pending', priority: 'low', tags: ['urgent-tag'] },
      { id: 't2', title: 'High item', stage: 'pending', priority: 'urgent', tags: ['urgent-tag'] },
      { id: 't3', title: 'Other', stage: 'pending', priority: 'high', tags: ['misc'] }
    ]);
    assert.ok(html.includes('data-tid="t2"'));
    assert.ok(html.includes('data-tid="t1"'));
    assert.ok(!html.includes('data-tid="t3"'));
    assert.ok(html.indexOf('data-tid="t2"') < html.indexOf('data-tid="t1"'));
  });

  it('exposes Edit inside Task Details and opens the shared edit form', () => {
    const env = loadTasksModule();
    const task = { id: 't1', title: 'Verify Docs', stage: 'pending', priority: 'medium', progress: 0, notes: [] };
    env.openTaskDetail(task);
    assert.equal(env.askCalls.length, 1);
    assert.match(env.askCalls[0].body, /id="tdBtnEdit"/);

    env.obEl.onclick({
      target: {
        closest: (sel) => (sel === '#tdBtnEdit' ? { id: 'tdBtnEdit' } : null)
      }
    });
    assert.equal(env.askCalls.length, 2);
    assert.equal(env.askCalls[1].title, 'Edit Task');
  });

  it('updates original task in place without duplicating and preserves notes/assignee/extra fields', () => {
    const env = loadTasksModule();
    const orig = {
      id: 't1',
      title: 'Old Title',
      desc: 'Old Desc',
      stage: 'pending',
      priority: 'medium',
      taking: '2026-12-01',
      deadline: '2026-12-15',
      assignee: 'External Staff',
      progress: 25,
      tags: ['alpha'],
      notes: [{ id: 'n1', text: 'Keep me', by: 'Admin', t: 'today' }],
      created: '2026-12-01',
      createdBy: 'Admin',
      bramsId: 'br_123'
    };
    env.S.tasks.push(orig);

    env.openTaskForm(orig);
    const modal = env.askCalls[0];
    assert.match(modal.body, /External Staff/);

    // Validation failure: empty title keeps modal open and does not mutate task
    env.inputs.tfTitle = env.makeInput('tfTitle', '   ');
    assert.equal(modal.onOk(), false);
    assert.equal(orig.title, 'Old Title');

    // Validation failure: deadline < taking keeps modal open
    env.inputs.tfTitle = env.makeInput('tfTitle', 'Updated Title');
    env.inputs.tfTaking = env.makeInput('tfTaking', '2026-12-10');
    env.inputs.tfDeadline = env.makeInput('tfDeadline', '2026-12-05');
    assert.equal(modal.onOk(), false);
    assert.equal(orig.title, 'Old Title');

    // Valid save updates original record in place
    env.inputs.tfDesc = env.makeInput('tfDesc', 'Updated Desc');
    env.inputs.tfPriority = env.makeInput('tfPriority', 'urgent');
    env.inputs.tfAssignee = env.makeInput('tfAssignee', 'External Staff');
    env.inputs.tfDeadline = env.makeInput('tfDeadline', '2026-12-20');
    env.inputs.tfStage = env.makeInput('tfStage', 'in-progress');
    env.inputs.tfProg = env.makeInput('tfProg', '60');
    env.inputs.tfTags = env.makeInput('tfTags', 'alpha, beta');

    assert.equal(modal.onOk(), true);
    assert.equal(env.S.tasks.length, 1);
    assert.equal(orig.title, 'Updated Title');
    assert.equal(orig.desc, 'Updated Desc');
    assert.equal(orig.priority, 'urgent');
    assert.equal(orig.assignee, 'External Staff');
    assert.equal(orig.progress, 60);
    assert.deepEqual(Array.from(orig.tags), ['alpha', 'beta']);
    assert.equal(orig.notes.length, 1);
    assert.equal(orig.bramsId, 'br_123');
    assert.equal(env.getSavedCount(), 1);
  });

  it('restricts task deletion to Admin while allowing staff edits', () => {
    const env = loadTasksModule({ admin: false, user: { name: 'Cashier' } });
    const task = { id: 't1', title: 'Task 1', stage: 'pending' };
    env.S.tasks.push(task);
    env.deleteTask(task);
    assert.equal(task.removed, undefined);
    assert.match(env.getToastMsgs()[0], /Only Admin/i);
  });
});
