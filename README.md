# Surplus Run

Donors post surplus food with its safe-until time; Surplus Run matches each lot to charities that can legally and practically accept it, routes a volunteer van through pickups and drop-offs inside every time window, and records meal receipts.

![Screenshot](apps/surplus-run/docs/screenshot.png)


## This repository

```text
apps/surplus-run/   the app: React + Vite frontend, Rayfin data model (rayfin/), tests, demo walkthrough
shared/         shared package (@x10/shared): data store, sign-in runtime, UI kit, charts
tools/          deploy, seed, SQL and secrets-check scripts
```

Quick start (no Fabric tenant needed, runs in demo mode with sample data):

```bash
npm install
npm run dev
```

## The problem and standard

After a community exchange, winter fair, or catering order, edible food is frequently wasted because coordinating donations by phone hits closed doors, missing fridges, unlabelled allergens, and expiring safety windows. Surplus Run enforces the **two-hour unchilled food-safety rule** (120 minutes maximum between pickup and drop-off for chilled food), a **60-minute arrival safety margin** before `safeUntil`, mandatory allergen labelling for prepared and baked goods, and the published **0.54 kg per meal** conversion convention.

## What it looks like

**The lantern route** is a dusk town map in bespoke SVG: donor sites appear as lit windows whose halo radius shrinks live with remaining safe-until time (expired lots show a gutted halo), charities stand as wrought-iron lamp posts whose glow reflects remaining daily capacity and dims when closed, and the active van travels a warm glowing thread through numbered stops. Switch between five lenses (*Time left*, *Category*, *Kilograms*, *Chilled*, *Meals saved*), three perspectives (*Coordinator*, *Donor*, *Driver*), and an accessible **List** table view. Five tools complete the workflow: **Post Surplus**, **Matching Desk**, **Driver's Lantern**, **Charity Roster**, and **Receipts**.

## Prerequisites

- Microsoft Fabric Apps workload enabled in a workspace on a capacity
- Edit permission on the target workspace
- Node.js 20+

## Run locally

```bash
# From the repository root
npm install

# Demo mode (in-memory seeded data + persona switcher on port 5269)
npm run dev --workspace=@x10/surplus-run

# Connected to Microsoft Fabric
npm run dev:fabric --workspace=@x10/surplus-run
```

## Deploy

```bash
cd apps/surplus-run
npx rayfin up --workspace-id <workspace-id>
```

## Seed

```bash
cd apps/surplus-run
npm run seed:fabric -- --admin-email you@org.com
```

To promote another coordinator, update their `Person.isAdmin` flag in the workspace database.

## How it works

### Entities

| Entity | Purpose | Row security |
| --- | --- | --- |
| `Charity` | Partner charity location, hours, fridge/freezer, daily capacity | Authenticated read; coordinator writes enforced in domain |
| `DonorSite` | Donor pickup location and window | Owner `claims.sub.eq(item.ownerSub)` on create/update/delete |
| `Surplus` | Posted food lot, category, kg, safe-until, chill & allergen flags | Owner `claims.sub.eq(item.ownerSub)` on create/update/delete |
| `Run` | Volunteer van run, driver assignment, status, planned km | Driver `claims.sub.eq(item.driverSub)` on update once claimed |
| `RunStop` | Ordered pickup/drop-off stops with ETAs and completion timestamps | Authenticated read; driver/coordinator transitions in domain |

### Rules (`src/domain/config.ts` & `src/domain/rules.ts`)

1. **Feasibility (`feasible`)**: checks category acceptance, fridge availability, remaining capacity, charity open hours, 60-minute safety margin, allergen labels on prepared/baked items, and the 120-minute chilled transit limit.
2. **Matching (`matchSurplus`)**: earliest-deadline-first scoring `meals - km × 1.5` with a local swap improvement pass.
3. **Routing (`planRoute`)**: cheapest insertion at 30 km/h within 120 kg van capacity, enforcing pickup-before-drop-off precedence and all time windows.
4. **Live expiry (`effectiveStatus`)**: posts past `safeUntil` compute as expired without stored drift.
5. **Receipts (`buildDonorReceipts`)**: records kg, meals (`kg ÷ 0.54`), and minutes out of temperature per delivered lot.

## Known limits

- Rayfin's row-security policy DSL enforces owner and claimed-driver checks; coordinator-only actions (charity edits, matching, run creation) and claiming an offered run are enforced in `src/domain/store.ts`.
- Travel times use Euclidean town-grid distances at 30 km/h rather than live road-network traffic.

## Later

- Push notifications for drivers when an urgent lot (< 90 min) is matched.
- Cold-box Bluetooth thermometer ingest on stop completion.

## Gallery

**Title:** 12 Days of Fabric Apps: Day 4.7 – Surplus Run

**Blurb:** Surplus Run turns post-event food rescue into a calm, dusk-lit lantern map built for Microsoft Fabric Apps and AI at Work. Donors post surplus lots with safe-until times; the matching desk checks fridge space, opening hours, allergen labels, and the two-hour chilled rule before routing a volunteer van through pickups and drop-offs. Every halo on the map mirrors live remaining minutes, and every delivered lot issues a meal receipt at 0.54 kg per meal.

**Tags:** `Partner | 12 Days of Fabric Apps`

## License

MIT. See [LICENSE](LICENSE).
