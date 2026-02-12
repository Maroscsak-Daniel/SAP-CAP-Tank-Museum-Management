// test/placements.test.js
const cds = require('@sap/cds')

const { GET, POST, PATCH } = cds.test(__dirname + '/..')
const axiosAuth = { auth: { username: 'admin', password: 'admin' } }

jest.setTimeout(30000)

const enc = encodeURIComponent
const now = () => Date.now()

const createTank = async () => {
  const acc = `ACC-${now()}`
  const res = await POST('/odata/v4/admin/Tanks', { accessionNo: acc, name: `Tank ${acc}` }, axiosAuth)
  expect(res.status).toBe(201)
  const list = await GET(`/odata/v4/admin/Tanks?$filter=${enc(`accessionNo eq '${acc}'`)}&$top=1`, axiosAuth)
  expect(list.status).toBe(200)
  expect(list.data.value.length).toBe(1)
  return list.data.value[0].ID
}

const createLocation = async (kind = 'HALL') => {
  const name = `Loc-${kind}-${now()}`
  const res = await POST('/odata/v4/admin/Locations', { name, kind }, axiosAuth)
  expect(res.status).toBe(201)
  const list = await GET(`/odata/v4/admin/Locations?$filter=${enc(`name eq '${name}'`)}&$top=1`, axiosAuth)
  expect(list.status).toBe(200)
  expect(list.data.value.length).toBe(1)
  return list.data.value[0].ID
}

const createExhibitIfExposed = async () => {
  // optional: only if Exhibits entity exists in AdminService and can be created
  const md = await GET('/odata/v4/admin/$metadata', axiosAuth)
  if (md.status !== 200) return null
  const xml = String(md.data || '')
  if (!xml.includes('EntitySet Name="Exhibits"')) return null

  const title = `Ex-${now()}`
  const res = await POST(
    '/odata/v4/admin/Exhibits',
    { title, theme: 'test', startDate: '2024-01-01' },
    { ...axiosAuth, validateStatus: () => true }
  )
  if (res.status !== 201) return null

  const list = await GET(`/odata/v4/admin/Exhibits?$filter=${enc(`title eq '${title}'`)}&$top=1`, axiosAuth)
  if (list.status !== 200 || list.data.value.length !== 1) return null
  return list.data.value[0].ID
}

const getPlacementsForTank = async (tank_ID) => {
  const res = await GET(
    `/odata/v4/admin/Placements?$filter=${enc(`tank_ID eq ${tank_ID}`)}&$orderby=${enc('fromDate asc')}`,
    axiosAuth
  )
  expect(res.status).toBe(200)
  return res.data.value || []
}

const getCurrentPlacement = async (tank_ID) => {
  const res = await GET(
    `/odata/v4/admin/Placements?$filter=${enc(`tank_ID eq ${tank_ID} and toDate eq null`)}`,
    axiosAuth
  )
  expect(res.status).toBe(200)
  return (res.data.value || [])[0] || null
}

test('moveTank creates a new current placement and closes the previous one', async () => {
  const tank_ID = await createTank()
  const loc1 = await createLocation('HALL')
  const loc2 = await createLocation('WORKSHOP')

  // initial placement (current)
  const p1 = await POST(
    '/odata/v4/admin/Placements',
    { tank_ID, location_ID: loc1, fromDate: '2024-03-01', note: 'initial' },
    axiosAuth
  )
  expect(p1.status).toBe(201)

  const moveBody = {
    tank_ID,
    location_ID: loc2,
    fromDate: '2024-04-01',
    note: 'test move'
  }

  const res = await POST('/odata/v4/admin/moveTank', moveBody, axiosAuth)
  expect(res.status).toBe(200)
  expect(res.data.tank_ID).toBe(tank_ID)
  expect(res.data.location_ID).toBe(loc2)
  expect(res.data.fromDate).toBe('2024-04-01')
  expect(res.data.toDate).toBe(null)

  const cur = await getCurrentPlacement(tank_ID)
  expect(cur).toBeTruthy()
  expect(cur.fromDate).toBe('2024-04-01')

  const all = await getPlacementsForTank(tank_ID)
  const prev = all.find(p => p.ID !== res.data.ID && p.toDate === '2024-04-01')
  expect(prev).toBeTruthy()
})

test('moveTank rejects non-existing tank/location/exhibit', async () => {
  const tank_ID = await createTank()
  const loc = await createLocation('HALL')
  const badTank = await POST(
    '/odata/v4/admin/moveTank',
    { tank_ID: 99999999, location_ID: loc, fromDate: '2024-01-01' },
    { ...axiosAuth, validateStatus: () => true }
  )
  expect(badTank.status).toBe(404)

  const badLoc = await POST(
    '/odata/v4/admin/moveTank',
    { tank_ID, location_ID: 99999999, fromDate: '2024-01-01' },
    { ...axiosAuth, validateStatus: () => true }
  )
  expect(badLoc.status).toBe(404)

  const exID = await createExhibitIfExposed()
  if (exID != null) {
    const badEx = await POST(
      '/odata/v4/admin/moveTank',
      { tank_ID, location_ID: loc, exhibit_ID: 99999999, fromDate: '2024-01-01' },
      { ...axiosAuth, validateStatus: () => true }
    )
    expect(badEx.status).toBe(404)
  }
})

test('direct CREATE of a second current placement is blocked', async () => {
  const tank_ID = await createTank()
  const loc1 = await createLocation('HALL')
  const loc2 = await createLocation('YARD')

  const first = await POST(
    '/odata/v4/admin/Placements',
    { tank_ID, location_ID: loc1, fromDate: '2024-01-01' },
    axiosAuth
  )
  expect(first.status).toBe(201)

  const res = await POST(
    '/odata/v4/admin/Placements',
    { tank_ID, location_ID: loc2, fromDate: '2024-02-01', note: 'should fail' },
    { ...axiosAuth, validateStatus: () => true }
  )

  expect(res.status).toBe(400)
  expect(String(res.data?.error?.message || '')).toMatch(/already has a current placement/i)
})

test('overlapping placement ranges are blocked', async () => {
  const tank_ID = await createTank()
  const loc1 = await createLocation('HALL')
  const loc2 = await createLocation('YARD')

  // historical range
  const a = await POST(
    '/odata/v4/admin/Placements',
    { tank_ID, location_ID: loc1, fromDate: '2024-03-01', toDate: '2024-04-01' },
    axiosAuth
  )
  expect(a.status).toBe(201)

  // overlaps inside [2024-03-01, 2024-04-01)
  const res = await POST(
    '/odata/v4/admin/Placements',
    { tank_ID, location_ID: loc2, fromDate: '2024-03-15', toDate: '2024-03-20' },
    { ...axiosAuth, validateStatus: () => true }
  )

  expect(res.status).toBe(400)
  expect(String(res.data?.error?.message || '')).toMatch(/overlaps/i)
})

test('toDate before fromDate is blocked', async () => {
  const tank_ID = await createTank()
  const loc = await createLocation('HALL')

  const res = await POST(
    '/odata/v4/admin/Placements',
    {
      tank_ID,
      location_ID: loc,
      fromDate: '2024-06-10',
      toDate: '2024-06-01',
      note: 'bad dates'
    },
    { ...axiosAuth, validateStatus: () => true }
  )

  expect(res.status).toBe(400)
  expect(String(res.data?.error?.message || '')).toMatch(/toDate must be/i)
})

test('CREATE rejects non-existing location and non-existing exhibit (when provided)', async () => {
  const tank_ID = await createTank()
  const loc = await createLocation('HALL')

  const badLoc = await POST(
    '/odata/v4/admin/Placements',
    { tank_ID, location_ID: 99999999, fromDate: '2024-01-01' },
    { ...axiosAuth, validateStatus: () => true }
  )
  expect(badLoc.status).toBe(404)
  expect(String(badLoc.data?.error?.message || '')).toMatch(/Location/i)

  const exID = await createExhibitIfExposed()
  if (exID != null) {
    const badEx = await POST(
      '/odata/v4/admin/Placements',
      { tank_ID, location_ID: loc, exhibit_ID: 99999999, fromDate: '2024-01-01' },
      { ...axiosAuth, validateStatus: () => true }
    )
    expect(badEx.status).toBe(404)
    expect(String(badEx.data?.error?.message || '')).toMatch(/Exhibit/i)
  }
})

test('UPDATE validates and blocks overlap', async () => {
  const tank_ID = await createTank()
  const loc1 = await createLocation('HALL')
  const loc2 = await createLocation('YARD')

  const p1 = await POST(
    '/odata/v4/admin/Placements',
    { tank_ID, location_ID: loc1, fromDate: '2024-01-01', toDate: '2024-02-01' },
    axiosAuth
  )
  expect(p1.status).toBe(201)

  const p2 = await POST(
    '/odata/v4/admin/Placements',
    { tank_ID, location_ID: loc2, fromDate: '2024-03-01', toDate: '2024-04-01' },
    axiosAuth
  )
  expect(p2.status).toBe(201)

  // try to move p2 into overlap with p1 by changing fromDate
  const upd = await PATCH(
    `/odata/v4/admin/Placements(${p2.data.ID})`,
    { fromDate: '2024-01-15' },
    { ...axiosAuth, validateStatus: () => true }
  )

  expect(upd.status).toBe(400)
  expect(String(upd.data?.error?.message || '')).toMatch(/overlaps/i)
})
