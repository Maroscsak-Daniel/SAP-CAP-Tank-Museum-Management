// srv/admin/tanks-service.js
module.exports = (srv) => {
  const { Tanks } = srv.entities
  if (!Tanks) return

  const norm = (s) => (typeof s === 'string' ? s.trim() : s)

  const allowedStatus = new Set(['IN_STORAGE', 'ON_DISPLAY', 'UNDER_RESTORATION'])

  const requireField = (req, field, label = field) => {
    const v = req.data[field]
    if (v == null || (typeof v === 'string' && v.trim() === '')) {
      req.reject(400, `${label} is required`)
    }
  }

  const checkUniqueAccessionNo = async (tx, req, accessionNo, excludeID) => {
    if (!accessionNo) return

    let q = SELECT.one.from(Tanks).where({ accessionNo })
    if (excludeID != null) q = q.and({ ID: { '!=': excludeID } })

    const hit = await tx.run(q)
    if (hit) req.reject(400, 'accessionNo must be unique')
  }

  const validateStatus = (req, status) => {
    if (status == null) return
    if (!allowedStatus.has(status)) req.reject(400, `status must be one of ${Array.from(allowedStatus).join(', ')}`)
  }

  const normalizeFields = (req) => {
    for (const f of ['accessionNo', 'name', 'designation', 'country', 'manufacturer', 'notes']) {
      if (f in req.data) req.data[f] = norm(req.data[f])
    }
  }

  srv.before('CREATE', Tanks, async (req) => {
    normalizeFields(req)

    // If you want accessionNo mandatory, uncomment:
    // requireField(req, 'accessionNo')

    validateStatus(req, req.data.status)

    const tx = srv.tx(req)
    await checkUniqueAccessionNo(tx, req, req.data.accessionNo, null)
  })

  srv.before('UPDATE', Tanks, async (req) => {
    const id = req.data.ID ?? req.params?.[0]?.ID
    if (id == null) return

    const existing = await SELECT.one.from(Tanks).where({ ID: id })
    if (!existing) req.reject(404, `Tank ${id} not found`)

    normalizeFields(req)

    const accessionNo = ('accessionNo' in req.data) ? req.data.accessionNo : existing.accessionNo
    const status = ('status' in req.data) ? req.data.status : existing.status

    // If you want accessionNo mandatory, uncomment:
    // if (accessionNo == null || accessionNo === '') req.reject(400, 'accessionNo is required')

    validateStatus(req, status)

    const tx = srv.tx(req)
    await checkUniqueAccessionNo(tx, req, accessionNo, id)
  })

  srv.before('DELETE', Tanks, async (req) => {
    const id = req.data.ID ?? req.params?.[0]?.ID
    if (id == null) return

    const existing = await SELECT.one.from(Tanks).where({ ID: id }).columns('ID')
    if (!existing) req.reject(404, `Tank ${id} not found`)
  })
}
