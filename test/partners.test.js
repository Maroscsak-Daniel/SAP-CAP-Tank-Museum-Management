// test/partners.test.js
const cds = require('@sap/cds')

const { GET, POST, PATCH, DELETE } = cds.test(__dirname + '/..')
const axiosAuth = { auth: { username: 'admin', password: 'admin' } }

jest.setTimeout(30000)

const enc = encodeURIComponent

const findPartnerByName = async (name) => {
  const q = `/odata/v4/admin/Partners?$filter=${enc(`name eq '${name.replace(/'/g, "''")}'`)}&$top=5`
  const res = await GET(q, axiosAuth)
  expect(res.status).toBe(200)
  const row = (res.data.value || []).find(p => p.name === name)
  if (!row) throw new Error(`Partner with name "${name}" not found`)
  return row
}

const keyPredicateFromRow = (row) => {
  const candidates = ['ID', 'id', 'partner_ID', 'Partner_ID', 'partnerId', 'PartnerId', 'uuid', 'UUID']
  const key = candidates.find(k => row[k] !== undefined && row[k] !== null)
  if (!key) throw new Error(`Could not infer key field from row: ${JSON.stringify(row)}`)

  const v = row[key]
  if (typeof v === 'string') return `(${key}='${encodeURIComponent(v)}')`
  return `(${key}=${v})`
}

test('CRUD: CREATE then READ back by filter and by key', async () => {
  const name = `Partner Test ${Date.now()}`
  const body = {
    name: `  ${name}  `,
    contactEmail: '  office@nttdata.com  ',
    phone: '  +40 700 000 000  '
  }

  const create = await POST('/odata/v4/admin/Partners', body, axiosAuth)
  expect(create.status).toBe(201)

  const row = await findPartnerByName(name)
  expect(row.name).toBe(name)
  expect(row.contactEmail).toBe('office@nttdata.com')
  expect(row.phone).toBe('+40 700 000 000')

  const pred = keyPredicateFromRow(row)
  const byKey = await GET(`/odata/v4/admin/Partners${pred}`, axiosAuth)
  expect(byKey.status).toBe(200)
  expect(byKey.data.name).toBe(name)
})

test('CRUD: PATCH updates fields and persists', async () => {
  const name = `Partner Patch ${Date.now()}`
  await POST(
    '/odata/v4/admin/Partners',
    { name, contactEmail: `p${Date.now()}@x.com`, phone: '1' },
    axiosAuth
  )

  const row = await findPartnerByName(name)
  const pred = keyPredicateFromRow(row)

  const patch = await PATCH(
    `/odata/v4/admin/Partners${pred}`,
    { phone: '  +40 711 111 111  ' },
    axiosAuth
  )
  expect(patch.status).toBe(200)

  const reread = await GET(`/odata/v4/admin/Partners${pred}`, axiosAuth)
  expect(reread.status).toBe(200)
  expect(reread.data.phone).toBe('+40 711 111 111')
})

test('CRUD: DELETE removes partner, subsequent GET returns 404', async () => {
  const name = `Partner Delete ${Date.now()}`
  await POST(
    '/odata/v4/admin/Partners',
    { name, contactEmail: `d${Date.now()}@x.com` },
    axiosAuth
  )

  const row = await findPartnerByName(name)
  const pred = keyPredicateFromRow(row)

  const del = await DELETE(`/odata/v4/admin/Partners${pred}`, axiosAuth)
  expect(del.status).toBe(204)

  const g = await GET(`/odata/v4/admin/Partners${pred}`, { ...axiosAuth, validateStatus: () => true })
  expect(g.status).toBe(404)
})

test('Validation: missing name is blocked', async () => {
  const res = await POST(
    '/odata/v4/admin/Partners',
    { contactEmail: 'a@b.com' },
    { ...axiosAuth, validateStatus: () => true }
  )
  expect(res.status).toBe(400)
})

test('Validation: invalid contactEmail is blocked', async () => {
  const res = await POST(
    '/odata/v4/admin/Partners',
    { name: `BadMail ${Date.now()}`, contactEmail: 'nope' },
    { ...axiosAuth, validateStatus: () => true }
  )
  expect(res.status).toBe(400)
})

test('Validation: duplicate name is blocked', async () => {
  const name = `UniqueName ${Date.now()}`
  const a = await POST('/odata/v4/admin/Partners', { name, contactEmail: `u1${Date.now()}@x.com` }, axiosAuth)
  expect(a.status).toBe(201)

  const b = await POST(
    '/odata/v4/admin/Partners',
    { name, contactEmail: `u2${Date.now()}@x.com` },
    { ...axiosAuth, validateStatus: () => true }
  )
  expect(b.status).toBe(400)
})

test('Validation: duplicate contactEmail is blocked', async () => {
  const email = `dup${Date.now()}@x.com`

  const a = await POST('/odata/v4/admin/Partners', { name: `DupA ${Date.now()}`, contactEmail: email }, axiosAuth)
  expect(a.status).toBe(201)

  const b = await POST(
    '/odata/v4/admin/Partners',
    { name: `DupB ${Date.now()}`, contactEmail: email },
    { ...axiosAuth, validateStatus: () => true }
  )
  expect(b.status).toBe(400)
})

test('Errors: PATCH non-existing partner returns 404 or 400', async () => {
  const res = await PATCH(
    `/odata/v4/admin/Partners(ID=999999999)`,
    { phone: 'x' },
    { ...axiosAuth, validateStatus: () => true }
  )
  expect([400, 404]).toContain(res.status)
})

test('Errors: DELETE non-existing partner returns 404 or 400', async () => {
  const res = await DELETE(
    `/odata/v4/admin/Partners(ID=999999999)`,
    { ...axiosAuth, validateStatus: () => true }
  )
  expect([400, 404]).toContain(res.status)
})
