using { managed } from '@sap/cds/common';

namespace tankmuseum;

/**
 * Basic operational state of a tank
 */
type TankStatus : String enum {
  IN_STORAGE;
  ON_DISPLAY;
  UNDER_RESTORATION;
};

/**
 * Physical location types
 */
type LocationKind : String enum {
  HALL;
  YARD;
  WORKSHOP;
  STORAGE;
  OFFSITE;
};

/**
 * Core asset: one row per tank
 */
entity Tanks : managed {
  key ID        : Integer;

  accessionNo   : String(50) @assert.unique;
  name          : String(111);
  designation   : String(111);
  country       : String(60);
  manufacturer  : String(80);

  status        : TankStatus default 'IN_STORAGE';
  notes         : String(1111);
};

/**
 * Physical locations, hierarchically organized
 */
entity Locations : managed {
  key ID        : Integer;

  name          : String(120) @assert.unique;
  kind          : LocationKind;
  description   : String(500);

  parent        : Association to Locations;
  children      : Composition of many Locations
                   on children.parent = $self;
};

/**
 * Exhibitions (optional but realistic for a museum)
 */
entity Exhibits : managed {
  key ID        : Integer;

  title         : String(160);
  theme         : String(200);
  startDate     : Date;
  endDate       : Date;

  location      : Association to Locations;
};

/**
 * Movement / placement history of tanks
 * toDate = null means current placement
 */
entity Placements : managed {
  key ID        : Integer;

  tank          : Association to Tanks not null;
  location      : Association to Locations not null;
  exhibit       : Association to Exhibits;

  fromDate      : Date not null;
  toDate        : Date;

  note          : String(500);
};

/* -------------------------------------------------------------------------- */
/* Full backend additions: people, partners, loans, maintenance, parts, docs   */
/* -------------------------------------------------------------------------- */

type StaffRole : String enum {
  CURATOR;
  MECHANIC;
  GUIDE;
  SECURITY;
  ADMIN;
  VOLUNTEER;
};

entity Staff : managed {
  key ID        : Integer;

  fullName      : String(160) @mandatory;
  role          : StaffRole;
  email         : String(254);
  phone         : String(40);
};

type PartnerType : String enum {
  MUSEUM;
  PRIVATE;
  GOVERNMENT;
  COMPANY;
};

entity Partners : managed {
  key ID        : Integer;

  name          : String(200) @mandatory @assert.unique;
  type          : PartnerType;
  contactEmail  : String(254);
  phone         : String(40);
  address       : String(300);
};

type LoanDirection : String enum { INCOMING; OUTGOING; };

type LoanStatus : String enum {
  PLANNED;
  ACTIVE;
  CLOSED;
  CANCELLED;
};

entity Loans : managed {
  key ID        : Integer;

  tank          : Association to Tanks not null;
  partner       : Association to Partners not null;

  direction     : LoanDirection not null;
  status        : LoanStatus default 'PLANNED';

  startDate     : Date not null;
  endDate       : Date;

  agreementRef  : String(120);
  insuranceValue: Decimal(12,2);
  conditions    : String(1111);
};

type WorkPriority : String enum { LOW; MEDIUM; HIGH; CRITICAL; };

type WorkType : String enum { INSPECTION; PREVENTIVE; REPAIR; RESTORATION; };

type WorkStatus : String enum { OPEN; IN_PROGRESS; BLOCKED; DONE; CANCELLED; };

entity WorkOrders : managed {
  key ID        : Integer;

  tank          : Association to Tanks not null;

  priority      : WorkPriority default 'MEDIUM';
  type          : WorkType not null;
  status        : WorkStatus default 'OPEN';

  summary       : String(300) @mandatory;
  details       : String(1111);

  openedBy      : Association to Staff;
  assignedTo    : Association to Staff;

  dueDate       : Date;
};

entity WorkLogs : managed {
  key ID        : Integer;

  workOrder     : Association to WorkOrders not null;
  performedBy   : Association to Staff;

  performedAt   : Timestamp;
  hoursSpent    : Decimal(6,2) default 0;
  costParts     : Decimal(12,2) default 0;
  costLabor     : Decimal(12,2) default 0;

  notes         : String(1111);
};

entity Parts : managed {
  key ID        : Integer;

  partNo        : String(80) @mandatory @assert.unique;
  name          : String(160) @mandatory;
  category      : String(80);

  unitCost      : Decimal(12,2);
  stockQty      : Integer default 0;
};

entity WorkOrderParts : managed {
  key ID        : Integer;

  workOrder     : Association to WorkOrders not null;
  part          : Association to Parts not null;

  qtyUsed       : Integer default 1;
  unitCostAtUse : Decimal(12,2);
};

type AcquisitionMethod : String enum { DONATION; PURCHASE; TRANSFER; RECOVERY; OTHER; };

entity Acquisitions : managed {
  key ID        : Integer;

  tank          : Association to Tanks not null;
  method        : AcquisitionMethod not null;

  acquisitionDate : Date;
  sourcePartner : Association to Partners;

  reference     : String(120);
  value         : Decimal(12,2);
  notes         : String(1111);
};

type MediaType : String enum { PHOTO; VIDEO; PDF; AUDIO; OTHER; };

entity MediaAssets : managed {
  key ID        : Integer;

  type          : MediaType default 'PHOTO';
  uri           : String(500) @mandatory;
  caption       : String(300);

  tank          : Association to Tanks;
  loan          : Association to Loans;
  workOrder     : Association to WorkOrders;
};
