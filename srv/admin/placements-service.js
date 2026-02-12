// srv/admin/placements-service.js
module.exports = (srv) => {
  const { Tanks, Locations, Placements, Exhibits } = srv.entities
  if (!Placements) return

  const FAR_FUTURE = '9999-12-31'

  const overlapsHalfOpen = (aFrom, aTo, bFrom, bTo) => {
    const A1 = aFrom
    const A2 = aTo || FAR_FUTURE
    const B1 = bFrom
    const B2 = bTo || FAR_FUTURE
    return A1 < B2 && B1 < A2
  }

  const ensureExists = async (tx, req, entity, id, label) => {
    if (id == null) return null
    if (!entity) return null // if Exhibits not exposed, don't crash
    const row = await tx.run(SELECT.one.from(entity).where({ ID: id }).columns('ID'))
    if (!row) return req.reject(404, `${label} ${id} not found`)
    return row
  }

  const checkPlacementOverlap = async (tx, req, { tank_ID, fromDate, toDate, excludeID }) => {
    const rows = await tx.run(
      SELECT.from(Placements)
        .columns('ID', 'fromDate', 'toDate')
        .where({ tank_ID })
    )

    for (const r of rows) {
      if (excludeID != null && Number(r.ID) === Number(excludeID)) continue
      if (overlapsHalfOpen(fromDate, toDate, r.fromDate, r.toDate)) {
        return req.reject(
          400,
          `Placement overlaps existing placement ID ${r.ID} (${r.fromDate} to ${r.toDate || 'null'}).`
        )
      }
    }
  }

  const validateCore = async (tx, req, { tank_ID, location_ID, exhibit_ID, fromDate, toDate, excludeID }) => {
    if (!tank_ID) return req.reject(400, 'tank_ID is required')
    if (!location_ID) return req.reject(400, 'location_ID is required')
    if (!fromDate) return req.reject(400, 'fromDate is required')
    if (toDate != null && toDate < fromDate) return req.reject(400, 'toDate must be >= fromDate')

    await ensureExists(tx, req, Tanks, tank_ID, 'Tank')
    await ensureExists(tx, req, Locations, location_ID, 'Location')
    if (exhibit_ID != null) await ensureExists(tx, req, Exhibits, exhibit_ID, 'Exhibit')

    return checkPlacementOverlap(tx, req, { tank_ID, fromDate, toDate, excludeID })
  }

  // ---------------------------------------------------------------------------
  // Action: moveTank
  // ---------------------------------------------------------------------------
  srv.on('moveTank', async (req) => {
    const { tank_ID, location_ID, exhibit_ID, fromDate, note } = req.data
    const tx = srv.tx(req)

    if (!tank_ID) return req.reject(400, 'tank_ID is required')
    if (!location_ID) return req.reject(400, 'location_ID is required')
    if (!fromDate) return req.reject(400, 'fromDate is required')

    await ensureExists(tx, req, Tanks, tank_ID, 'Tank')
    await ensureExists(tx, req, Locations, location_ID, 'Location')
    if (exhibit_ID != null) await ensureExists(tx, req, Exhibits, exhibit_ID, 'Exhibit')

    const current = await tx.run(
      SELECT.one.from(Placements)
        .where({ tank_ID, toDate: null })
        .columns('ID', 'fromDate')
    )

    if (current) {
      if (fromDate < current.fromDate) {
        return req.reject(400, `fromDate ${fromDate} is before current placement fromDate ${current.fromDate}`)
      }

      await tx.run(
        UPDATE(Placements)
          .set({ toDate: fromDate })
          .where({ ID: current.ID })
      )
    }

    // Now the open-ended placement is closed, overlap check makes sense.
    await checkPlacementOverlap(tx, req, { tank_ID, fromDate, toDate: null })

    const data = { tank_ID, location_ID, fromDate, toDate: null, note: note || null }
    if (exhibit_ID != null) data.exhibit_ID = exhibit_ID

    await tx.run(INSERT.into(Placements).entries(data))

    return tx.run(
      SELECT.one.from(Placements)
        .where({ tank_ID, location_ID, fromDate })
        .orderBy('ID desc')
    )
  })

  // ---------------------------------------------------------------------------
  // CRUD: CREATE
  // ---------------------------------------------------------------------------
  srv.before('CREATE', Placements, async (req) => {
    const { tank_ID, location_ID, exhibit_ID, fromDate, toDate } = req.data
    const tx = srv.tx(req)

    // Only one current (toDate null)
    if (toDate == null) {
      const existing = await tx.run(
        SELECT.one.from(Placements).where({ tank_ID, toDate: null }).columns('ID')
      )
      if (existing) {
        return req.reject(
          400,
          `Tank ${tank_ID} already has a current placement (ID ${existing.ID}). Use moveTank.`
        )
      }
    }

    return validateCore(tx, req, { tank_ID, location_ID, exhibit_ID, fromDate, toDate })
  })

  // ---------------------------------------------------------------------------
  // CRUD: UPDATE
  // ---------------------------------------------------------------------------
  srv.before('UPDATE', Placements, async (req) => {
    const id = req.data.ID ?? req.params?.[0]?.ID
    if (id == null) return

    const tx = srv.tx(req)

    const existing = await tx.run(
      SELECT.one.from(Placements)
        .where({ ID: id })
        .columns('ID', 'tank_ID', 'location_ID', 'exhibit_ID', 'fromDate', 'toDate')
    )
    if (!existing) return req.reject(404, `Placement ${id} not found`)

    const tank_ID = (req.data.tank_ID !== undefined) ? req.data.tank_ID : existing.tank_ID
    const location_ID = (req.data.location_ID !== undefined) ? req.data.location_ID : existing.location_ID
    const exhibit_ID = (req.data.exhibit_ID !== undefined) ? req.data.exhibit_ID : existing.exhibit_ID
    const fromDate = (req.data.fromDate !== undefined) ? req.data.fromDate : existing.fromDate
    const toDate = (req.data.toDate !== undefined) ? req.data.toDate : existing.toDate

    // Only one current if toDate becomes null
    if (toDate == null) {
      const otherCurrent = await tx.run(
        SELECT.one.from(Placements)
          .where({ tank_ID, toDate: null })
          .and({ ID: { '!=': id } })
          //.columns('ID')
      )
      if (otherCurrent) {
        return req.reject(400, `Tank ${tank_ID} already has a current placement (ID ${otherCurrent.ID}).`)
      }
    }

    return validateCore(tx, req, {
      tank_ID,
      location_ID,
      exhibit_ID,
      fromDate,
      toDate,
      excludeID: id
    })
  })
}
