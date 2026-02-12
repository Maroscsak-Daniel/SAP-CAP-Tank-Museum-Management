// srv/admin/partners-service.js
module.exports = (srv) => {
  // Get service Identity
    const { Partners } = srv.entities
  if (!Partners) return

  // Detect email field
  const emailField =
    Partners.elements.contactEmail ? 'contactEmail'
    : Partners.elements.email ? 'email'
    : null


  // Trim
  const norm = (s) => (typeof s === 'string' ? s.trim() : s)

  // Validation of email
  const isEmail = (s) => {
    if (typeof s !== 'string') return false
    const v = s.trim()
    return v.length > 3 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)
  }

  // Reject request if a required field is null
  const requireField = (req, field, label = field) => {
    const v = req.data[field]
    if (v == null || (typeof v === 'string' && v.trim() === '')) req.reject(400, `${label} is required`)
  }

  // Reject if not unique
  const uniqueByField = async (tx, req, field, value, excludeID) => {
    if (!field) return
    if (value == null || value === '') return

    let q = SELECT.one.from(Partners).where({ [field]: value })
    if (excludeID != null) q = q.and({ ID: { '!=': excludeID } })

    const hit = await tx.run(q)
    if (hit) req.reject(400, `${field} must be unique`)
  }

  // Validator function
  const validate = async (req, { excludeID } = {}) => {
    const tx = srv.tx(req)

    if ('name' in req.data) req.data.name = norm(req.data.name)
    if ('phone' in req.data) req.data.phone = norm(req.data.phone)
    if (emailField && emailField in req.data) req.data[emailField] = norm(req.data[emailField])

    if ('name' in Partners.elements) requireField(req, 'name', 'name')

    if (emailField && emailField in req.data && req.data[emailField]) {
      if (!isEmail(req.data[emailField])) req.reject(400, `${emailField} is invalid`)
    }

    if ('name' in Partners.elements && req.data.name) {
      await uniqueByField(tx, req, 'name', req.data.name, excludeID)
    }

    if (emailField && req.data[emailField]) {
      await uniqueByField(tx, req, emailField, req.data[emailField], excludeID)
    }
  }

  // Validating input before CREATE. Invalid -> error 400
  srv.before('CREATE', Partners, async (req) => {
    await validate(req)
  })

  // Extract ID, load existing row, not found -> error 404
  // If name not provided -> keep existing name
  // Validate excludeID
  srv.before('UPDATE', Partners, async (req) => {
    const id = req.data.ID ?? req.params?.[0]?.ID
    if (id == null) return

    const existing = await SELECT.one.from(Partners).where({ ID: id })
    if (!existing) req.reject(404, `Partner ${id} not found`)

    if (!('name' in req.data)) req.data.name = existing.name
    if (emailField && !(emailField in req.data)) req.data[emailField] = existing[emailField]

    await validate(req, { excludeID: id })
  })

  // Validate uniqueness of format rules, not good -> error 404
  srv.before('DELETE', Partners, async (req) => {
    const id = req.data.ID ?? req.params?.[0]?.ID
    if (id == null) return
    const existing = await SELECT.one.from(Partners).where({ ID: id })
    if (!existing) req.reject(404, `Partner ${id} not found`)
  })
}
