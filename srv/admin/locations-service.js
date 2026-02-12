// srv/admin/locations-service.js
module.exports = (srv) => {
  const { Locations } = srv.entities
  if (!Locations) return

  const norm = (s) => (typeof s === 'string' ? s.trim() : s)

  const allowedKinds = new Set(['HALL', 'YARD', 'WORKSHOP', 'STORAGE', 'OFFSITE'])

  const requireField = (req, field, label = field) => {
    const v = req.data[field]
    if (v == null || (typeof v === 'string' && v.trim() === '')) {
      req.reject(400, `${label} is required`)
    }
  }

  const validateKind = (req, kind) => {
    if (kind == null || kind === '') return
    if (!allowedKinds.has(kind)) {
      req.reject(400, `kind must be one of ${Array.from(allowedKinds).join(', ')}`)
    }
  }

  const normalizeFields = (req) => {
    for (const f of ['name', 'kind', 'description']) {
      if (f in req.data) req.data[f] = norm(req.data[f])
    }
  }

  const ensureParentExists = async (tx, req, parentID) => {
    if (parentID == null) return
    const parent = await tx.run(SELECT.one.from(Locations).where({ ID: parentID }).columns('ID'))
    if (!parent) req.reject(404, `parent ${parentID} not found`)
  }

  const ensureNotSelfParent = (req, id, parentID) => {
    if (id == null || parentID == null) return
    if (Number(id) === Number(parentID)) req.reject(400, 'parent cannot reference itself')
  }

  // Uniqueness check with friendly message (instead of raw DB error)
  const checkUniqueName = async (tx, req, name, excludeID) => {
    if (!name) return
    let q = SELECT.one.from(Locations).where({ name })
    if (excludeID != null) q = q.and({ ID: { '!=': excludeID } })
    const hit = await tx.run(q)
    if (hit) req.reject(400, 'name must be unique')
  }

  const extractParentID = (data) => {
    // OData payload can come as:
    // { parent_ID: 1 }  (common)
    // or { parent: { ID: 1 } } / { parent: 1 } depending on client
    if (data.parent_ID != null) return data.parent_ID
    if (data.parent == null) return null
    if (typeof data.parent === 'number') return data.parent
    if (typeof data.parent === 'object' && data.parent.ID != null) return data.parent.ID
    return null
  }

  const validate = async (req, { excludeID } = {}) => {
    const tx = srv.tx(req)

    normalizeFields(req)

    if ('name' in Locations.elements) requireField(req, 'name', 'name')
    if ('kind' in Locations.elements) requireField(req, 'kind', 'kind')

    validateKind(req, req.data.kind)

    await checkUniqueName(tx, req, req.data.name, excludeID)

    const parentID = extractParentID(req.data)
    ensureNotSelfParent(req, excludeID, parentID)
    await ensureParentExists(tx, req, parentID)
  }

  srv.before('CREATE', Locations, async (req) => {
    await validate(req)
  })

  srv.before('UPDATE', Locations, async (req) => {
    const id = req.data.ID ?? req.params?.[0]?.ID
    if (id == null) return

    const existing = await SELECT.one.from(Locations).where({ ID: id }).columns('ID', 'name', 'kind', 'description', 'parent_ID')
    if (!existing) req.reject(404, `Location ${id} not found`)

    // Fill missing fields so validation works on PATCH
    if (!('name' in req.data)) req.data.name = existing.name
    if (!('kind' in req.data)) req.data.kind = existing.kind
    if (!('description' in req.data)) req.data.description = existing.description

    // normalize "parent" input into parent_ID for consistency
    if (!('parent_ID' in req.data) && !('parent' in req.data)) {
      req.data.parent_ID = existing.parent_ID
    } else {
      const parentID = extractParentID(req.data)
      req.data.parent_ID = parentID
    }

    await validate(req, { excludeID: id })
  })

  srv.before('DELETE', Locations, async (req) => {
    const id = req.data.ID ?? req.params?.[0]?.ID
    if (id == null) return

    const existing = await SELECT.one.from(Locations).where({ ID: id }).columns('ID')
    if (!existing) req.reject(404, `Location ${id} not found`)

    // Prevent deleting a parent that still has children (composition)
    const child = await SELECT.one.from(Locations).where({ parent_ID: id }).columns('ID')
    if (child) req.reject(400, `Location ${id} has child locations, delete/move children first`)
  })
}
