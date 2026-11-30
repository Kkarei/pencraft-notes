const { suite, assert } = require('../harness');
const setup = async (d) => { await d.eval(() => openVaultSetup()); await d.page.fill('#vSetupPw1', 'Passw0rd!'); await d.page.fill('#vSetupPw2', 'Passw0rd!'); await d.page.fill('#vSetupQ', 'Pet?'); await d.page.fill('#vSetupA', 'Rex'); await d.page.check('#vSetupAck'); await d.page.click('#vSetupSave'); await d.wait(600); };
suite('Vault', (test) => {
  test('setup validates password, match, question, answer, acknowledgement', async ({ device }) => {
    const d = await device(); await d.eval(() => openVaultSetup());
    const err = async () => d.page.innerText('#vSetupErr');
    await d.page.fill('#vSetupPw1', 'abc'); await d.page.click('#vSetupSave'); await d.wait(100); assert.match(await err(), /at least 4/);
    await d.page.fill('#vSetupPw1', 'abcd'); await d.page.fill('#vSetupPw2', 'abce'); await d.page.click('#vSetupSave'); await d.wait(100); assert.match(await err(), /do not match/);
    await d.page.fill('#vSetupPw2', 'abcd'); await d.page.click('#vSetupSave'); await d.wait(100); assert.match(await err(), /question/);
    await d.page.fill('#vSetupQ', 'q'); await d.page.click('#vSetupSave'); await d.wait(100); assert.match(await err(), /answer/);
    await d.page.fill('#vSetupA', 'a'); await d.page.click('#vSetupSave'); await d.wait(100); assert.match(await err(), /acknowledge/);
  });
  test('setup unlocks, persists, and always starts locked after reload', async ({ device }) => {
    const d = await device(); await setup(d);
    assert.equal(await d.eval(() => [vault.enabled, vault.unlocked].join()), 'true,true'); await d.wait(300); await d.reload();
    assert.equal(await d.eval(() => [vault.enabled, vault.unlocked].join()), 'true,false');
  });
  test('wrong password rejected, right password unlocks', async ({ device }) => {
    const d = await device(); await setup(d); await d.eval(() => vaultLockNow());
    await d.eval(() => openVaultUnlock()); await d.page.fill('#vUnlockPw', 'nope'); await d.page.click('#vUnlockGo'); await d.wait(300);
    assert.match(await d.page.innerText('#vUnlockErr'), /Incorrect/); assert.equal(await d.eval(() => vault.unlocked), false);
    await d.page.fill('#vUnlockPw', 'Passw0rd!'); await d.page.click('#vUnlockGo'); await d.wait(400);
    assert.equal(await d.eval(() => vault.unlocked), true);
  });
  test('repeated wrong passwords are rate-limited', async ({ device }) => {
    const d = await device(); await setup(d); await d.eval(() => vaultLockNow());
    await d.eval(() => openVaultUnlock());
    for (let i = 0; i < 8; i++) { await d.page.fill('#vUnlockPw', 'bad' + i); await d.page.click('#vUnlockGo'); await d.wait(120); }
    const msg = await d.page.innerText('#vUnlockErr'); assert.match(msg, /too many|locked|wait|attempt/i, 'unlimited guesses allowed: ' + msg);
  });
  test('recovery: wrong answer decrements, 5 failures lock out, right answer resets password', async ({ device }) => {
    const d = await device(); await setup(d); await d.eval(() => vaultLockNow());
    const go = async (a) => { await d.page.fill('#vRecoverA', a); await d.page.fill('#vRecoverPw1', 'NewPass1'); await d.page.fill('#vRecoverPw2', 'NewPass1'); await d.page.click('#vRecoverGo'); await d.wait(200); return d.page.innerText('#vRecoverErr'); };
    await d.eval(() => { vClose('vaultUnlockModal'); vOpen('vaultRecoverModal'); });
    assert.match(await go('wrong'), /4 attempts/); await go('x'); await go('y'); await go('z'); assert.match(await go('w'), /Too many/);
    await d.eval(() => { vault.locked = false; vault.failRec = 0; });
    await go('  REX '); assert.equal(await d.eval(() => vault.unlocked), true);
    assert.equal(await d.eval(async () => vault.pwHash === await sha256('NewPass1')), true);
  });
  test('change password requires current password', async ({ device }) => {
    const d = await device(); await setup(d); await d.eval(() => vOpen('vaultChangePwModal'));
    await d.page.fill('#vCpCur', 'bad'); await d.page.fill('#vCpNew1', 'abcd'); await d.page.fill('#vCpNew2', 'abcd'); await d.page.click('#vCpSave'); await d.wait(200);
    assert.match(await d.page.innerText('#vCpErr'), /incorrect/i);
    await d.page.fill('#vCpCur', 'Passw0rd!'); await d.page.click('#vCpSave'); await d.wait(300);
    assert.equal(await d.eval(async () => vault.pwHash === await sha256('abcd')), true);
  });
  test('vaulted notes hidden from All, Recent, Favorites, search, folder counts and home', async ({ device }) => {
    const d = await device(); await setup(d);
    await d.seed({ notes: [{ id: 'S', title: 'secret needle', inVault: true, pinned: true }, { id: 'P', title: 'public' }] }); await d.eval(() => vaultLockNow());
    const r = await d.eval(() => { const out = {}; for (const v of ['all', 'recent', 'favorites']) { setView({ type: v }); out[v] = getFilteredNotes().map(n => n.id); } searchInp.value = 'needle'; out.search = getFilteredNotes().map(n => n.id); searchInp.value = ''; setView({ type: 'home' }); out.home = document.getElementById('welcome').innerText.includes('secret needle'); out.list = notesList.innerText.includes('secret needle'); return out; });
    assert.deepEqual(r.all, ['P']); assert.deepEqual(r.recent, ['P']); assert.deepEqual(r.favorites, []); assert.deepEqual(r.search, []); assert.equal(r.home, false); assert.equal(r.list, false);
  });
  test('vaulted notes are hidden immediately after a fresh page load (before any re-render)', async ({ device }) => {
    const d = await device(); await setup(d); await d.seed({ notes: [{ id: 'S', title: 'topsecret', inVault: true }] }); await d.wait(600);
    await d.reload(); const txt = await d.eval(() => notesList.innerText + '|' + document.getElementById('welcome').innerText);
    assert.doesNotMatch(txt, /topsecret/, 'vault note flashed in the list at startup');
  });
  test('moving a note/folder to the vault and back restores original location', async ({ device }) => {
    const d = await device(); await setup(d); await d.seed({ folders: [{ name: 'F' }], notes: [{ id: 'N', folderId: 'f0' }] });
    const r = await d.eval(() => { moveNoteToVault('N'); const a = noteIsVaulted(getNote('N')); restoreNoteFromVault('N'); return [a, getNote('N').folderId, !!getNote('N').inVault]; });
    assert.deepEqual(r, [true, 'f0', false]);
  });
  test('locking while viewing the vault returns to home', async ({ device }) => {
    const d = await device(); await setup(d); const v = await d.eval(() => { setView({ type: 'vault' }); vaultLockNow(); return currentView.type; });
    assert.equal(v, 'home');
  });
  test('locking removes vault notes from an already-open editor', async ({ device }) => {
    const d = await device(); await setup(d); await d.seed({ notes: [{ id: 'S', title: 'secret', content: '<p>top secret body</p>', inVault: true }] });
    await d.eval(() => openNote('S')); await d.eval(() => vaultLockNow());
    assert.doesNotMatch(await d.eval(() => editor.innerText + titleInp.value), /secret/, 'vault note content remains visible after lock');
  });
  test('export-all does not include vault content while locked', async ({ device }) => {
    const d = await device(); await setup(d); await d.seed({ notes: [{ id: 'S', title: 'vaultsecret', inVault: true }, { id: 'P', title: 'ok' }] }); await d.eval(() => vaultLockNow());
    const dl = d.page.waitForEvent('download'); await d.eval(() => exportAllNotesAsZip()); const dw = await dl;
    const JSZip = require('jszip'); const zip = await JSZip.loadAsync(require('fs').readFileSync(await dw.path()));
    assert.deepEqual(Object.keys(zip.files).sort(), ['ok.md']);
  });
});
