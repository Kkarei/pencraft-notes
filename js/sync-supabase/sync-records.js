/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/sync-supabase/sync-records.js
 * Dirty tracking + push/pull for folders, tasks, MAPs, trackers
 *
 * Layer     : sync-supabase
 * Old file  : index.html lines 11162–11363   (old line = new line + +11148)
 * Functions : makeDirtyTracker, pendingSyncFolders, pushFolder, pullRemoteFolders,
 *             pendingSyncTasks, pushTask, pullRemoteTasks, pendingSyncMaps, pushMap,
 *             pullRemoteMaps, pendingSyncTrackers, pushTracker, pullRemoteTrackers
 * State     : folderDirty, taskDirty, mapDirty, trackerDirty
 * React     : `lib/sync/records` (folders, tasks, MAPs, trackers).
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L11162–L11363) ── */
	function makeDirtyTracker() {
	  const lastPushedJson = new Map(); // id -> JSON string as of last successful push
	  return {
		markPushed(id, item) { lastPushedJson.set(id, JSON.stringify(item)); },
		markDeleted(id) { lastPushedJson.delete(id); },
		pending(items, getId) {
		  return items.filter(item => lastPushedJson.get(getId(item)) !== JSON.stringify(item));
		},
	  };
	}
	const folderDirty  = makeDirtyTracker();
	const taskDirty     = makeDirtyTracker();
	const mapDirty      = makeDirtyTracker();
	const trackerDirty  = makeDirtyTracker();

	/* ── Folders ── */
	function pendingSyncFolders() {
	  return folderDirty.pending(folders.filter(f => !folderInVaultChain(f.id)), f => f.id);
	}
	async function pushFolder(f) {
	  const { data: userData } = await sbClient.auth.getUser();
	  if (!userData || !userData.user) return false;
	  const row = {
		id: f.id, user_id: userData.user.id,
		name: f.name || '', parent_id: f.parentId || null,
		color: f.color || null, icon: f.icon || 'folder',
		pinned: !!f.pinned, sort_order: f.order || 0,
		created_at: f.created || Date.now(), updated_at: f.modified || Date.now(),
		sync_status: 'synced', last_synced_at: new Date().toISOString(),
	  };
	  const { error } = await sbClient.from('folders').upsert(row);
	  if (error) { console.error('[Sync] push failed for folder', f.id, error); return false; }
	  folderDirty.markPushed(f.id, f);
	  return true;
	}
	async function pullRemoteFolders() {
	  const { data: userData } = await sbClient.auth.getUser();
	  if (!userData || !userData.user) return;
	  let query = sbClient.from('folders').select('*').eq('user_id', userData.user.id);
	  if (syncState.lastSyncAt) query = query.gt('updated_at', syncState.lastSyncAt);
	  const { data, error } = await query;
	  if (error) { console.error('[Sync] folder pull failed', error); return; }
	  let anyChanged = false;
	  (data || []).forEach(row => {
		const local = getFolder(row.id);
		let rowChanged = false;
		if (!local) {
		  folders.push({
			id: row.id, name: row.name || '', parentId: row.parent_id || null,
			color: row.color || null, icon: row.icon || 'folder', pinned: !!row.pinned,
			order: row.sort_order || 0, created: row.created_at, modified: row.updated_at,
		  });
		  rowChanged = true;
		} else if ((row.updated_at || 0) > (local.modified || 0)) {
		  Object.assign(local, {
			name: row.name, parentId: row.parent_id || null, color: row.color || null,
			icon: row.icon || 'folder', pinned: !!row.pinned, order: row.sort_order || 0,
			modified: row.updated_at,
		  });
		  rowChanged = true;
		}
		if (rowChanged) { folderDirty.markPushed(row.id, getFolder(row.id)); anyChanged = true; }
	  });
	  if (anyChanged) repairFolderTree();
	  if (anyChanged) { persistFolders(); renderFolderTree(); }
	}

	/* ── Tasks ── */
	function pendingSyncTasks() { return taskDirty.pending(tasks, t => t.id); }
	async function pushTask(t) {
	  const { data: userData } = await sbClient.auth.getUser();
	  if (!userData || !userData.user) return false;
	  const row = {
		id: t.id, user_id: userData.user.id,
		title: t.title || '', source_note_id: t.sourceNoteId || null,
		source_note_title: t.sourceNoteTitle || '', map_id: t.mapId || null,
		priority: t.priority || 'normal', due_date: t.dueDate || null, due_time: t.dueTime || null,
		complete: !!t.complete,
		created_at: t.created || Date.now(), updated_at: Date.now(),
		sync_status: 'synced', last_synced_at: new Date().toISOString(),
	  };
	  const { error } = await sbClient.from('tasks').upsert(row);
	  if (error) { console.error('[Sync] push failed for task', t.id, error); return false; }
	  taskDirty.markPushed(t.id, t);
	  return true;
	}
	async function pullRemoteTasks() {
	  const { data: userData } = await sbClient.auth.getUser();
	  if (!userData || !userData.user) return;
	  let query = sbClient.from('tasks').select('*').eq('user_id', userData.user.id);
	  if (syncState.lastSyncAt) query = query.gt('updated_at', syncState.lastSyncAt);
	  const { data, error } = await query;
	  if (error) { console.error('[Sync] task pull failed', error); return; }
	  let anyChanged = false;
	  (data || []).forEach(row => {
		if (getTask(row.id)) return; // no local timestamp to compare — never overwrite an existing local task
		tasks.push({
		  id: row.id, title: row.title || '', sourceNoteId: row.source_note_id || null,
		  sourceNoteTitle: row.source_note_title || '', mapId: row.map_id || null,
		  priority: row.priority || 'normal', dueDate: row.due_date || '', dueTime: row.due_time || '',
		  complete: !!row.complete, created: row.created_at,
		});
		taskDirty.markPushed(row.id, getTask(row.id));
		anyChanged = true;
	  });
	  if (anyChanged) { persistTasks(); renderTaskList(); updateTodoBadge(); }
	}

	/* ── Achievement Plans (MAPs) ── */
	function pendingSyncMaps() { return mapDirty.pending(maps, m => m.id); }
	async function pushMap(m) {
	  const { data: userData } = await sbClient.auth.getUser();
	  if (!userData || !userData.user) return false;
	  const row = {
		id: m.id, user_id: userData.user.id,
		title: m.title || '', vision: m.vision || '', mission: m.mission || '',
		action_plan: m.actionPlan || [], deadline: m.deadline || null, add_to_todo: m.addToTodo !== false,
		created_at: m.created || Date.now(), updated_at: m.modified || Date.now(),
		sync_status: 'synced', last_synced_at: new Date().toISOString(),
	  };
	  const { error } = await sbClient.from('achievement_plans').upsert(row);
	  if (error) { console.error('[Sync] push failed for MAP', m.id, error); return false; }
	  mapDirty.markPushed(m.id, m);
	  return true;
	}
	async function pullRemoteMaps() {
	  const { data: userData } = await sbClient.auth.getUser();
	  if (!userData || !userData.user) return;
	  let query = sbClient.from('achievement_plans').select('*').eq('user_id', userData.user.id);
	  if (syncState.lastSyncAt) query = query.gt('updated_at', syncState.lastSyncAt);
	  const { data, error } = await query;
	  if (error) { console.error('[Sync] MAP pull failed', error); return; }
	  let anyChanged = false;
	  (data || []).forEach(row => {
		const local = getMapById(row.id);
		let rowChanged = false;
		if (!local) {
		  maps.push({
			id: row.id, title: row.title || '', vision: row.vision || '', mission: row.mission || '',
			actionPlan: row.action_plan || [], deadline: row.deadline || '', addToTodo: row.add_to_todo !== false,
			created: row.created_at, modified: row.updated_at,
		  });
		  rowChanged = true;
		} else if ((row.updated_at || 0) > (local.modified || 0)) {
		  Object.assign(local, {
			title: row.title, vision: row.vision, mission: row.mission,
			actionPlan: row.action_plan || [], deadline: row.deadline || '', addToTodo: row.add_to_todo !== false,
			modified: row.updated_at,
		  });
		  rowChanged = true;
		}
		if (rowChanged) { mapDirty.markPushed(row.id, getMapById(row.id)); anyChanged = true; }
	  });
	  if (anyChanged) { persistMaps(); renderMapList(); updateMapBadge(); }
	}

	/* ── Expense Trackers ── */
	function pendingSyncTrackers() { return trackerDirty.pending(trackers, t => t.id); }
	async function pushTracker(t) {
	  const { data: userData } = await sbClient.auth.getUser();
	  if (!userData || !userData.user) return false;
	  const row = {
		id: t.id, user_id: userData.user.id,
		goal: t.goal || '', description: t.description || '', target_amount: t.targetAmount || null,
		income: t.income || [], expenses: t.expenses || [],
		created_at: t.created || Date.now(), updated_at: t.modified || Date.now(),
		sync_status: 'synced', last_synced_at: new Date().toISOString(),
	  };
	  const { error } = await sbClient.from('expense_trackers').upsert(row);
	  if (error) { console.error('[Sync] push failed for tracker', t.id, error); return false; }
	  trackerDirty.markPushed(t.id, t);
	  return true;
	}
	async function pullRemoteTrackers() {
	  const { data: userData } = await sbClient.auth.getUser();
	  if (!userData || !userData.user) return;
	  let query = sbClient.from('expense_trackers').select('*').eq('user_id', userData.user.id);
	  if (syncState.lastSyncAt) query = query.gt('updated_at', syncState.lastSyncAt);
	  const { data, error } = await query;
	  if (error) { console.error('[Sync] tracker pull failed', error); return; }
	  let anyChanged = false;
	  (data || []).forEach(row => {
		const local = getTracker(row.id);
		let rowChanged = false;
		if (!local) {
		  trackers.push({
			id: row.id, goal: row.goal || '', description: row.description || '',
			targetAmount: row.target_amount || null, income: row.income || [], expenses: row.expenses || [],
			created: row.created_at, modified: row.updated_at,
		  });
		  rowChanged = true;
		} else if ((row.updated_at || 0) > (local.modified || 0)) {
		  Object.assign(local, {
			goal: row.goal, description: row.description, targetAmount: row.target_amount || null,
			income: row.income || [], expenses: row.expenses || [], modified: row.updated_at,
		  });
		  rowChanged = true;
		}
		if (rowChanged) { trackerDirty.markPushed(row.id, getTracker(row.id)); anyChanged = true; }
	  });
	  if (anyChanged) { persistTrackers(); renderMMDashboard(); updateMMBadge(); }
	}

