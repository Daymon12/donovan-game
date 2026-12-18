# Space Chickens: the spec

What the game **is**, as of 2026-12-06. One line per fact, present tense, no history.
Ideas not built yet wait in `spec.yaml` (the inbox); when one is built, its fact is written here and its entry leaves the inbox.
Numbers live in code (`src/core/rules.js`, each `tuning.js`); this page names them only where they define the game.

---

## 1. The game

- **Space Chickens**, for children 6 to 14. The person playing is always called *the player*.
- Plays in the browser on iPad, phone and PC; installs to the home screen and works offline.
- Landscape only: phones lock sideways where they can; a touch screen held upright shows the whole landscape picture across it, with nothing asking the player to turn it.
- Home is a **space station**. Everything else is a **planet** you fly to in your ship.
- One or two players: the second joins over local wifi (the PC hosts). An online server may come later.
- **Vision:** a universe that gives small, rough games a home. Anyone can make a *galaxy* of planets and present it there.
- **Now:** build the stock game, then the galaxy kit so a friend can build a galaxy, then a friends release.

## 2. Pillars (every part keeps these)

1. **No instructions.** No pop-up text explaining things; you learn by looking and trying. Buttons only where approved (Launch, Land, the Force's choices). A planet may show text as part of its play (Bird Words).
2. **What is in your station is never lost.** Your ship's cargo is at risk only by the rules (the ship explodes, quitting while away), never by a bug.
3. **Works offline** on the iPad home screen.
4. **Tap things to make things happen**, the same way everywhere, on every device. A mouse click is a tap.
5. **Back always works**, from anywhere, and never freezes.
6. **Every planet supports what you bring:** you choose which chickens and things come along, and the planet hands them back.
7. **Room to grow:** new vehicles, animals, rooms, ranks and upgrades slot in as data, without rebuilding what is there.

## 3. Zones: where each thing lives

The code has four layers. Each layer may use only the layers below it.

| Layer | Folder | Holds |
|---|---|---|
| **core** | `src/core/` | engine, save, rules, groups, lists, wallet, sound, network, ui helpers |
| **kit** | `src/kit/` | parts every place builds from: controls, camera, walker, jetpack, the Force, vehicles, people, chickens, zombies |
| **mode** | `src/modes/<place>/` | one folder per place (station, space, farm, orbit). Only that place's rules and its numbers (`tuning.js`) |
| **shell** | `src/main.js`, `src/shell/` | start-up; reaches a place only through its `index.js` |

**One owner file per job** (nobody else may do it):

| Job | Owner |
|---|---|
| Saving | `core/save.js` |
| Engine and render loop | `core/engine.js` |
| Making a scene | `core/scene.js` |
| Screen size | `core/stage.js` |
| Sound | `core/sound.js` |
| Touch and mouse input | `kit/controls/` |
| Network | `core/net.js` |
| On-screen text and buttons | `core/ui.js` (and approved places) |
| Lists of items, vehicles, skins, rooms | `core/lists.js` |
| Universe rules (numbers) | `core/rules.js` |
| Asset groups | `core/groups.js` |

- One place never uses another place's code; anything two places share moves down to kit.
- A mechanic (walking, jetpack, collision, the Force, touch glow) is built once in kit and works the same everywhere; a place only says what is solid, what can be lifted and where things land.

## 4. Universe rules

| Rule | Value |
|---|---|
| Saving | only at home, automatically |
| Ship explodes | everything in its slots is lost, chickens too |
| Die on a planet | you lose nothing |
| Quit while away | that trip's gains are thrown away |
| Trip record | gains and losses away from home go in a trip record, written into the save only on return |
| Currency | one currency (stars) and one set of owned things across every place; new save starts with 30 stars |
| Inventory | one system: the ship, the station's storages, crates and the trailer are containers with slot counts from data |
| Station members | a station keeps a members list; only members can act in it |

## 5. Assets and their groups

Every kind of asset belongs to exactly one **group**. A group may sit inside a parent group and gets all its parent's
**standards** (things every member can do). Adding a standard to a group gives it to every member at once. Changing a
group is always said to the owner first.

| Group | Parent | Standards | Members |
|---|---|---|---|
| building | — | lift, rotate, built only on dirt, can be damaged | pen, changing room, co-op dock, storage, school, military |
| workshop | building | + has a workbench | dock frame (scaffold), barn |
| vehicle | — | lift, rotate, has a parking space everywhere, slides along what it hits, boosts | ship, jeep, tractor, trailer, cruiser |
| ship weapon | — | shoots by itself in range, or what is tapped | turret |
| item | — | goes into a storage | log, rock, seed bag, hay |
| crop | — | planted on dirt, watered, grows, cut when ripe | chicken hay |
| chicken | — | grows up, goes to school, gets a job | chicken |
| enemy | — | has weapons that say what it can reach | (through zombie) |
| zombie | enemy | + hit points, flashes when hit, bursts, comes out of the ground or trees, chases, saved where it stands | normal, fast, medium boss, big boss |

**Touchable things with no group yet:** crate, ship slot, trailer box, loose item, held item, cockpit, ramp, ladder,
door, parking pad, workbench, pail, bench tool, blueprint, job choice, backpack ring, ship rings, the
player, space destinations. *(Giving these groups is the next clean-up; see section 12.)*

## 6. Controls

Three gestures, plus pinch: **tap**, **double tap**, **hold** (long press, then drag). Pinch or mouse wheel zooms, and so does one finger dragged up or down in the zoom strip
at the left edge of the screen (up zooms in); a tap or a hold there still taps or holds. A zoom bar in the strip shows how far in the view is: its marker at the top is all the way in, at the bottom all the way out.
The zoom is kept apart on foot, in a land vehicle and in the ship (each starting at its own distance, kept on the device), and the bar's emblem (🧑‍🚀, 🚙, 🚀) says which. In the ship the zoom strip raises and lowers the height it flies at, its marker showing how high the ship really is (at the bottom while it is parked, going down with it as it lands); a tap on the emblem makes the strip zoom instead (the emblem lit), another makes it the height again.
The camera never zooms by itself: it stays where the place starts it until a pinch, the wheel or the zoom strip moves it, between a closest and a farthest view (farther while he flies the ship).
A double tap on something with no double tap is a tap. A tap near a small thing (within reach) counts as on it.
Touching a thing makes it glow.

### On foot
- Military chickens wear a faceted olive helmet with a dark rim and a light badge.
- Cruiser Kid is the only character; nothing stands in for him while his file loads, and a load that fails is tried again. He has swept brown hair, a slate grey jacket, a teal scarf, charcoal cargo shorts,
  grey boots with teal toes, a grey and teal twin-tank jetpack and a wrist scanner strapped to his left forearm, with two small screens; the
  scanner's beam comes out of the blue laser at its front. On arrival he faces the camera and waves once,
  yielding immediately to movement or actions.
- The kid moves with his Mixamo locomotion pack: a light push on the left stick walks him, a strong one runs him, and the walk blends smoothly into the run with their steps kept in time. He can face one way and go another: while the laser or the Force turns him, he strafes left or right or goes backward, and blends between them on a diagonal.
- His feet never skate: his steps go as fast as the ground he covers. From standing he builds up to his run in a little over a quarter of a second, through a walk, eases to a stop when let go, and swings round instead of snapping; going sideways or backward while he aims, he is a quarter slower.
- Aiming (the laser, the Force or his wrist gun) he takes the owner's own aiming pose: his left forearm out in front along the aim with the device on it, his right hand under it, his chest and head turned to the aim and his eyes narrowed; he eases into it and back out, whatever his legs are doing, standing, strafing or in the air.
- Turned on the spot, he steps round, quickly for a quick turn. On the jetpack he stands upright with his legs still, going up, hovering, sputtering and coming down: no jump, kick or falling animation; landing, he eases straight into standing or running.
- Left standing, he breathes, shifts his weight and looks left and right, from the start each time he stops; with his hands full, sitting or in the air he only stands. He blinks all the time, whatever he is doing, and his normal face has easy, only slightly lowered eyelids, a little white showing above the blue. Ordinary controls keep their carry, point and flight poses.
- The player's jetpack fires two blue flames, one under each of its two tanks, each angled a little back, away from his body; they flicker, sputter and switch off together.
- When the scanner locks onto anything, a hologram panel opens at the right of the screen, in words: HOLOGRAM along its top, a window
  with a live view of the thing, still, showing the way it faces (it never spins by itself; drag it to turn the view by hand), DRAG TO ROTATE, its name and framed rows of facts. A chicken
  shows its rank (stars), job, school and age; a zombie its health bar and danger; anything else (the jeep, the ship, a crate) its
  type and what it can do. Zombies can be locked to look at, never lifted. The window shows the thing alone on a plain dark-blue
  hologram backdrop. It opens small, with no model: just the thing's name along its top and the buttons that can be used now (the X or check, rotate left and right, EXIT and CAPSULIZE); a tap on it grows it to the full panel, with the model, SUCCESS after a scan and the facts, and another tap shrinks it back. The X at its top right closes it; when the Force drops or lets go of the thing it shows, whatever it is, it closes by itself (a thing only looked at, like a zombie, stays until the X); a new lock shows the new thing.
- While the Force holds an object, the scanner lens pulses cyan and a thin blue beam connects it to a blue marker on the object; it fades on release.
- With empty hands the wrist scanner is equipped by default: press the right thumbstick and aim while moving; a visible target of a known kind held in aim for 750 ms locks it, and the same finger then holds it remotely: it follows the finger's slide anywhere on the screen, 1:1 and at once, with no top speed, stops when the finger stops; a finger held at the screen's edge keeps pushing it that way like a thumbstick, faster nearer the edge; when the finger lifts it floats where it is until the panel's check sets it down. A new touch on the right stick while it floats grips it the same way; a quick still tap turns it. The laser tip immediately becomes thicker and brighter on a lockable object; its ring tightens during lock-on. Moving off the target clears the thick tip and resets the lock; releasing before lock cancels. Arrow keys aim on a keyboard.
- The Force lifts only kinds the scanner knows. A new save knows crates (the ship's cargo slots and loose crates) and the pen; scanning one thing teaches its whole kind, kept in the save. A box of chickens counts as chickens, the pen's pail as the pen; his own backpack tools, blueprints and parking pads need no scan. A long press on an unknown kind shakes it.
- Aiming the scanner at a kind not known yet scans it: the ring starts wide and fills in, and SCANNING shows low in the middle of the screen over a bar that fills. A scan takes 10 seconds for an enemy, 5 for a vehicle and 5 for anything else; looking away pauses it and it carries on where it was. When it is done the whole kind is known and the hologram panel pops up saying SUCCESS; the next lock lifts it.
- A chicken of his (in a pen or walking about), a loose thing on the ground or a crate in a ship slot can be capsulized: the panel showing it offers EXIT and CAPSULIZE (pressed while the Force holds it, it is put back first). Nothing else can be capsulized yet, and a zombie, the boss too, never can.
- A capsule is an upright glowing pill that floats a little and bobs, holding what it was. It lies where the thing was, moves only with the Force (no scan needed), and rides in a ship slot or one of his five backpack rings, which are his person slots; it never goes into a storage, a crate or the trailer. A chicken in a capsule is still someone: lost with the ship, it is lost by name.
- A capsule on the ground, once nothing is touching it: when he runs over it on foot it goes into a free ring of his backpack (with none free it stays), and a long press on that ring lifts it out with the Force; a zombie coming up to it breaks it, and it becomes what it was, where it lay. Vehicles and chickens leave it be. Anything can be scanned, the boss zombie too: scanned, a zombie is looked at in the hologram, never lifted.
| Thing | Tap | Double tap | Hold |
|---|---|---|---|
| Ground | walk there | walk there | walk after the finger; if already moving (or tap then hold), jetpack after the finger |
| The player | holding something: set it down; else open or shut the backpack | — | jetpack |
| Chicken | walk to it (never picks it up) | — | lift with the Force: the only way a chicken moves |
| Crate | open or shut its contents circles | carry it | lift with the Force |
| Loose item | pick up (a tool goes into the backpack) | carry | lift with the Force |
| Ship slot | open or shut, or put in / take out (a slot of chickens shakes: they come out with the Force) | put in / take out | lift with the Force |
| Building | its own action (pen: walk to its gate; changing room: next look; workbench: open) | — | lift with the Force |
| Tree / rock | chop with the axe / break with the pickaxe (from the backpack) | — | — |
| Door | open it (goes to that place) | — | — |
| Ladder | climb to that height | — | upper part: climb fast; lower part: jetpack off |
| Zombie | walk there | — | — |

### Thumbstick and keyboard
- A finger put down in the bottom-left corner (about a third of the width and the bottom third of the height; not the very left edge, which is the back swipe) brings up a stick under it; anywhere else is not the stick's.
- The thumbsticks are small (about 90 pixels across, a knob half that), and full reach is their own edge.
- It steers him like the held finger: a push walks him that way, his speed ramping with the push up to walking speed (no run); it never lights the jetpack (in a vehicle, its full reach boosts it).
- That finger belongs to the stick: the rest of the screen keeps tapping and holding as above, even at the same time.
- On a PC, W A S D walk him and Space holds the jetpack pad.
- Pads at the right edge: the jetpack pad (🔥) lights the jetpack while held (on foot only); the probe pad (📡) and the gun pad (🎯) choose what the right thumbstick does, the chosen one glowing (kept on the device). Probe is the scanner and the Force; gun makes the right thumbstick his blaster: a push aims him that way and he fires glowing rounds, faster and a little bigger than the jeep gun's, that hit the enemies. As he raises his arm to aim the gun, a see-through blaster of blue light, the laser's colour, grows out of his wrist device, and it folds back in as he lowers his arm; the scanner stays the bare device. He fires once his arm is up: each round leaves from the blaster's muzzle with a flash and kicks his arm and chest back.
- Vehicles the same way (the jeep, the tractor, the cruiser, the ship aboard in the station, and the ship in Space): a push steers it at a pace up to its top speed, and the stick's full reach (or Space) boosts it; letting go slows it to a stop. Not on the jeep's gun.
- In the station, on the farm and in Space.
- Where each stick, the zoom strip and each pad answer can be moved and resized behind the controls door; the places above are where they start.
- Behind the controls door each control's box has a round button that steps how see-through it is: solid (●), two thirds (◕), a third (◑), hidden (○), kept on the device. The thumbsticks start hidden (they come up under a finger); set to show, a thumbstick rests in the middle of its box at that level when it can be used, and comes up solid under the finger.

### Vehicles
| Vehicle | Tap | Double tap | Hold |
|---|---|---|---|
| Jeep, on foot | walk to it, get in | — | lift with the Force |
| Jeep, driving | a spot: drive there; the jeep: get out; its back: reverse | boost | switch seats |
| Tractor, on foot | walk to it, get on | — | lift with the Force |
| Tractor, driving | a spot: drive there; its back: reverse | boost | get off |
| Cruiser, on foot | walk round to its left side, get on | — | lift with the Force |
| Cruiser, riding | a spot: ride there; the bike or him: get off; its back: reverse | boost | — |
| Trailer | hitch it, or put in / take out | while driving the jeep: boost | lift with the Force |
| Ship, at a dock | launch sequence (the back: open or shut the door) | — | lift with the Force |
| Ship, aboard | climb out | — | open the ship's rings (weapons, building, thrusters) |
| Ship, flying | a spot: fly there; an enemy: the turret shoots it | boost | rings |

- Boost: jeep 1.45x for about 3 s, tractor 1.25x, cruiser 1.5x, ship 1.7x for about 5 s, then eases back.
- The person sitting in a vehicle counts as the vehicle.
- The jeep is the owner's Roaster UTV, the same everywhere (the station, chicken planet, the big ship): dark armour with ochre stripes, two seats under a hoop with the wheel on the left, an open deck behind them with its turret on a swivel at the back, floating on four lift pods. Its size comes from him alone: 2.53 times as long as he is tall; the bay, the hold and the parking places are made to fit it.
- The UTV's turret is its gun: at the wheel, in gun mode, the right thumbstick aims and fires it; a long press on the UTV moves him onto the deck at the turret, where a held finger fires it while someone else drives. It never fires by itself; its rounds hit enemies.
- The cruiser is his hover bike: dark blue armour, brown saddle, two cannons that do not fire, amber lights, floating on two glowing blue pads and bobbing a little. It is faster than the jeep and turns wider.
- He gets on it in the owner's animation, about two seconds: from its left he takes the grip, steps up on the peg, swings his leg over and sits, hands on both grips, feet on the pegs. He can drive it from the moment his foot is on the peg (0.7 seconds in) and finishes getting on as it goes. Getting off is the same backward, quicker.
- Turning, the cruiser leans into the turn with him on it, up to 19 degrees in half a second, and he turns and tips his head that way, left and right alike; going straight it stands up again. Speeding up, its front lifts about 7 degrees, a little more on a boost, and settles at a steady speed.
- The cruiser stays at the station: neither the ship nor the trailer carries it.
- While driving or flying, the backpack is shut.

### The Force
- Hold a thing: he stops and points, it floats and follows the finger, and drops where you let go.
- A grid shows green where it can land, red where it cannot. A building or vehicle shows no emblems beside it: letting go of a drag or a push sets it down; a parking pad still has rotate (a quarter turn) and a check mark (set down).
- He can use the Force from the jeep, the tractor or the cruiser while he drives it, on anything but a vehicle: the right stick's scanner works from the seat.
- Whoever sits in the jeep, the tractor, the cruiser or the ship's cockpit is Cruiser Kid, seated.
- The Force never deletes cargo and never deletes a chicken.
- While it holds something, a finger put down in the bottom-right corner (about a quarter of the width and the bottom third of the height) brings up a second stick under it: a push moves the floating thing that way, faster further out, and letting go puts it down where it floats (never pushed, it stays floating). The arrow keys do the same on a PC.
- While it holds something, a quick tap in that bottom-right corner (the finger may slide a little) turns the floating thing a quarter turn (held cargo, a building, a vehicle or a parking pad). Held cargo keeps its orientation when redrawn or set down. R does the same on a PC.
- There is no Force gauge: every player is at the top Force level, where holding costs nothing and the Force never runs out.
- Whatever the Force lifts (a scanner lock or a long press) has the hologram panel open. Letting go of it, of the finger or of a thumbstick, leaves it floating where it was moved; a tap on the floor moves it there. Only the panel's X, which shows as a check (✓) while the Force holds something, sets it down where it floats. Rotate left (⟲) and rotate right (⟳) buttons beside the panel's window turn it.
- Zoomed in, when what the Force holds is far off, the view pulls back far enough to show it and him with room round it; set down, it comes back to the zoom it had.
- Dragging a log or rock over others of the same kind bundles them, up to 15.

## 7. Places

### The space station (home)
- The game opens straight into the big ship in orbit (see below): no title screen. The station is only reached from there by the console for now (`rebuild.places.go('station')`). A first-time player will start the story instead (later).
- You run around it; the small blue ship stands at its dock with its back ramp down.
- A chicken pen (5 chickens at first) where your chickens walk home by themselves.
- A changing room for the player's look; looks are a list.
- A co-op dock for a guest's ship.
- The lab, a room as big as the station beside it on the right, on the same floor, through an open doorway in the station's right wall. At its far end, against its back wall, a gridded area with glass walls round it at ground level that nothing gets through; on top of the glass a catwalk wraps its left, right and front, a deck to look down in from and to walk beneath, with a ladder up on the outside of each side. On the back wall stand the terminal (two screens and a red spawn button on a scanner stand) and two screens for cameras watching the grid; they show nothing yet.
- Parking spaces for the jeep, the trailer, the tractor and the cruiser; a vehicle stays wherever it was left, across trips and reloads.
- Doors on the back wall: one to chicken planet, one to the big ship in orbit, one to update the game and one to the controls.
- The controls door opens the control areas over the game: a red box for the left stick, a green one for the right stick, an orange one for the zoom strip, a blue one for each pad, and the hologram's big square with its small square inside (where and how big it is grown and small). Drag a box by its middle to move it, by a corner to resize it; a double tap puts it back. They are kept on the device. A tap outside the boxes, or Back, closes them.
- Things are kept in storages built at the workbench; a few crates can also sit loose on the floor.

### The ship
- The small blue ship is the only small ship in the game: the owner's Roaster Tilt-Jet Shuttle, four jets, its cockpit at the front and its hold at the back with a ramp. He gets in with a tap on it (or walks up the ramp) and comes out down the ramp, driving if he drove in.
- 6 cargo slots (3 a side). The jeep with its hitched trailer (4 boxes, or the tractor) rides in the hold without using a slot.
- Chickens ride 5 to a slot, each still a named chicken; at most 2 rank-5 chickens and 10 others.
- Tapping the ship loads it in one animation: the jeep drives in, the crates pack in behind, he takes his seat, it lifts a little.
- Flying: a long press opens its rings: 6 deck circles (building, thrusters) and 3 weapon sockets (its nose and front jets; the turret starts in the nose).
- From the flying ship he builds with the Force (a dock for now). Nothing on the ship costs anything yet.
- Thrusters: orange (start) or blue (faster).

### Space
- Overhead flight: tap to set a course, hold or drag to steer, tap behind to back up; the same for every ship.
- Over a planet's land the flying ship rises to clear the ground under and just ahead of it, climbing over cliffs and sinking again past them; a cliff face higher than its hull stops it like a wall until it has risen over.
- Launch: tap the cockpit in the overhead view, then the rocket emblem; fades out and continues in space on the same heading.
- Tap a destination (your station, chicken planet) for its details; Land picks a dock pin and you arrive flying near it.
- Arriving at a planet: out of light speed, then you fly in and land on a dock.

### The big ship in orbit
- The biggest ship, dark petrol blue, hangs over a low-poly planet with continents, seas and clouds. With its engines at rest the planet drifts by, only just seen to move; at its top speed it goes round in 200 seconds.
- Flying it: a tap on the captain's chair on the bridge and he walks there (up the ladder if he must) and sits; then the left stick (W A S D) flies it the way it flies the small ship: pushed ahead it speeds up, pushed to a side it swings slowly round that way, let go it eases back to a drift. The ship stays put and the planet, its clouds and the stars turn round it. The view swings round behind the ship and pulls back to show it whole, as on the bike and in the jeep; when he gets up it goes back to where it was. A tap anywhere else gets him up and he goes there. The engines glow brighter the harder it flies. It never goes down to the planet. Its station door opens on it; Back returns.
- The ship is a landing site like the station and the farm, built from the same kit: on board he is the same player with the same walker, thumbsticks, pads (scanner, gun, jet), Force and camera as there, and the ship's decks are its floors. It has no dock and no ground: under and round the ship is only space. The Force lifts things on board as everywhere: what floats rides over the deck, and what is set down (a crate, a vehicle, a chicken) stands on the lower room's floor where it lands. The probe and gun pads give the right stick the scanner or his blaster; the jet pad is gone while he sits in the captain's chair or rides in the small ship. The UTV and the hover bike are parked in the right lower room, the UTV nose out, and drive from there; the tractor, the trailer and the workbench stand where the station puts them (some out on the board) until they get their places on board.
- The player is on board at his own size. A figure of him stands on the bridge in the Blender file at that size (collection 'Scale reference | player at game size'); the owner made the ship 1.555 times bigger round him there, small ship and vehicles too, and the exporter sizes the ship from the figure; starting in the left lower room. He walks with the left thumbstick (W A S D) or to where you tap, round walls and furniture and up or down the ladder by himself, and jets with his pad (Space): the lower rooms, the bridge, the top deck, the helipad up its steps, and the roof. Into the ladder with the stick he climbs; on it, in is up and out is down. Where he can go is read from the Blender model.
- With the projector open a blue strip joins the ship's front to the grid between the nubs, so he walks straight out onto the blue grid and walks on it and on what it shows, his feet on its ground at any size (in every mode of the hand). Off an edge, or when the grid goes away, he falls and is back where he started.
- On foot the site's own camera follows him, always from the same side, as in the station; a drag on the floor walks him after the finger, a pinch (or the zoom strip, or the mouse wheel) comes nearer or goes farther, far enough back to show the whole ship.
- Four round engines at its back with a soft blue glow that breathes, no fire.
- One soft white light stands on the planet: chicken planet's farm. (More places light up later, S578.)
- The small blue ship sits on the helipad on the roof, drawn from its own file (`tools/blender/export-shuttle.py`, `assets/vehicles/shuttle.glb`) 7.72 m across: a little under the size it is designed at in the owner's file (its hold made for the full-size UTV), so that with its back door down it still lies on the helipad. Its back door (the ramp) and canopy are parts that open. A tap on it or on the helipad and he walks over and gets in; it lifts off, turns its nose ahead, and the stick flies it from behind as the big ship flies: pushed ahead it goes on, pushed to a side it swings round that way, the view always behind it (S589). The planet turns under it, and the big ship stays where it was over the ground, left behind. Flown back near the helipad it parks itself; a tap on the helipad parks it from anywhere it can be seen: the world swings back until the big ship is where it was, the small ship settles on its pad, and he gets out beside it.
- Flying over the white light, a card comes up low on the screen with the planet's picture and its name (Chicken Planet); a tap on it takes him down: the small ship lands by itself on the farm's dock (a helipad there instead comes next, S583).
- Launching from the farm brings him back up to the big ship: it is over the farm's white light, he stands beside the small ship on the helipad, the trip is over and the game is saved. The old space view (light speed, the list of places) is not reached from the farm any more; a space layer where the big ship flies between planets comes later (S585).
- A projector: two short nubs slide out from under the ends of its lower rooms when you arrive, and a see-through blue grid (14 by 8 squares of 1.2 metres at first) spreads from their tips. A blue border runs all round it and names its squares: 1, 2, 3 across, A, B, C from the ship outward. The white hand on its front left corner drags it bigger or smaller, a whole square at a time, from 6 by 4 to 20 by 12; it grows to both sides alike and away from the ship, and the view steps back to keep the hand in sight. A tap on the hand locks the land's panning: the hand goes red and a drag on the land no longer slides it (the board still resizes); another tap unlocks it (S593). What is projected grows up out of it; with nothing to show there is the grid alone. A tap on the screen in the left room puts it away or opens it.
- It shows the chicken planet's farm yard, stream and part of its forest, cut out of the owner's Blender map by `tools/blender/cut-farm.py`, always at life size, one to one with him (S590). The mountains are only a faint see-through blue, and lower than they are. It is a still model, not the player's own farm. A drag on it slides it, never past its own edges, and it is always cut off at the square's edge; a pinch over it, or a pinch or drag anywhere else, is the view's. He walks on its ground and climbs its rough steps and cut edges up to 1 m; higher ones stop him.
- The left lower room has an upright screen of things to build and a spot for a model; the right one is where the UTV and the hover bike are parked; the upper right room is the flight bridge; a helipad is on the roof, with the small ship on it, its back door toward the big ship's front (S588). Besides the screen these do nothing yet.
- A long press on the grid's hand turns it purple and sends him down as a hologram: he walks to the middle of the board (no resizing the square meanwhile), and he turns see-through. From then on he walks freely about 10 ft (3 m) round the middle; past that, as he runs (stick, drag or a tap on the land), the land slides under him the other way, his feet on its ground; where there is no more land to slide he walks on. Taps on the ship do nothing meanwhile. A tap or another long press on the hand brings him back solid and turns it white again, the land left as it is; he keeps his full running speed in the middle. Nothing down there knows he is there yet (the rules for what a hologram may do are ideas S546 to S566).
- Ship and planet are made in Blender (`blender/untitled.blend`) and packed for the game by `tools/blender/export-orbit.py`.

### Chicken planet (the farm)
- Land: grass, a dirt yard with a dock, a stream, trees, rocks, and a zombie area cut out of the trees.
- The ground steps in layers: the tan yard lies lowest, a ring of dark brown dirt round it a step up, then a ring of open grass a step higher before the trees; every square shows its layer's side; the player, the jeep, tractor, trailer, chickens and zombies all stand on the steps.
- It lies in a valley: an open meadow in front of the forest, tall striped cliffs on the left, back and right, and a dirt trail from the meadow by the stream up the foot of the left and back cliffs to a flat dirt summit on the back cliff's top. Zombies keep to the forest.
- Whatever you leave there (crates, vehicles, chickens, buildings) stays until you come back. Anyone who lands can take it, and zombies can wreck it.
- **Tools** (in a 5-ring backpack, one each, from the workbench): axe (tree → 2 logs, the square becomes grass), pickaxe (rock → 2 rocks), shovel: the ground is layers, tan at the bottom, then dark brown, then grass; a dirt tip cuts one layer down a stroke (grass → dark brown → tan), never past its own colour; grass and grey are laid on anything, fence tool (fence, gate, double gate).
- **Painting:** hold a colour ring and drag; costs Force.
- **Fences** sit only on a colour edge: wood (1 log), or metal when the fence tool's metal fence is chosen (5 rocks). Gates cost 2 logs (double 4), never next to another gate, open for people, not chickens.
- **Building** only on dirt. The workbench builds a storage (50 logs, holds 10), an empty crate (5 logs) and the barn (50 logs). The barn builds the pen, school and military (20 logs each) and gives seed bags.
- **Crops:** chicken hay, planted by dragging a seed bag over dirt, watered from the pen's pail (or by the stream), grows green then gold, cut with the axe into hay for the pen's trough.
- **Chickens:** the pen has a coop, water and food; hens lay eggs and chicks hatch. A chick let go on the school with the Force learns the gate; a schooled chicken wanders inside fences (it runs off where there is none). A schooled chicken let go on the barn waits at its door and gets a job there: farmer (straw hat: does chores) or military (army hat). A chicken let go on a pen goes in.
- **Zombies:** four types; they live on the planet and travel (unseen in the trees, drawn in the open); they wander, chase the ship, keep to their area until they discover the yard, and hit buildings (a dock has 200 life, a storage 50). Knocked out, they burst and give nothing.

### Chickens (everywhere)
- Every chicken is someone: a name and a rank. It leaves your slots only through a recorded event.
- Chickens have no jetpacks. The player never picks up or carries a chicken: every chicken, any rank, is moved only with the Force (a long press or the scanner's lock) and lands where it is let go: in the pen, the ship, a trailer box, a building, or on the floor. A lifted rank-5 leader's flock chases it.
- A save that still has a chicken in his hands puts it back: the jeep's own to the jeep, any other into the station's pen while it has room, else onto the station floor.
- A rank-5 chicken leads up to five young hens on foot or behind the jeep, and can take the jeep's wheel.
- The jeep's own chicken rides in the seat beside the wheel, never on the gun; only one chicken rides in the jeep, others in the trailer. It follows you if you walk away and hops back in when you return.
- While he drives with the chicken on the gun, a finger in the bottom-right corner brings up a stick that takes the gun over: a push points the turret that way and it fires; letting go hands it back and the chicken shoots by itself again. The arrow keys do the same on a PC.

## 8. Story and planets still to come

In order: Zombie Jeep (5 waves) → Log Road → Mountain Climb → space → chicken planet → your station. After the story,
every planet is open from the station (Bird Words joins the list) and each continues where you left it.

## 9. Galaxies (for creators, later)

- A creator owns a **galaxy folder** and builds planets in it with their own AI agent.
- Think of a WordPress theme: the **stock game is the parent** (updated for everyone, never edited by a creator); a **galaxy is the child** (its own folder, never overwritten by an update).
- A galaxy talks to the stock game only through the galaxy kit, inside a sandbox: it can never read your save or another galaxy.
- The one standard every galaxy meets: your avatar can come in, play, and leave.
- **Shared assets:** a planet's own assets exist only on that planet; once approved they move to the shared assets folder and work everywhere.

## 10. How it is built

- Build order (plan.yaml): station (R6, now) → space and travel (R7) → planet kit (R8) → local co-op (R9) → galaxy kit and example galaxy (R15–R16) → friends release (R17).
- Test first, then fix. Every bug gets a test that would have caught it.
- Files: at most 800 lines, functions at most 60. No hint text, no `console.log`, no HTML strings.
- For building maps in Blender: `rebuild.exportScene()` in the browser console saves the open place as a .glb at real scale (one unit is one metre). The farm saves as `chicken-planet.glb`. Cameras, lights and anything switched off are left out. Things drawn many times (trees, rocks, ground squares, the trail, cliffs) are baked into plain meshes, so any Blender shows them. An asset shelf stands on the farm's meadow in the file: one of every building, vehicle, hen colour and rank, zombie kind, tool and cargo item, each named after its kind.
- Models live in three Blender scenes in `blender/untitled.blend`, all at 1 Blender unit = 1 m with the person 1.65 m tall (60.8 game units, so 1 m is 36.848). "Assets | game size" has him and every asset at exactly the size the game draws it, and every new model is made there; the big ship (with its deck, the projector's board, and all aboard but a UTV or hover bike), the small ship, the UTV and the hover bike are there in their real parts, each under a handle named like `utv | game size`. "World | game size" is the planet (about 900 m across). "Farm | game size" is chicken planet's farm with its land, stream, forest, rocks, fences and crops, and the buildings and vehicles on it. `tools/blender/build-scale-scene.py` builds all three again and prints each size beside the game's; what the game draws by code comes out of the running game with `tools/blender/scale-things.js`. The file's other scenes are the owner's originals.
- Commit only with `tools/ship.cjs`; the checks must pass.

## 11. Open questions for the owner

- Should the game keep its present look, or get a new art style? (Leaning: a clean, stylised look like *Breath of the Wild*, one palette everywhere.)
- Which places does the player play most, and what would they be upset to lose in each?
- How long does the player play at a time, and alone or with others?
- Should every tap action also be a named command, so an AI helper, a test bot or voice could use it later?
- The tractor gets off with a long press, the jeep with a tap: should they match?

## 12. Known tangles to straighten (before more features)

1. Long press means something different on each vehicle (jeep: switch seats, tractor: get off, ship: rings).
2. The tap router (`kit/site/taps.js`) checks hand-written lists of kinds; it should ask group standards.
3. Lifting with the Force is wired building by building, though the groups already say buildings and vehicles lift.
4. The player has no single state (on foot, carrying, driving, aboard, flying, climbing); flags are checked in many files.
5. 20+ touchable kinds have no group.
6. Most edits land in the station's files (`station/index.js`, `tuning.js`, `taps.js`, `lift.js`): the likeliest place for breakage.
