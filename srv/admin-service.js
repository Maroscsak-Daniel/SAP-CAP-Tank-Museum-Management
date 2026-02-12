const cds = require('@sap/cds')

module.exports = class AdminService extends cds.ApplicationService {
  init() {
    const { Books } = this.entities

    // sample code, keep it
    this.before('NEW', Books.drafts, async (req) => {
      if (req.data.ID) return
      const { ID: id1 } = await SELECT.one.from(Books).columns('max(ID) as ID')
      const { ID: id2 } = await SELECT.one.from(Books.drafts).columns('max(ID) as ID')
      req.data.ID = Math.max(id1 || 0, id2 || 0) + 1
    })

    // load TankMuseum modules
    require('./admin/tanks-service')(this)
    require('./admin/placements-service')(this)
    require('./admin/partners-service')(this)
    require('./admin/locations-service')(this)
    // later you add:
    // require('./admin/tanks')(this)
    // require('./admin/locations')(this)
    // require('./admin/loans')(this)

    return super.init()
  }
}
