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
