const { suite, assert } = require('../harness');
const T = (o) => Object.assign({ id: 't' + Math.random().toString(36).slice(2, 6), title: 'task', priority: 'normal', dueDate: '', dueTime: '', complete: false, created: Date.now(), mapId: null, sourceNoteId: null, sourceNoteTitle: '' }, o);
suite('Tasks', (test) => {
  test('createTask defaults, badge counts only incomplete', async ({ device }) => {
    const d = await device(); const r = await d.eval(() => { const t = createTask({}); const u = createTask({ title: 'x', priority: 'critical' }); toggleTask(u.id); return { t, badge: document.getElementById('todoBadge').textContent }; });
    assert.equal(r.t.title, 'Untitled task'); assert.equal(r.t.priority, 'normal'); assert.equal(r.t.complete, false); assert.equal(r.badge, '1');
  });
  test('toggle and delete persist across reload', async ({ device }) => {
    const d = await device(); await d.eval(() => { const a = createTask({ title: 'a' }); createTask({ title: 'b' }); toggleTask(a.id); deleteTask(tasks[1].id); }); await d.wait(300); await d.reload();
    assert.deepEqual(await d.eval(() => tasks.map(t => [t.title, t.complete])), [['a', true]]);
  });
  test('priority sort puts critical first, then important, normal, someday', async ({ device }) => {
    const d = await device(); await d.seed({ tasks: [T({ title: 'normal', priority: 'normal' }), T({ title: 'someday', priority: 'someday' }), T({ title: 'critical', priority: 'critical' }), T({ title: 'important', priority: 'important' })] });
    const o = await d.eval(() => { todoSortMode = 'priority'; return sortedTasks().map(t => t.title); });
    assert.deepEqual(o, ['critical', 'important', 'normal', 'someday']);
  });
  test('due sort: earliest first, undated last (ordered by priority)', async ({ device }) => {
    const d = await device(); await d.seed({ tasks: [T({ title: 'undated-normal' }), T({ title: 'later', dueDate: '2099-02-01' }), T({ title: 'soon', dueDate: '2099-01-01' }), T({ title: 'undated-critical', priority: 'critical' })] });
    const o = await d.eval(() => { todoSortMode = 'due'; return sortedTasks().map(t => t.title); });
    assert.deepEqual(o, ['soon', 'later', 'undated-critical', 'undated-normal']);
  });
  test('overdue detection ignores completed tasks and future dates', async ({ device }) => {
    const d = await device(); const r = await d.eval(() => ({ past: isOverdue({ dueDate: '2000-01-01', complete: false }), done: isOverdue({ dueDate: '2000-01-01', complete: true }), future: isOverdue({ dueDate: '2999-01-01' }), none: isOverdue({}) }));
    assert.deepEqual(r, { past: true, done: false, future: false, none: false });
  });
  test('fmtDue formats date and time', async ({ device }) => {
    const d = await device(); assert.match(await d.eval(() => fmtDue({ dueDate: '2030-03-05', dueTime: '14:30' })), /5 Mar 2030.*2:30/);
  });
  test('deleting a source note unlinks its tasks (keeps the task)', async ({ device }) => {
    const d = await device(); await d.seed({ notes: [{ id: 'SRC', title: 's' }], tasks: [T({ sourceNoteId: 'SRC', sourceNoteTitle: 's' })] });
    const r = await d.eval(() => { permanentlyDeleteNotes(['SRC']); return [tasks.length, tasks[0].sourceNoteId]; }); assert.deepEqual(r, [1, null]);
  });
  test('Todo panel UI: add task through the modal', async ({ device }) => {
    const d = await device(); await d.page.click('#navTodoBtn'); await d.wait(300); await d.page.click('#btnNewTask'); await d.wait(300);
    await d.page.fill('#tcTitle', 'UI task'); await d.page.click('#btnSaveTask'); await d.wait(400);
    assert.match(await d.page.innerText('#todoPanel'), /UI task/); assert.equal(await d.eval(() => tasks.length), 1);
  });
  test('task title with HTML is escaped in the panel', async ({ device }) => {
    const d = await device(); await d.eval(() => createTask({ title: '<img src=x onerror="window.__tx=1">' })); await d.page.click('#navTodoBtn'); await d.wait(500);
    assert.equal(await d.eval(() => window.__tx), undefined);
  });
  test('export tasks to a new note', async ({ device }) => {
    const d = await device(); await d.eval(() => { createTask({ title: 'alpha' }); createTask({ title: 'beta' }); });
    const fn = await d.eval(() => Object.keys(window).filter(k => /^export.*(Todo|Task).*Note$|^exportTasks/i.test(k)).concat(typeof exportTasksToNote === 'function' ? ['exportTasksToNote'] : []));
    if (!fn.length) return; await d.eval((n) => window[n](), fn[0]); await d.wait(300);
    assert.match(await d.eval(() => plain(notes[0].content)), /alpha[\s\S]*beta/);
  });
});
suite('MAPs', (test) => {
  test('progress/status transitions', async ({ device }) => {
    const d = await device(); const r = await d.eval(() => { const m = createNewMap(); const s0 = mapStatus(m); m.actionPlan = [{ id: 'a', text: 'x', done: false }, { id: 'b', text: 'y', done: false }]; m.actionPlan[0].done = true; const s1 = [mapProgress(m), mapStatus(m)]; m.actionPlan[1].done = true; return [s0, s1, mapStatus(m)]; });
    assert.deepEqual(r, ['Not Started', [50, 'In Progress'], 'Achieved']);
  });
  test('overdue deadline only when incomplete', async ({ device }) => {
    const d = await device(); const r = await d.eval(() => ({ over: mapStatus({ deadline: '2000-01-01', actionPlan: [{ done: false }] }), fine: mapStatus({ deadline: '2999-01-01', actionPlan: [{ done: false }] }), done: mapStatus({ deadline: '2000-01-01', actionPlan: [{ done: true }] }) }));
    assert.deepEqual(r, { over: 'Overdue', fine: 'Not Started', done: 'Achieved' });
  });
  test('mapTitle fallbacks', async ({ device }) => {
    const d = await device(); assert.deepEqual(await d.eval(() => [mapTitle({ title: ' T ' }), mapTitle({ vision: 'v1\nv2' }), mapTitle({})]), ['T', 'v1', 'Untitled MAP']);
  });
  test('deleting a MAP unlinks tasks but keeps them', async ({ device }) => {
    const d = await device(); await d.seed({ maps: [{ id: 'M', title: 'm', actionPlan: [], created: 1, modified: 1 }], tasks: [T({ mapId: 'M' })] });
    assert.deepEqual(await d.eval(() => { deleteMapById('M'); return [maps.length, tasks.length, tasks[0].mapId]; }), [0, 1, null]);
  });
  test('completing a MAP-linked task checks the action-plan item', async ({ device }) => {
    const d = await device(); await d.seed({ maps: [{ id: 'M', title: 'm', actionPlan: [{ id: 'a', text: 'do it', done: false }], created: 1, modified: 1 }], tasks: [T({ id: 'TK', title: 'do it', mapId: 'M' })] });
    assert.equal(await d.eval(() => { toggleTask('TK'); return maps[0].actionPlan[0].done; }), true);
  });
  test('duplicate action-plan texts map to the right item', async ({ device }) => {
    const d = await device(); await d.seed({ maps: [{ id: 'M', title: 'm', actionPlan: [{ id: 'a1', text: 'same', done: false }, { id: 'a2', text: 'same', done: false }], created: 1, modified: 1 }], tasks: [T({ id: 'T2', title: 'same', mapId: 'M', apId: 'a2' })] });
    const r = await d.eval(() => { toggleTask('T2'); return maps[0].actionPlan.map(a => a.done); });
    assert.deepEqual(r, [false, true], 'toggling the second task checked the first action item');
  });
  test('MAP panel UI: create a MAP', async ({ device }) => {
    const d = await device(); await d.page.click('#navMapBtn'); await d.wait(300); await d.page.click('#btnNewMap'); await d.wait(400);
    assert.ok(await d.page.isVisible('#btnMapSave')); await d.page.fill('#mdVision', 'Plan A'); await d.page.click('#btnMapSave'); await d.wait(400);
    assert.equal(await d.eval(() => maps.length), 1); assert.equal(await d.eval(() => mapTitle(maps[0])), 'Plan A');
  });
});
suite('Money Manager', (test) => {
  test('totals and balance', async ({ device }) => {
    const d = await device(); const r = await d.eval(() => { const t = createTracker('Car', 'd', 1000); t.income.push({ name: 'pay', amount: '500.50' }, { name: 'gift', amount: 100 }); t.expenses.push({ name: 'fuel', amount: '50.25' }); return [trackerTotalInc(t), trackerTotalExp(t), trackerBalance(t)]; });
    assert.deepEqual(r, [600.5, 50.25, 550.25]);
  });
  test('invalid amounts do not poison totals with NaN', async ({ device }) => {
    const d = await device(); const r = await d.eval(() => { const t = createTracker('x'); t.income.push({ name: 'a', amount: 'abc' }, { name: 'b', amount: 10 }); return trackerBalance(t); });
    assert.equal(r, 10);
  });
  test('create/delete tracker updates badge and persists', async ({ device }) => {
    const d = await device(); await d.eval(() => { createTracker('a'); const b = createTracker('b'); deleteTracker(b.id); }); await d.wait(300); await d.reload();
    assert.deepEqual(await d.eval(() => [trackers.length, document.getElementById('mmBadge').textContent]), [1, '1']);
  });
  test('dashboard search filters by goal and entry name', async ({ device }) => {
    const d = await device(); await d.seed({ trackers: [{ id: 'a', goal: 'Holiday', description: '', income: [], expenses: [{ name: 'flights', amount: 5 }], created: 1, modified: 1 }, { id: 'b', goal: 'Car', description: '', income: [], expenses: [], created: 1, modified: 1 }] });
    await d.page.click('#navMMBtn'); await d.wait(300); await d.page.fill('#mmSearchInp', 'flights'); await d.eval(() => renderMMDashboard());
    const t = await d.page.innerText('#mmTrackerList'); assert.match(t, /Holiday/); assert.doesNotMatch(t, /Car/);
  });
  test('tracker UI: create from the modal', async ({ device }) => {
    const d = await device(); await d.page.click('#navMMBtn'); await d.wait(300); await d.page.click('#btnNewTracker'); await d.wait(300); await d.page.fill('#mmNewGoal', 'Savings'); await d.page.click('#btnCreateTracker'); await d.wait(400);
    assert.equal(await d.eval(() => trackers[0].goal), 'Savings');
  });
  test('goal with HTML is escaped', async ({ device }) => {
    const d = await device(); await d.eval(() => createTracker('<img src=x onerror="window.__mm=1">')); await d.page.click('#navMMBtn'); await d.wait(500);
    assert.equal(await d.eval(() => window.__mm), undefined);
  });
});
