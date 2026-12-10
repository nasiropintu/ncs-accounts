'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('vm');

const TASKS_SRC = fs.readFileSync(path.resolve(__dirname, '..', 'src', 'js', '06b-tasks.js'), 'utf8');
const BRAMS_SRC = fs.readFileSync(path.resolve(__dirname, '..', 'src', 'js', '06c-brams.js'), 'utf8');

function loadIntegrated() {
  const inputs = {};
  const makeInput = (id, val = '') => ({ id, value: val, checked: false, style: {}, oninput: null, onchange: null });
  const S = { lang: 'en', users: [{ name: 'Admin' }, { name: 'Staff 1' }], tasks: [], brams: [], entries: [] };
  const askCalls = [];
  const obEl = { onclick: null };

  const ctx = {
    S,
    U: { name: 'Staff 1' },
    NCS_MIN_DATE: '2020-11-01',
    Date,
    Math,
    Array,
    Object,
    String,
    Number,
    localStorage: { setItem() {}, getItem() { return null; } },
    Sound: { tick() {}, buzz() {}, chaChing() {} },
    isA: () => true,
    lb: (en) => en,
    esc: (s) => String(s == null ? '' : s),
    sd: (d) => d,
    t12: (t) => t,
    toBnNum: (n) => String(n),
    todayIso: () => '2026-12-10',
    lg: () => {},
    save: () => {},
    ltoast: () => {},
    confirm: () => true,
    $: (id) => (id === 'ob' ? obEl : inputs[id] || null),
    ask: (title, body, onOk, okText, wide) => { askCalls.push({ title, body, onOk, okText, wide }); }
  };

  vm.runInNewContext(
    TASKS_SRC + '\n' + BRAMS_SRC + '\nthis.__test = { openBramsLinkedTaskForm, openBramsDetail, openTaskDetail, openTaskForm, advanceTaskStage, renderTaskCard, renderListView };',
    ctx,
    { filename: 'integrated-tasks-brams.js' }
  );

  return { ...ctx.__test, S, inputs, makeInput, askCalls, obEl };
}

describe('Phase 4 — BRAMS & Task Schedule Integration', () => {
  it('creates multiple linked tasks for one BRAMS app without exposing personal mobile on task cards', () => {
    const env = loadIntegrated();
    const app = {
      id: 'br_1',
      serial: 'BR-2026-0001',
      applicantName: 'Rahim Uddin',
      mobile: '01799999999',
      status: 'Documents pending',
      expectedDate: '2026-12-20',
      govtFee: 100,
      serviceCharge: 200,
      payments: []
    };
    env.S.brams.push(app);

    // Create 2 linked tasks
    env.openBramsLinkedTaskForm(app);
    env.inputs.bltTitle = env.makeInput('bltTitle', 'BR-2026-0001 · Verify Documents');
    env.inputs.bltPriority = env.makeInput('bltPriority', 'high');
    env.inputs.bltAssignee = env.makeInput('bltAssignee', 'Staff 1');
    env.inputs.bltDeadline = env.makeInput('bltDeadline', '2026-12-15');
    env.inputs.bltDesc = env.makeInput('bltDesc', 'Check birth hospital slip');
    assert.equal(env.askCalls[0].onOk(), true);

    env.openBramsLinkedTaskForm(app);
    env.inputs.bltTitle = env.makeInput('bltTitle', 'BR-2026-0001 · Submit to Office');
    assert.equal(env.askCalls[1].onOk(), true);

    assert.equal(env.S.tasks.length, 2);
    assert.equal(env.S.tasks[0].bramsId, 'br_1');
    assert.equal(env.S.tasks[1].bramsId, 'br_1');

    // Task card & list row must expose BRAMS link badge but NEVER applicant's mobile number
    const cardHtml = env.renderTaskCard(env.S.tasks[0]);
    const listHtml = env.renderListView(env.S.tasks);
    assert.match(cardHtml, /data-tact="open-brams" data-bid="br_1"/);
    assert.match(listHtml, /data-tact="open-brams" data-bid="br_1"/);
    assert.ok(!cardHtml.includes('01799999999'));
    assert.ok(!listHtml.includes('01799999999'));
  });

  it('completing a linked task does NOT automatically change BRAMS application status', () => {
    const env = loadIntegrated();
    const app = { id: 'br_1', serial: 'BR-2026-0001', status: 'Submitted to office', payments: [] };
    const task = { id: 't1', title: 'BR-2026-0001 · Follow Up', stage: 'review', progress: 80, bramsId: 'br_1', bramsSerial: 'BR-2026-0001' };
    env.S.brams.push(app);
    env.S.tasks.push(task);

    env.advanceTaskStage(task, 1);
    assert.equal(task.stage, 'complete');
    assert.equal(task.progress, 100);
    assert.equal(app.status, 'Submitted to office'); // unchanged!
  });

  it('opens linked BRAMS application from Task Details and preserves bramsId on task edit', () => {
    const env = loadIntegrated();
    const app = { id: 'br_1', serial: 'BR-2026-0001', applicantName: 'Karim', status: 'Approved', payments: [] };
    const task = { id: 't1', title: 'BR-2026-0001 · Deliver', stage: 'pending', progress: 0, bramsId: 'br_1', bramsSerial: 'BR-2026-0001', notes: [] };
    env.S.brams.push(app);
    env.S.tasks.push(task);

    env.openTaskDetail(task);
    assert.match(env.askCalls[0].body, /id="tdBtnOpenBrams"/);

    env.obEl.onclick({
      target: { closest: (sel) => (sel === '#tdBtnOpenBrams' ? { id: 'tdBtnOpenBrams' } : null) }
    });
    assert.equal(env.askCalls[1].title, 'BRAMS Application Details');

    // Editing the task preserves bramsId and bramsSerial
    env.openTaskForm(task);
    env.inputs.tfTitle = env.makeInput('tfTitle', 'BR-2026-0001 · Deliver Updated');
    assert.equal(env.askCalls[2].onOk(), true);
    assert.equal(task.bramsId, 'br_1');
    assert.equal(task.bramsSerial, 'BR-2026-0001');
  });
});
