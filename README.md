# MLD Logistics

Desktop application for logistics, warehouse, inventory, remittance, and accounting management built with **Tauri v2**, **React**, **TypeScript**, **Tailwind CSS**, **Drizzle ORM / Kit**, and **SQLite (`rusqlite`)**.

## Prerequisites

- [Node.js](https://nodejs.org/) (v20+)
- [Rust toolchain](https://rustup.rs/) (`rustc` & `cargo`)

## Database Schema & Migrations (Drizzle)

The SQLite schema is managed via Drizzle in `src/db/schema.ts` and `drizzle.config.ts`:

```bash
# Generate a new SQL migration in ./drizzle after editing src/db/schema.ts
npm run db:generate

#Generate a custom SQL migration (e.g. triggers or views)
npx drizzle-kit generate --custom --name <migration_name>

# Inspect the local database in Drizzle Studio
npm run db:studio
```

During `cargo build` / `tauri dev` / `tauri build`, `src-tauri/build.rs` automatically embeds all migrations listed in `drizzle/meta/_journal.json`, and `src-tauri/src/db.rs` applies any pending migrations on startup while tracking state in `__drizzle_migrations`.

## Development

```bash
npm install
npm run tauri:dev
```

## Build

```bash
npm run tauri:build
```
