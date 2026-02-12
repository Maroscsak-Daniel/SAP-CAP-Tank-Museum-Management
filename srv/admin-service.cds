using {sap.capire.bookshop as my} from '../db/schema';
using {tankmuseum as museum} from '../db/tankmuseum';

service AdminService @(requires: 'admin') {
  // Bookshop sample data, ignore
  entity Books   as projection on my.Books;
  entity Authors as projection on my.Authors;


// ---------------------------------------------------------- //

  // Tankmuseum admin CRUD, starting with the core 3
  entity Tanks as projection on museum.Tanks;
  entity Locations as projection on museum.Locations;
  entity Placements as projection on museum.Placements;
  entity Partners as projection on museum.Partners;

  //Step 2 will add this action, do not implement yet
  action moveTank(
    tank_ID     : Integer,
    location_ID : Integer,
    exhibit_ID  : Integer,
    fromDate    : Date,
    note        : String
  ) returns Placements;

}
