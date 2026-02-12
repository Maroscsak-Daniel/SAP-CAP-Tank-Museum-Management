// test/locations.test.js
const cds = require('@sap/cds')

const { GET, POST, PATCH, DELETE } = cds.test(__dirname + '/..')
const axiosAuth = { auth: { username: 'admin', password: 'admin' } }

jest.setTimeout(30000)

const enc = encodeURIComponent
const now = () => Date.now()

const findByName = async (name) => {
  const q = `/odata/v4/admin/Locations?$filter=${enc(`name eq '${name.replace(/'/g, "''")}'`)}&$top=5`
  const res = await GET(q, axiosAuth)
  expect(res.status).toBe(200)
  const row = (res.data.value || []).find(l => l.name === name)
  if (!row) throw new Error(`Location "${name}" not found`)
  return row
}

test('CREATE location works and trims fields', async () => {
  const name = `Loc ${now()}`
  const body = {
    name: `  ${name}  `,
    kind: 'HALL',
    description: '  Primary exhibition hall  '
  }

  const res = await POST('/odata/v4/admin/Locations', body, axiosAuth)
  expect(res.status).toBe(201)

  const row = await findByName(name)
  expect(row.name).toBe(name)
  expect(row.kind).toBe('HALL')
  expect(row.description).toBe('Primary exhibition hall')
})

test('duplicate name is blocked', async () => {
  const name = `DupLoc ${now()}`

  const a = await POST('/odata/v4/admin/Locations', { name, kind: 'YARD' }, axiosAuth)
  expect(a.status).toBe(201)

  const b = await POST(
    '/odata/v4/admin/Locations',
    { name, kind: 'YARD' },
    { ...axiosAuth, validateStatus: () => true }
  )
  expect(b.status).toBe(400)
  expect(String(b.data?.error?.message || '')).toMatch(/name must be unique|unique/i)
})

test('invalid kind is blocked', async () => {
  const res = await POST(
    '/odata/v4/admin/Locations',
    { name: `BadKind ${now()}`, kind: 'GARAGE' },
    { ...axiosAuth, validateStatus: () => true }
  )
  expect(res.status).toBe(400)
  expect(String(res.data?.error?.message || '')).toMatch(/kind must be one of/i)
})

test('parent must exist (parent_ID)', async () => {
  const res = await POST(
    '/odata/v4/admin/Locations',
    { name: `BadParent ${now()}`, kind: 'STORAGE', parent_ID: 99999999 },
    { ...axiosAuth, validateStatus: () => true }
  )
  expect(res.status).toBe(404)
  expect(String(res.data?.error?.message || '')).toMatch(/parent .* not found/i)
})

test('PATCH can set parent_ID when parent exists', async () => {
  const parentName = `Parent ${now()}`
  const childName = `Child ${now()}`

  const p = await POST('/odata/v4/admin/Locations', { name: parentName, kind: 'HALL' }, axiosAuth)
  expect(p.status).toBe(201)
  const parent = await findByName(parentName)

  const c = await POST('/odata/v4/admin/Locations', { name: childName, kind: 'STORAGE' }, axiosAuth)
  expect(c.status).toBe(201)
  const child = await findByName(childName)

  const patch = await PATCH(
    `/odata/v4/admin/Locations(${child.ID})`,
    { parent_ID: parent.ID },
    axiosAuth
  )
  expect(patch.status).toBe(200)

  const reread = await GET(`/odata/v4/admin/Locations(${child.ID})`, axiosAuth)
  expect(reread.status).toBe(200)
  expect(reread.data.parent_ID).toBe(parent.ID)
})

test('DELETE is blocked if location has children', async () => {
  const parentName = `DelParent ${now()}`
  const childName = `DelChild ${now()}`

  await POST('/odata/v4/admin/Locations', { name: parentName, kind: 'HALL' }, axiosAuth)
  const parent = await findByName(parentName)

  await POST(
    '/odata/v4/admin/Locations',
    { name: childName, kind: 'YARD', parent_ID: parent.ID },
    axiosAuth
  )

  const delParent = await DELETE(
    `/odata/v4/admin/Locations(${parent.ID})`,
    { ...axiosAuth, validateStatus: () => true }
  )
  expect(delParent.status).toBe(400)
  expect(String(delParent.data?.error?.message || '')).toMatch(/has child locations/i)
})

test('DELETE removes location, subsequent GET returns 404', async () => {
  const name = `LocDel ${now()}`
  await POST('/odata/v4/admin/Locations', { name, kind: 'OFFSITE' }, axiosAuth)

  const row = await findByName(name)

  const del = await DELETE(`/odata/v4/admin/Locations(${row.ID})`, axiosAuth)
  expect(del.status).toBe(204)

  const g = await GET(
    `/odata/v4/admin/Locations(${row.ID})`,
    { ...axiosAuth, validateStatus: () => true }
  )
  expect(g.status).toBe(404)
})
