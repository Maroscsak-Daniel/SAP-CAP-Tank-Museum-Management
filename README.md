# Getting Started

Welcome to your new project.

It contains these folders and files, following our recommended project layout:

File or Folder | Purpose
---------|----------
`app/` | content for UI frontends goes here
`db/` | your domain models and data go here
`srv/` | your service models and code go here
`package.json` | project metadata and configuration
`readme.md` | this getting started guide


## Next Steps

- Open a new terminal and run `cds watch`
- (in VS Code simply choose _**Terminal** > Run Task > cds watch_)
- Start adding content, for example, a [db/schema.cds](db/schema.cds).


## Learn More

Learn more at https://cap.cloud.sap/docs/get-started/.


|---------------------------------------------------------------|
Tank Museum Management – Data Model 

The project models the core database layer for a Tank Museum.

Scope:
    - Tank inventory (assets)
    - Physical locations (hierarchical)
    - Exhibitions
    - Time-based placement history (where a tank is / was)

For Jan 12th 2026:
    - The model is intentionally minimal and designed to be extended later (e.g. loans, maintenance).

Data Model Overview:
    - Tanks: master data for each vehicle
    - Locations: physical places (hall, storage, workshop, etc.)
    - Exhibits: curated displays
    - Placements: history of tank movements (toDate = null indicates the current placement)

Service Layer:
    - The CatalogService exposes read-only projections to validate and consume the data model:
        - ListOfTanks
        - TankDetails
        - CurrentPlacements
        - PlacementHistory
        - Exhibits
    Odata service links:
        https://port4004-workspaces-ws-8wg4u.eu10.applicationstudio.cloud.sap/odata/v4/catalog/ListOfTanks
        https://port4004-workspaces-ws-8wg4u.eu10.applicationstudio.cloud.sap/odata/v4/catalog/TankDetails
        https://port4004-workspaces-ws-8wg4u.eu10.applicationstudio.cloud.sap/odata/v4/catalog/CurrentPlacements
        https://port4004-workspaces-ws-8wg4u.eu10.applicationstudio.cloud.sap/odata/v4/catalog/PlacementHistory
        
