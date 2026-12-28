# SKASC Navigator
## Run (VS Code PowerShell, Node 22.13+)

    npm.cmd install
    npm.cmd run import
    npm.cmd start

Open http://localhost:3000

## Structure
    data/route1.geojson, route2.geojson   your recorded walks and stops (any route*.geojson is read)
    data/rooms.json      classrooms from the allotment sheet (import_rooms.py rebuilds it)
    public/              page, style, photos
    db.js                SQLite tables: track_points, places
    import.js            GeoJSON to database
    geo.js               distance and turn directions
    server.js            API and QR codes

## How routing works
Each walk becomes a chain of points. Two walks are linked only where their points come within 6 m.
Each stop is matched to its nearest recorded point and the shortest chain wins (Dijkstra). A route can use
more than one walk, in either direction. No other connections are created.
Turns come from the smoothed line: a bend over 35 degrees is a turn. Time assumes 70 m per minute.

## QR codes and phones
Phones only give GPS to https pages. In VS Code open Ports, Forward a Port, 3000, set visibility to Public,
and open the https address. Then open <that address>/api/qr/start (or /api/qr/w1s1 for Admin Block, /api/qr/w2s11 for the Entrance Gate) and print the image.
BASE_URL can be set to force the address inside the QR. The link works only while your server and forwarding run.

## Test
Administrative Block to Library Block shows a route; F Block to Library Block crosses both walks. Any classroom shows "needs to be recorded".

## Multi-floor navigation (J Block)
Floors are read from stop names ("... First Floor"). `data/floors.json` is keyed by GeoJSON file name:
- `stairEntryVertex`: per starting floor, the 0-based index of the route coordinate where the stairs begin.
  `null` = not surveyed (floor 0 falls back to the recorded "Stairs" stop).
- `block`, `stairId` (label only), `rename` (display names).

Adding a block: put the GeoJSON in `data/`, name stops like "A Block Ground Floor Stairs" and "A Block First Floor"
(in climbing order, one continuous walk), add a floors.json entry, then `npm run import`.
The entry also keeps older place IDs stable. The walk must pass within 6 m of an existing ground route to connect.

## Windows PowerShell
    Expand-Archive .\SKASC-Navigator-multifloor.zip -DestinationPath .
    cd .\skasc-nav
    npm.cmd install
    npm.cmd run import
    npm.cmd test
    npm.cmd start

## GitHub
    git add .
    git commit -m "Add J Block multi-floor navigation"
    git push
(For a new repository: git init, git branch -M main, git remote add origin <repo-url>, git push -u origin main.)

## Render
New > Web Service > your repo. If the repo root contains the skasc-nav folder, set Root Directory to skasc-nav.
Build command: `npm install && npm run import`. Start command: `npm start`.
Environment: NODE_VERSION=22.22.0, BASE_URL=https://<your-service>.onrender.com
PORT is supplied by Render. After deploying, print QR codes from /qr.html.

## Voice, language and theme
- Tap Start navigation to begin voice (browsers, especially iOS, need a tap). Tamil needs a Tamil voice installed on the device; otherwise Tamil text is shown.
- GPS advances ground-floor steps. Upper floors use the confirmation button. Camera, GPS and QR scanning need https (or localhost).
- Replace public/img/logo.svg with the official college logo if you have permission to use it.
- To run the ZIP: Expand-Archive .\SKASC-Navigator-voice.zip -DestinationPath . , then the npm commands above.
