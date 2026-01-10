using {sap.capire.bookshop as my} from '../db/schema';
using {tankmuseum as museum} from '../db/tankmuseum';

service CatalogService {

  /** For displaying lists of Books */
  @readonly
  entity ListOfBooks as
    projection on Books
    excluding {
      descr
    };

  /** For display in details pages */
  @readonly
  entity Books       as
    projection on my.Books {
      *,
      author.name as author
    }
    excluding {
      createdBy,
      modifiedBy
    };

  @requires: 'authenticated-user'
  action submitOrder(book : Books : ID  @mandatory,
                     quantity : Integer @mandatory
  ) returns {
    stock                         : Integer
  };

  event OrderedBook : {
    book     : Books : ID;
    quantity : Integer;
    buyer    : String
  };








  /**----------------------------------------------------------------------------------------------------------- 
  List view of tanks */
  @readonly
  entity ListOfTanks
    as projection on museum.Tanks
    excluding {
      notes,
      createdAt,
      createdBy,
      modifiedAt,
      modifiedBy
    };

  /** Full tank details */
  @readonly
  @cds.redirection.target
  entity TankDetails
    as projection on museum.Tanks;


  /** Current placement of tanks (where they are now) */
  @readonly
  entity CurrentPlacements
    as projection on museum.Placements
    where toDate is null;

  /** Placement history */
  @readonly
  entity PlacementHistory
    as projection on museum.Placements;

  /** Exhibits */
  @readonly
  entity Exhibits
    as projection on museum.Exhibits;

}
