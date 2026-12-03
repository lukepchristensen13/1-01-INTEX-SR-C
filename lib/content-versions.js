// Drafts, publishing and version history for public website content.
//
// How it works
//  - When staff save a change on "Public info" or "Projects & businesses", it is stored here as a DRAFT.
//    The public website doesn't change.
//  - An editor or admin presses Publish. Only then is the change copied into the real table, and the
//    row as it was just before is kept, so every published version can be looked at and restored.
//  - Restore = make a new draft from an old version, then publish it. Nothing is ever overwritten
//    without a record of what was there.
// One open draft per row: saving again updates that draft instead of piling up new ones.
const KEYS = {
  pillars: 'pillar_id',
  board_members: 'member_id',
  partners: 'partner_id',
  contact_people: 'contact_id',
  fund_allocations: 'allocation_id',
  documents: 'document_id',
  projects: 'project_id',
};

let isReady = false;
async function ready(db) {
  if (!isReady) isReady = await db.schema.hasTable('content_versions');
  return isReady;
}

// Save (or update) a draft. rowId is null for a brand-new row.
async function saveDraft(db, { table, rowId, action, data, userId }) {
  if (!KEYS[table]) throw new Error(`Unknown table ${table}`);
  if (rowId) {
    const open = await db('content_versions').where({ table_name: table, row_id: rowId, status: 'draft' }).first();
    if (open) {
      await db('content_versions').where('version_id', open.version_id)
        .update({ action, data: JSON.stringify(data), created_by: userId, created_at: db.fn.now() });
      return open.version_id;
    }
  }
  const [v] = await db('content_versions').insert({
    table_name: table, row_id: rowId || null, action, data: JSON.stringify(data), status: 'draft', created_by: userId,
  }).returning('version_id');
  return v.version_id ?? v;
}

// Copy a draft into the live table. Returns { table, rowId, action } or null if it wasn't a draft.
async function publish(db, versionId, userId) {
  return db.transaction(async (trx) => {
    const v = await trx('content_versions').where({ version_id: versionId, status: 'draft' }).forUpdate().first();
    if (!v) return null;
    const key = KEYS[v.table_name];
    const data = typeof v.data === 'string' ? JSON.parse(v.data) : v.data;
    const cols = Object.keys(data);
    let rowId = v.row_id;
    let previous = null;
    if (v.action === 'create') {
      const [row] = await trx(v.table_name).insert(data).returning(key);
      rowId = row[key] ?? row;
    } else {
      previous = await trx(v.table_name).where(key, rowId).first(cols.length ? cols : '*');
      if (!previous) throw Object.assign(new Error('That item no longer exists, so this draft can\'t be published. Discard it instead.'), { friendly: true });
      if (v.action === 'update') await trx(v.table_name).where(key, rowId).update(data);
      else await trx(v.table_name).where(key, rowId).del();
    }
    await trx('content_versions').where('version_id', versionId).update({
      status: 'published', row_id: rowId, previous: previous ? JSON.stringify(previous) : null,
      published_by: userId, published_at: trx.fn.now(),
    });
    return { table: v.table_name, rowId, action: v.action };
  });
}

async function discard(db, versionId) {
  return db('content_versions').where({ version_id: versionId, status: 'draft' }).update({ status: 'discarded' });
}

// Make a new draft from an old version ("which" = the version itself, or the row as it was before it)
async function restore(db, versionId, which, userId) {
  const v = await db('content_versions').where('version_id', versionId).whereNot('status', 'draft').first();
  if (!v || !v.row_id) return null;
  const pick = which === 'previous' ? v.previous : v.data;
  if (!pick) return null;
  const data = typeof pick === 'string' ? JSON.parse(pick) : pick;
  delete data[KEYS[v.table_name]];
  const stillThere = await db(v.table_name).where(KEYS[v.table_name], v.row_id).first(KEYS[v.table_name]);
  const id = await saveDraft(db, { table: v.table_name, rowId: stillThere ? v.row_id : null, action: stillThere ? 'update' : 'create', data, userId });
  return { versionId: id, table: v.table_name };
}

// Everything the editor screens need: open drafts and recent history, grouped by table
async function overview(db, tables) {
  const [drafts, history] = await Promise.all([
    db('content_versions as v').leftJoin('users as u', 'u.user_id', 'v.created_by')
      .whereIn('v.table_name', tables).where('v.status', 'draft')
      .select('v.*', 'u.full_name as author').orderBy('v.created_at'),
    db('content_versions as v').leftJoin('users as u', 'u.user_id', 'v.published_by')
      .whereIn('v.table_name', tables).where('v.status', 'published')
      .select('v.version_id', 'v.table_name', 'v.row_id', 'v.action', 'v.published_at', 'v.previous', 'u.full_name as publisher')
      .orderBy('v.published_at', 'desc').limit(500),
  ]);
  const out = {};
  for (const t of tables) out[t] = { byRow: {}, newRows: [], history: {}, count: 0 };
  for (const d of drafts) {
    d.data = typeof d.data === 'string' ? JSON.parse(d.data) : d.data;
    const g = out[d.table_name];
    g.count += 1;
    if (d.row_id) g.byRow[d.row_id] = d; else g.newRows.push(d);
  }
  for (const h of history) {
    const list = (out[h.table_name].history[h.row_id] = out[h.table_name].history[h.row_id] || []);
    if (list.length < 10) list.push({ ...h, hasPrevious: Boolean(h.previous), previous: undefined });
  }
  return out;
}

module.exports = { KEYS, ready, saveDraft, publish, discard, restore, overview };
