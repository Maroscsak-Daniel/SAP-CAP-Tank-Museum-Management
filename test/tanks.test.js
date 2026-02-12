// test/tanks.test.js
const cds = require('@sap/cds')

const { GET, POST, PATCH, DELETE } = cds.test(__dirname + '/..')
const axiosAuth = { auth: { username: 'admin', password: 'admin' } }

jest.setTimeout(30000)

const enc = encodeURIComponent
const now = () => Date.now()

const findTankByAccessionNo = async (acc) => {
  const q = `/odata/v4/admin/Tanks?$filter=${enc(`accessionNo eq '${acc.replace(/'/g, "''")}'`)}&$top=5`
  const res = await GET(q, axiosAuth)
  expect(res.status).toBe(200)
  const row = (res.data.value || []).find(t => t.accessionNo === acc)
  if (!row) throw new Error(`Tank with accessionNo "${acc}" not found`)
  return row
}

test('CREATE tank works and trims fields', async () => {
  const acc = `ACC-${now()}`
  const body = {
    accessionNo: `  ${acc}  `,
    name: '  Tiger I  ',
    designation: '  Panzerkampfwagen VI  ',
    country: '  Germany  ',
    manufacturer: '  Henschel  ',
    status: 'IN_STORAGE',
    notes: '  test notes  '
  }

  const res = await POST('/odata/v4/admin/Tanks', body, axiosAuth)
  expect(res.status).toBe(201)

  const row = await findTankByAccessionNo(acc)
  expect(row.accessionNo).toBe(acc)
  expect(row.name).toBe('Tiger I')
  expect(row.designation).toBe('Panzerkampfwagen VI')
  expect(row.country).toBe('Germany')
  expect(row.manufacturer).toBe('Henschel')
  expect(row.status).toBe('IN_STORAGE')
  expect(row.notes).toBe('test notes')
})

test('duplicate accessionNo is blocked', async () => {
  const acc = `DUP-${now()}`

  const a = await POST(
    '/odata/v4/admin/Tanks',
    { accessionNo: acc, name: 'A' },
    axiosAuth
  )
  expect(a.status).toBe(201)

  const b = await POST(
    '/odata/v4/admin/Tanks',
    { accessionNo: acc, name: 'B' },
    { ...axiosAuth, validateStatus: () => true }
  )
  expect(b.status).toBe(400)
  expect(String(b.data?.error?.message || '')).toMatch(/accessionNo must be unique|unique/i)
})

test('invalid status is blocked', async () => {
  const res = await POST(
    '/odata/v4/admin/Tanks',
    { accessionNo: `BADSTAT-${now()}`, name: 'Bad', status: 'BANANA' },
    { ...axiosAuth, validateStatus: () => true }
  )
  expect(res.status).toBe(400)
  expect(String(res.data?.error?.message || '')).toMatch(/status must be one of/i)
})

test('PATCH updates tank fields', async () => {
  const acc = `PATCH-${now()}`
  const created = await POST(
    '/odata/v4/admin/Tanks',
    { accessionNo: acc, name: 'Old', status: 'IN_STORAGE' },
    axiosAuth
  )
  expect(created.status).toBe(201)

  const row = await findTankByAccessionNo(acc)
  expect(row).toBeTruthy()
  expect(row.ID).toBeTruthy()

  const patch = await PATCH(
    `/odata/v4/admin/Tanks(${row.ID})`,
    { name: '  New Name  ', status: 'ON_DISPLAY' },
    axiosAuth
  )
  expect(patch.status).toBe(200)

  const reread = await GET(`/odata/v4/admin/Tanks(${row.ID})`, axiosAuth)
  expect(reread.status).toBe(200)
  expect(reread.data.name).toBe('New Name')
  expect(reread.data.status).toBe('ON_DISPLAY')
})

test('DELETE removes tank, subsequent GET returns 404', async () => {
  const acc = `DEL-${now()}`
  await POST('/odata/v4/admin/Tanks', { accessionNo: acc, name: 'ToDelete' }, axiosAuth)

  const row = await findTankByAccessionNo(acc)
  const del = await DELETE(`/odata/v4/admin/Tanks(${row.ID})`, axiosAuth)
  expect(del.status).toBe(204)

  const g = await GET(
    `/odata/v4/admin/Tanks(${row.ID})`,
    { ...axiosAuth, validateStatus: () => true }
  )
  expect(g.status).toBe(404)
})
