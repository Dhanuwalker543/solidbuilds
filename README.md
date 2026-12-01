# SolidBuilds — Premium Application Marketplace

A full-stack application store platform built with **Angular 21** (Standalone Components, Signals, Reactive Forms, Tailwind CSS v4, custom monochromatic glassmorphism & metallic ring motion design) and **ASP.NET Core 10 Web API** (Clean Architecture, Entity Framework Core, SQL Server, JWT Role-Based Auth, ClosedXML Excel & QuestPDF exports).

## Solution Structure

- `AppStore.Domain/` — Core domain entities (`Users`, `Roles`, `UserRoles`, `Applications`, `ApplicationCategories`, `ApplicationVersions`, `ApplicationFiles`, `ApplicationDownloads`, `ApplicationReviews`, `WebsiteVisits`, `UserLoginHistory`, `SupportTickets`, `SupportTicketReplies`, `ApplicationScreenshots`, `CoffeeDonations`, `Notifications`, `AdminActivityLogs`, `PlatformSettings`).
- `AppStore.Application/` — DTOs, standardized `ApiResponse<T>`, `PagedResult<T>`, custom domain exceptions, repository & service contracts.
- `AppStore.Infrastructure/` — EF Core `AppStoreDbContext`, SQL Server migrations, `DbInitializer` (seeded catalog, binary `.zip` packages with SHA-256 checksums, local SVG artwork, and clearly flagged sample vs live telemetry), `ClosedXML` Excel & `QuestPDF` PDF generators, filesystem storage service.
- `AppStore.Api/` — RESTful ASP.NET Core Web API with global exception middleware, JWT Bearer authentication, role-based authorization, Swagger/OpenAPI, and static `/storage` serving.
- `AppStore.Tests/` — xUnit `WebApplicationFactory` integration tests.
- `database/schema.sql` — Full SQL Server DDL script exported from EF Core migrations.
- `appstore-web/` — Angular 21 frontend (`core/`, `shared/`, `layouts/`, `features/storefront/`, `features/account/`, `features/admin/`).

## Prerequisites

- .NET 10 SDK
- SQL Server LocalDB (`(localdb)\MSSQLLocalDB`) or SQL Server instance (configure in `AppStore.Api/appsettings.json`)
- Node.js 22+ & npm

## Running Locally

### 1. Start the ASP.NET Core Web API

```powershell
cd AppStore.Api
dotnet run
```

- API base URL: `http://localhost:5233`
- Swagger UI: `http://localhost:5233/swagger`
- Database `AppStoreDb` is automatically migrated and seeded on first startup.

### 2. Start the Angular Frontend

```powershell
cd appstore-web
npm install
npm start
```

- Storefront URL: `http://localhost:4200` (proxies `/api` and `/storage` to `http://localhost:5233`)

## Default Accounts

- **Administrator (`/admin/login`)**: `admin@appstore.io` / `Admin@12345`
- **Member Storefront (`/login`)**: `alex.mercer@atelier.io` / `User@12345`

## Verification

- Backend tests: `dotnet test AppStore.slnx`
- Frontend build: `cd appstore-web && npx ng build`
- Frontend tests: `cd appstore-web && npx ng test --watch=false`
