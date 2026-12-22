# Traffics Run v2: real route planning and a full redesign

Date: 2026-12-22. Owner: Nachman Malka (Malka Systems). Reviewer: Jarvis Master.

## Intent
Traffics Run should be a computed system that combines Israel Railways and buses (the Moovit world) into one clear trip, at or above the level of those apps in design, capability and clarity. Today the user types the route by hand and nothing is computed. v2 adds a real route engine on official schedules and a redesign of every screen around it.

Picture of success: a person at a stop, phone in one hand, types where they're going and within a second sees which line to take, where to board, where to change and where to get off, all marked "לפי הלוח".

## Goals
1. Search from → to across bus and train, with up to 2 transfers and short walks between nearby stops.
2. A results list that can be read at a glance, then a trip detail, then an active-trip screen.
3. A redesign at the level of a serious transit product: hierarchy, type, Hebrew RTL, mobile first, accessibility, and new icons.
4. Keep: Firebase sign-in with email verification, and private saved routes per user.

## Non-goals (v1)
- Real-time arrivals (SIRI). This needs the owner to register with the Ministry of Transport. It comes in a later round.
- Street-address search. v1 searches stop and station names, plus "my location" to the nearest stops.
- Fares, payment, maps with tiles, push notifications.

## Anti-goals
- Any time shown that does not come from the official schedule. Every time is marked "לפי הלוח".
- Cheesy or clipart design, or decoration that does not carry information.
- Changing the names מוביט / רכבת / הייבריד / נסיעה פעילה, or removing the Crafted by Malka Systems footer.

## Constraints
- Vercel is the only host. GitHub is the code source. Firebase is used only for Auth and Firestore.
- Data source: the official Ministry of Transport GTFS feed, `gtfs.mot.gov.il/gtfsfiles/israel-public-transportation.zip` (about 155MB, updated nightly; checked 2026-12-22).
- Production (traffics-run.vercel.app) stays unchanged until the owner approves. All work goes to the `redesign` branch and the `traffics-run-redesign` project.

## Approaches considered
- **A. Our own engine on Vercel (chosen by the owner).** A nightly job compresses the GTFS, and a Vercel Function computes routes. It fits the architecture, has no per-search cost and keeps the data under the owner's control. Most work to build.
- B. Google's transit routing. Fastest to reach quality, but paid per use, needs an API key and depends on an outside vendor.
- C. Routing in the browser. Cheapest, but heavy and slow on simple phones. Rejected.

## How it works (decided)
**Data pipeline.** A scheduled GitHub Action runs nightly. It downloads the GTFS, keeps service for today and tomorrow, and writes compact files: a stops index (id, Hebrew name, lat/lon, kind bus/train), routes, and trip patterns with times. Footpaths between stops within 400m are precomputed. The output (1.78MB for 14 days, measured) ships inside the deployment, so no Blob store is needed (changed after the spike).

**Engine.** `/api/plan?from=&to=&time=&mode=` is a Vercel Function running RAPTOR (round-based public transit routing) with at most 2 transfers. `mode` maps to the bottom nav: מוביט = bus only, רכבת = train only, הייבריד = both. It returns up to 5 itineraries ranked by arrival time, then by number of transfers. `/api/stops?q=` returns name search, and `/api/stops?near=lat,lon` returns the nearest stops.

**Screens.**
- **Home (search).** A large "לאן?" field. "From" defaults to my location, or to a typed stop. Saved routes and recent searches appear below.
- **Results.** One card per itinerary: a leg strip (bus or train chips with line numbers), departure and arrival times, total duration, number of transfers, and the "לפי הלוח" marker.
- **Trip detail.** The vertical route line: green for boarding, yellow for a change, blue for getting off. Each stop shows its name, platform or line, and the walk between legs. A "Start trip" button.
- **Active trip (נסיעה פעילה).** One large card for the current step and the next stop, a progress rail, and the עליתי button (red outline when not marked, solid green when marked). Marks are made by the user; nothing is guessed.
- **Saved routes.** A saved itinerary is stored in Firestore under `users/{uid}/routes`, as today.
- **Sign-in and email verification.** Branded full screens, not form defaults.

**Identity.** The approved Drive identity: a route line with three dots (green #43D598, yellow #F6C453, blue #64A4FF) on dark #101B2A, from `icon-master.svg`. The Drive "Logo Concept v2" orange arrow is not used: it reads "TrafficRun" without the s and conflicts with the three-dot brief.

**Icons.** A new custom set on a 24px grid with a 2px stroke and a filled active state, covering bus, train, hybrid, active trip, walk, change, swap, location and saved. It replaces the current thin generic glyphs.

**Typography.** IBM Plex Sans Hebrew, with tabular numbers for times.

## Left to the builder
Exact spacing scale, motion details, file format of the compact data, and the internal code structure.

## Risks
- A full day of Israeli stop_times is large. The function's memory and cold-start time must be measured with a spike before the screens are built on top. The fallback is to split the data by region.
- Stop-name search in Hebrew needs normalization (final letters, geresh, "ת. מרכזית").

## Owner actions
1. Firebase Console: add `traffics-run-redesign.vercel.app` to Authorized domains.
2. Allow workflow files to be pushed (`gh auth refresh -s workflow`), so the schedule refresh can run in GitHub Actions.
3. Connect the production project to the repo's `main` branch in the Vercel dashboard (pending from the previous round).
