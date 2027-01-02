# Space Chickens: the spec

Sections 1 to 7 are what the game **is** now. Sections 8 and 9 are where it is **going**: decided, not built yet. One line per fact, no history.
New ideas are logged in `spec.yaml` (the inbox). When one is built, its fact is written in sections 1 to 7 and it leaves the inbox.
Numbers live in code (`src/core/rules.js`, each `tuning.js`); this page names them only where they define the game.

---

## 1. The game

- **Space Chickens**, for all ages, in a stylised look like Fortnite's, with no gore and nothing sexual. The person playing is always called *the player*.
- Plays in the browser on iPad, phone and PC; installs to the home screen.
- Landscape only: phones lock sideways where they can; a touch screen held upright shows the whole landscape picture across it, with nothing asking the player to turn it.
- Home is the **big ship**, in orbit over a planet. Everywhere else is a **planet** you fly down to in the small ship.
- One or two players: the second joins over local wifi (the PC hosts). An online server may come later.
- **Vision:** a universe that gives small, rough games a home. Anyone can make a *galaxy* of planets and present it there.

## 2. Pillars (every part keeps these)

1. **No instructions.** No pop-up text explaining things; you learn by looking and trying. Buttons only where approved (Launch, Land, the Force's choices, the hologram panel). A planet may show text as part of its play.
2. **What is at home is never lost.** The small ship's cargo is at risk only by the rules, never by a bug.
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
| **mode** | `src/modes/<place>/` | one folder per place (orbit, the big ship; farm; space). Only that place's rules and its numbers (`tuning.js`) |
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
| Inventory | one system: the small ship, storages, crates and the trailer are containers with slot counts from data |
| Members | a home keeps a members list; only members can act in it |

## 5. Assets and their groups

Every kind of asset belongs to exactly one **group**. A group may sit inside a parent group and gets all its parent's
**standards** (things every member can do). Adding a standard to a group gives it to every member at once. Changing a
group is always said to the owner first.

| Group | Parent | Standards | Members |
|---|---|---|---|
| building | — | lift, rotate, built only on dirt, can be damaged | pen, storage, barn, school, military |
| vehicle | — | lift, rotate, has a parking space everywhere, slides along what it hits, boosts | ship, UTV, tractor, trailer, hover bike |
| ship weapon | — | shoots by itself in range, or what is tapped | turret |
| capsule | — | lifted and turned by the Force with no scan, goes into the backpack, opens the board on the pod | capsule |
| item | — | goes into a storage | log, rock, seed bag, hay |
| crop | — | planted on dirt, watered, grows, cut when ripe | chicken hay |
| chicken | — | grows up, goes to school, gets a job | chicken |
| enemy | — | has weapons that say what it can reach | (through zombie) |
| zombie | enemy | + hit points, flashes when hit, bursts, digs itself up out of the ground, chases, saved where it stands | normal, fast, farmer, medium boss, main boss |

**Touchable things with no group yet:** crate, ship slot, trailer box, loose item, held item, cockpit, ramp, ladder,
door, parking pad, pail, seed spot, job choice, backpack ring, ship rings, the
player, space destinations.

## 6. Controls

Three gestures, plus pinch: **tap**, **double tap**, **hold** (long press, then drag). How near the view is, is set in the controller settings only (the controls door, its zoom view panel): a pinch, the mouse wheel and a finger drawn along the edge of the screen never zoom, anywhere.
On foot the **zoom button** takes him up on his jetpack and brings him down again; the jetpack button only flies him, and never takes him into build mode. While he flies off it, until he lands, the view tips a little (about a third of the way to the one from above), as smoothly, but not under a roof nor while the Force holds a thing. The view goes over and back in one smooth motion of about a second, distance, tilt and turn together, starting at the press, and he climbs with no sudden change of speed. Up there he stays about 7 m over the ground, for as long as he likes, and the view is behind him, dipped down. He is always as big on the screen as on the ground, however high he is: only the ground gets farther away. How high he flies is the player's, set in the controller settings (its zoom view panel, under FLYING), from about 4 m to 17 m and kept on the device; the jetpack button held up there takes him higher, till he comes down again. Brought down, he drops like a rock. He is near the bottom of the screen, and in the middle of it, ahead of him (farther the higher he is), the **pointer** grows out and lies on the ground, a ring of light. It keeps one size on the ground, so it looks smaller the higher he is. What he does up there happens at the pointer: digging, laying a fence, and picking up and setting down (**The crosshair**, below). It stops at the edge of the ground, and reaches every corner of the board: he may fly out past an edge as long as his pointer is still on the board. He always faces straight ahead there: the thumbstick slides him forward, back, left and right without turning him, and the view stays straight behind him. Two fingers drawn sideways over the ground, or the mouse with its right button held, turn him and the view together. It is the same whatever he has in hand and while the Force holds a thing. One finger, or the mouse, never turns him: it selects what it runs over (**Picking up**, below), or with something held, or the fence or digging in hand, does nothing. Only while the Force holds a thing does he turn to it. He cannot shoot up there. Down, the view is as it was before he went up. Its emblem is a hammer while he is up, else binoculars or a focus ring by how near the view is; each change clicks and pops the emblem. Under a roof there is no room: he shakes his head and stays down. In a vehicle it is a magnifying glass, and steps through the settings' views; in the ship it is not there. On a phone, where the screen is small, the pause button, the stars and the board's buttons are drawn bigger (up to 1.8 times). A phone's back swipe from a side does not leave the game (it is Back in the game), and a touch screen goes full screen at the first touch.
How near the view is, is kept apart on foot, in a land vehicle and in the small ship (each starting at its own distance; the ship always at it). On foot it is the mid or the close one, as last chosen in the settings, kept on the device and the same in every place. In the small ship one finger drawn up or down in the **height strip** at the left edge of the screen raises and lowers the height it flies at; everywhere else a drag there is a drag as any other.
The camera stays as far off as the settings have it, between a closest and a farthest view (farther while he flies the ship). It moves by itself only to keep things in view: what the Force holds far off, the big ship while he flies it, and the hand of the projector's grid (until he has walked a few steps).
**The view stays in front of walls.** Everywhere, on foot and in a land vehicle: where a wall, a building, a tree or a big screen comes between the view and him, the view comes in front of it, nearer to him, and glides back out when there is room. It is never inside a thing and never looks through one: nothing is cut open or faded. It keeps its direction, so the stick's ways stay. Very near, he is in the middle of the picture, and where there is still no room the view rises and looks down at him. Thin things (a post, a railing) that hide only a little of him change nothing. Seen from far off, on the new ship only, it comes nearer once he has been hidden behind something big for a moment; elsewhere the far view only keeps out of things. In the open it is exactly as set.
**Close behind him** (the near view on foot) it also comes round after him: gently behind the way he runs. He never runs at the screen there: the walking stick turns him no farther than side on. Pushed farther round than that he runs a curve, side on, while the view swings round until it is behind him, and he goes the way the push pointed. That way is kept on the ground, so the stick held back is one half turn and not a circle; the thumb slid a little steers him, and slid farther (about 35 degrees) or let go, the push is read by the view as it is then. The swing speeds up and slows down softly and is never faster than about 120 degrees a second. He never turns round by way of the screen either: from one side to the other he turns with his back to us. It is not so in the far view, which keeps its side, nor in a vehicle, while he aims, or while the Force holds a thing; and going to a tapped spot he may face us for a moment.
**Build mode** is being up on his jetpack (the zoom button), out on the big ship's board and on chicken planet. A tap there on anything the Force can lift lifts it, in place of that thing's own tap. In build mode everything that stands there moves, scanned or not: buildings, storages, vehicles, crates, loose things, chickens and planted squares. On the big ship's board a building or storage is set down on any clear spot of it, grass or dirt. Going into it puts the scanner on the main button. The left wheel's two buttons are the fence and digging (there is no strafe slider in build mode): a tap takes one in hand (lit), another tap puts it away. The ring on the right has rotate, while he holds something that turns, and undo, which then puts it back where it was. With the fence in hand, its kind and a check that puts it away; digging, its layer and its brush; with nothing in the air only undo shows. Undo takes back the last thing done while building: a move or a turn, a fence laid (with what it cost) or ground dug. A thing moved into a box, a storage or a capsule stays there. The floating buttons of the big ship's board are hidden while he is up, so the ground is in view (what the buttons up there will be is not settled); they show each thing standing on it (the bottom row first, more rows stacking up). A box or other container is one button and what is in it is not shown; chickens go by themselves into folders of five. A button held and dragged onto another makes the two a folder, as on a tablet, and onto a folder goes into it; a folder goes into a folder. A tap on a folder picks everything in it, however deep, and opens it in a row above; another tap puts it all back and closes it. A tap on a thing in an open folder picks it or puts it back, and one dragged out of the row goes up a level. A folder shows what is in it and how many (all chickens: a chicken and the number). Folders are kept until the game is left. The first picked is lifted with the Force; the others float beside it, move as it moves and are set down the same way off; one undo puts them all back. A group does not turn. What lives has a round **ring** on the ground, picked or in the air; buildings and all else have squares. In build mode there is no hologram panel at the top right. Zooming out of it gives back what he held before. No tool changes the view by itself; a tap on the board's fence or digging emblem goes into build mode with that tool.
A double tap on something with no double tap is a tap. A tap near a small thing (within reach) counts as on it.
Touching a thing makes it glow.

### On foot
- The kid in the red jacket (the Street Raider) is the only player character; nothing stands in for him while his file loads, and a load that fails is tried again. He has swept brown hair, blue eyes, a red jacket with a white and grey collar, a teal scarf, charcoal cargo shorts, knee and shin guards, dark boots with red toes, a red and grey jetpack with glowing cyan lines, and the scanner device on his bare left forearm, its round front glowing; the scanner's beam comes out of it. On arrival he faces the camera and waves once, yielding immediately to movement or actions.
- The kid moves with his Mixamo locomotion pack: a light push on the left stick walks him, a strong one runs him, and the walk blends smoothly into the run with their steps kept in time. He can face one way and go another: while the laser or the Force turns him, he strafes left or right or goes backward, and blends between them on a diagonal.
- **The dodge:** a dive roll in any direction and straight back onto his feet, in about three quarters of a second and about two and a half times his height far. Only his body turns the way he rolls: what he faces and the view stay. It stops at walls and at edges, starts only from his feet on the floor, and with the stick still held he runs on out of it.
- His feet never skate: his steps go as fast as the ground he covers. From standing he builds up to his run in a little over a quarter of a second, through a walk, eases to a stop when let go, and swings round instead of snapping; going sideways or backward while he aims, he is a quarter slower.
- Aiming the laser or the Force, his left forearm is out in front along the aim with the device on it, his right hand under it, his chest and head turned to the aim. Aiming the gun, he holds the rifle in both hands and its barrel lies along the aim, his eyes narrowed a little either way; standing and walking he steps as one does with a rifle, and he runs as ever. He eases into either pose and back out, whatever his legs are doing, standing, strafing or in the air.
- Turned on the spot, he steps round, quickly for a quick turn. On the jetpack he stands upright with his legs still, going up, hovering, sputtering and coming down: no jump, kick or falling animation; landing, he eases straight into standing or running.
- Left standing, he breathes, shifts his weight and looks left and right, from the start each time he stops; sitting or in the air he only stands. He blinks all the time, whatever he is doing: every few seconds, never evenly, sometimes twice, with eyelids of his own skin colour. Ordinary controls keep their point and flight poses.
- The player's jetpack fires two blue flames, one under each side of the pack, each angled a little back, away from his body; they flicker, sputter and switch off together.

| Thing | Tap | Double tap | Hold |
|---|---|---|---|
| Ground | walk there | walk there | walk after the finger; if already moving (or tap then hold), jetpack after the finger |
| The player | open or shut the backpack | — | jetpack |
| Chicken | walk to it (never picks it up) | — | lift with the Force |
| Crate | open or shut its contents circles | — | lift with the Force |
| Loose item | — (a capsule: into the backpack) | — | lift with the Force |
| Ship slot | open or shut (a slot of chickens shakes: they come out with the Force) | — | lift with the Force |
| Building | its own action (pen: walk to its gate; barn: its seed bags) | — | lift with the Force |
| Tree / rock | walk to it and chop it down / break it (while the Force holds a thing he shakes) | — | — |
| Door | open it (goes to that place) | — | — |
| Ladder | climb to that height | — | upper part: climb fast; lower part: jetpack off |
| Zombie | walk there | — | — |

### Thumbstick and keyboard
- A finger put down in the bottom-left corner (about a third of the width and the bottom third of the height; not the very left edge, which is the back swipe) works the walking stick there; anywhere else is not the stick's. It works on the big ship, on the farm and in Space.
- The thumbsticks reach about 45 pixels from where the finger lands, and full reach is their own edge.
- It steers him like the held finger: a push walks him that way, a light push walking and a strong one running, up to his one top speed (reached at a little over half the stick's reach); it never lights the jetpack (in a vehicle, its full reach boosts it).
- That finger belongs to the stick: the rest of the screen keeps tapping and holding as above, even at the same time.
- On a PC, W A S D walk him, the arrow keys work the main button and Space is the small button.
- **The crosshair (build mode):** with the scanner on the main button and nothing held, it snaps to a thing he can move when the pointer's ring comes close to it: about a box's width from its edge. That thing gets **blue bounds**: a blue frame on the ground just round it, its own size and turned the way it stands, with a low see-through rim. The ring itself stays plain, in the middle of the view. A little farther out than where it snapped it lets go. With more than one that close it is the closest. Closest is from the middle of the view; the way he flies (or turns) counts: a thing ahead counts as closer, one behind as farther. It stays on the one it has until another is clearly closer, and hovering still it does not change. Enemies, empty places and things out of his sight are never picked; what is put away with the board neither. The main button is lit and shows the scanner all the time.
- **Picking up (build mode):** nothing is ever only selected: what is picked is in the air at once. A click of the main button lifts the thing the crosshair is on, and the next sets it down; on nothing he shakes his head. A tap on the screen, quick or slow, lifts the thing under it. **Several:** with the main button held while he flies, everything the ring's middle runs into is selected, with the thing the crosshair was on; each gets blue bounds and keeps them as he flies on, and as the button is let go they are all lifted together. No line is drawn. It starts after a quarter of a second, once he has flown a little; held still it is only a click. A finger, or the mouse, drawn over the ground selects what it runs over in the same way, and he does not turn (two fingers turn him); a second finger lets all go. A pen is run into only at its fence, so chickens inside can be gathered without it. The main button shows how many are selected, and then how many are in the air, in a blue badge. Once set down nothing stays selected, and things are never kept as a group. Everything that stands there goes together: boxes, loose things, storages, buildings, vehicles, chickens, growing hay and capsules. The chickens of a selected pen are not lifted beside it: they go home to it by themselves. A thing in or on something, and a capsule that opens where it is set down, goes alone, by a click.
- **Several in the air:** the nearest to the crosshair is held and the rest float beside it, all keeping their places; a click of the main button sets them all down. Each thing has its squares on the ground. When any of them cannot stand just there (a thing in the way, the board's edge, something it would go into (but a chicken may go into a pen), a vehicle at its own parking space), its squares are red and none are set down. With growing hay among them they all go by whole squares, so each stands on one. A thing alone can go into a storage or onto its parking space. One undo puts them all back.
- **Rotate (build mode, the right ring):** shows while he holds something that turns; it turns all he holds a quarter-turn in the air round the held one, each thing turning too. A chicken or a square of hay alone does not turn.
- What he holds floats over the crosshair and goes with it as he flies. Just picked up it is over where it stood, so two clicks without flying change nothing, and it comes to the middle of the view as he flies.
- While he holds a thing the ring gives way to the squares that thing would take, on the white grid on the ground under it: a vehicle, a building, a crate or a log each its own. They show where it will really stand: near its parking space, a storage or a ship's circle that goes there. They show through whatever stands before them. A square that keeps it from being set down is tinted red; when no one square is to blame, all are. With any red, a click or a tap on it only shakes it, and it goes on floating.
- There is no laser and no marker in build mode, and no line to the crosshair; only a thin beam from his hand to the thing he holds. While he holds a thing, a tap on it sets it down and a tap elsewhere does nothing. In build mode the button is never the blaster, and nothing goes into the backpack by being near him. On the board's land there, neither he (but past an edge, as above) nor what he holds can leave it. On a PC the arrow keys click the main button and R turns what he holds.
- **While the Force holds a thing** (outside build mode) the left thumbstick moves it and he jets along with it, low over the floor, the two at one speed (up to twice his run); his jetpack is on while the stick moves him and off when it is still, and never runs out or cuts out. He stops where his floor does and the thing goes on. A tap on the main button sets it down (or, where it cannot go, puts it back).
- **Only the drawn buttons take a touch** (on both wheels): between and around them, a touch goes to the game behind.
- **The round controls** sit at the bottom right, always on the screen: a big main button, two favourites in a ring round its top, and a small jetpack button at its lower left. The walking stick, in the same blue glass, stays at the bottom left.
- **The top piece of the left wheel** (on foot, not in build mode nor while the Force holds a thing) steers him too, from where the thumb comes down on it: he keeps facing ahead, goes forward and back, and sidesteps left and right, at once. A quick flick of the thumb there, in any direction, from the middle or from a push already made, makes him dodge that way, as it is seen; letting the thumb back to the middle does not. Round the spot where the thumb came down is a dead zone, reaching a little over half as far as from the round thumbstick's middle to its edge: no dodge starts in it, however quick the thumb is, and one begun there goes off as the thumb comes out. The thumbstick itself never dodges.
- **Only the left thumbstick steers.** The **main button** is a plain button, not a thumbstick, and shows what a press does now: the scanner in build mode and while the Force holds a thing, digging or the fence with that tool in hand, else the blaster. In build mode a click selects, and sets down what he holds. Otherwise a tap uses it once, the way he faces; held, he keeps using it, and the left thumbstick still walks and turns him (but not while strafing). A finger sliding on it does nothing. It is dim when there is nothing to use it for.
- Outside build mode the ring has two choices: capsulize and undo.
- The **small button** never changes: held, it is the jetpack; in a vehicle or the flying ship a press boosts. Where neither is of use (the captain's chair) it is not there. Space is the same button on a PC.
- Digging (build mode): no arm out and no beam: he works on the ground at the pointer. A square there, as wide as the brush, shows the colour that will go there. A press of the main button puts it there, and held it goes on doing so wherever he goes. The left thumbstick walks him; he flies up there all the while, up to twice his walk. On a painted board it paints the chosen layer; on other ground each press takes one layer off each square he is over. It works on a capsule's land and on chicken planet, not under a standing tree, a rock or a crop.
- Fence (build mode): a see-through fence stands where the next one will go, all the time it is in hand: on the edge nearest the pointer, up to a square away, where one layer of the ground meets another (grass, brown dirt, tan) or the bare board, but not along the board's outer rim. It stands on the higher side. A click of the main button builds it there, for 1 log. Held while he flies, the fence goes on from there along the same edge the way he flies, round its corners too, as long as the pointer is within two and a half squares of it; one undo takes up all of one hold. With no log it is red, and he shakes. Where there is no such edge near none shows and nothing is built.
- A fence or gate at the pointer (within about half a square, with no free edge nearer) turns golden, and a click takes it down; so does a tap on it on the screen. Its logs come back, and undo puts it back. One just built turns golden only once the pointer has left it.
- Gate (build mode): with the fence in hand the middle button of the right ring is the gate, lit where one can go. A press fills the hole at the pointer: a hole of one edge with a single gate (2 logs), a hole of just two side by side with a double gate (4 logs); in a longer opening a single gate goes on the free edge nearest the pointer. With no hole there, too few logs, or a gate right beside it, he shakes. The fence button on the left puts the fence away.
- The scanner is also the Force. With the blaster in hand the button fires the way he faces: glowing rounds, faster and a little bigger than the UTV gun's, that hit the enemies.
- As he aims the gun, a see-through rifle of blue light, the laser's colour, grows out of the device on his arm into his hands, and it folds away as he lowers it; the scanner stays the bare device. He fires once it is up: each round leaves from the rifle's muzzle with a flash and kicks him back. It turns amber as it heats and red when it is too hot.
- Vehicles the same way (the UTV, the tractor, the hover bike, the small ship): a push steers it at a pace up to its top speed, and the stick's full reach (or Space) boosts it; letting go slows it to a stop. Not on the UTV's gun.

### Vehicles
| Vehicle | Tap | Double tap | Hold |
|---|---|---|---|
| UTV, on foot | walk to it, get in | — | lift with the Force |
| UTV, driving | a spot: drive there; the UTV: get out; its back: reverse | boost | switch seats |
| Tractor, on foot | walk to it, get on | — | lift with the Force |
| Tractor, driving | a spot: drive there; its back: reverse | boost | get off |
| Hover bike, on foot | walk round to its left side, get on | — | lift with the Force |
| Hover bike, riding | a spot: ride there; the bike or him: get off; its back: reverse | boost | — |
| Trailer | hitch or unhitch it (a box: open or shut it) | while driving the UTV: boost | lift with the Force |
| Ship, at a dock | it loads, he gets in and it lifts a little, ready to fly (the back: open or shut the door) | — | lift with the Force |
| Ship, aboard | climb out | — | open the ship's rings (weapons, thrusters) |
| Ship, flying | a spot: fly there; an enemy: the turret shoots it | boost | rings |

- Boost: UTV 1.45x for about 3 s, tractor 1.25x, hover bike 1.5x, ship 1.7x for about 5 s, then eases back.
- The person sitting in a vehicle counts as the vehicle.
- The UTV is the owner's Roaster UTV, the same everywhere (the big ship, chicken planet): dark armour with ochre stripes, two seats under a hoop with the wheel on the left, an open deck behind them with its turret on a swivel at the back, floating on four lift pods. Its size comes from him alone: 2.53 times as long as he is tall; the bay, the hold and the parking places are made to fit it.
- The UTV's turret is its gun: at the wheel, with any tool but the scanner in hand, the main button fires it the way the turret points; a long press on the UTV moves him onto the deck at the turret, where a held finger fires it while someone else drives. Its rounds hit enemies. A military chicken on the gun fires it by itself at the nearest enemy in range; while he drives, the main button in gun mode takes the gun over, and letting go hands it back. No other chicken goes on the gun.
- The hover bike is dark blue armour, brown saddle, two cannons that do not fire, amber lights, floating on two glowing blue pads and bobbing a little. It is faster than the UTV and turns wider.
- He gets on it in the owner's animation, about two seconds: from its left he takes the grip, steps up on the peg, swings his leg over and sits, hands on both grips, feet on the pegs. He can drive it from the moment his foot is on the peg (0.7 seconds in) and finishes getting on as it goes. Getting off is the same backward, quicker.
- Turning, the hover bike leans into the turn with him on it, up to 19 degrees in half a second, and he turns and tips his head that way, left and right alike; going straight it stands up again. Speeding up, its front lifts about 7 degrees, a little more on a boost, and settles at a steady speed.
- The hover bike stays on the big ship: neither the ship nor the trailer carries it.
- While driving or flying, the backpack is shut.

### The Force
- Hold a thing: he stops and points, it floats and follows the finger (from afar, seven tenths as far as the finger slides; he flies after it at up to twice his walk), and stays floating where you let go until the panel's check sets it down.
- A grid shows green where it can land, red where it cannot. A building or vehicle shows no emblems beside it; a parking pad has rotate (a quarter turn) and a check mark (set down).
- He can use the Force from the UTV, the tractor or the hover bike while he drives it, on anything but a vehicle: the main button's scanner works from the seat.
- Whoever sits in the UTV, the tractor, the hover bike or the ship's cockpit is the same kid, seated.
- The Force never deletes cargo and never deletes a chicken.
- While it holds something, outside build mode, it also follows a tap on the floor or a finger that holds the thing itself. The arrow keys move it on a PC.
- The rotate button on the left wheel turns the floating thing a quarter turn (held cargo, a building, a vehicle or a parking pad), and so does R on a PC. Held cargo keeps its orientation when redrawn or set down.
- There is no Force gauge: every player is at the top Force level, where holding costs nothing and the Force never runs out.
- Outside build mode, whatever the Force lifts (a scanner lock or a long press) has the hologram panel open. Letting go of it, of the finger or of a thumbstick, leaves it floating where it was moved; a tap on the floor moves it there. A tap on the main button, the check on the left wheel or the panel's X (a check (✓) while the Force holds something) sets it down where it floats. Rotate left (⟲) and rotate right (⟳) buttons beside the panel's window turn it.
- Zoomed in, when what the Force holds is far off, the view pulls back far enough to show it and him with room round it; set down, it comes back to the zoom it had.
- Dragging a log or rock over others of the same kind bundles them, up to 15.

### The scanner and its hologram panel
- When the scanner locks onto anything, a hologram panel opens at the right of the screen, in words: HOLOGRAM along its top, a window
  with a live view of the thing, still, showing the way it faces (it never spins by itself; drag it to turn the view by hand), DRAG TO ROTATE, its name and framed rows of facts. A chicken
  shows its rank (stars), job, school and age; a zombie its health bar and danger; anything else (the UTV, the ship, a crate) its
  type and what it can do. Zombies, the boss too, can be scanned and locked to look at, never lifted. The window shows the thing alone on a plain dark-blue
  hologram backdrop.
- It opens small, with no model: just the thing's name along its top and the buttons that can be used now (the X or check, rotate left and right, EXIT and CAPSULIZE); a tap on it grows it to the full panel, with the model, SUCCESS after a scan and the facts, and another tap shrinks it back.
- The X at its top right closes it; when the Force drops or lets go of the thing it shows, whatever it is, it closes by itself (a thing only looked at, like a zombie, stays until the X); a new lock shows the new thing.
- Outside build mode, while the Force holds an object, the scanner lens pulses cyan and a thin blue beam connects it to a blue marker on the object; it fades on release.
- Outside build mode the arrow keys aim the scanner on a PC: a target of a known kind in front of him is locked and lifted. It floats where it is until it is set down.
- The laser tip immediately becomes thicker and brighter on a lockable object; its ring tightens during lock-on. Moving off the target clears the thick tip and resets the lock; releasing before lock cancels.
- Outside build mode the Force lifts only kinds the scanner knows. A new save knows crates (the ship's cargo slots and loose crates) and the pen; scanning one thing teaches its whole kind, kept in the save. A box of chickens counts as chickens, the pen's pail as the pen; parking pads need no scan. A long press on an unknown kind shakes it.
- Aiming the scanner at a kind not known yet scans it: the ring starts wide and fills in, and SCANNING shows low in the middle of the screen over a bar that fills.
- A scan takes 10 seconds for an enemy, 5 for a vehicle and 5 for anything else; looking away pauses it and it carries on where it was. When it is done the whole kind is known and the hologram panel pops up saying SUCCESS; the next lock lifts it.

### Capsules
- A chicken of his (in a pen or walking about), a loose thing on the ground or a crate in a ship slot can be capsulized: the panel showing it offers EXIT (closes the panel, as the X does) and CAPSULIZE (pressed while the Force holds it, it is put back first). Nothing else can be capsulized yet, and a zombie, the boss too, never can.
- There is one kind of capsule: a faceted dark blue and teal pill with glowing cyan seams, always upright, floating a little and bobbing, also while the Force holds it. The emblem on its front shows what is in it: a zombie when there are zombies in it, a chicken for a chicken farm, a wheel when most of it is vehicles, a globe when nothing stands out; the game picks it as the capsule comes off the pod.
- A capsule holds one chicken, thing or crate, or all that stood on the board. It lies where it was set down, moves with the Force (no scan needed) or goes into his backpack when he runs over it, and rides in one of his five backpack rings, which are his person slots; it never goes into a storage, a crate or the trailer. One with a single chicken or thing in it also rides in a ship slot; that chicken is still someone: lost with the ship, it is lost by name.
- One that holds a board is never lost: it does not go into the small ship's slots and no zombie breaks it. It opens only on the pod, so on a planet it stays shut.
- A capsule on the ground, once nothing is touching it: when he runs over it on foot it goes into a free ring of his backpack (with none free it stays), and a long press on that ring lifts it out with the Force; a zombie coming up to it breaks it, and it becomes what it was, where it lay. Vehicles and chickens leave it be.

### Moving the controls
- The controls door on the big ship opens this, over the game.
- Where the walking stick, the round controls and the height strip answer can be moved and resized here; the places given above are where they start.
- Each control's box has a round button that steps how see-through it is: solid (●), two thirds (◕), a third (◑), hidden (○), kept on the device. All start solid; a hidden walking stick comes up only under a finger.
- The control areas open over the game: a red box for the left stick, a green one for the round controls, which move together, an orange one for the height strip, and the hologram's big square with its small square inside (where and how big it is grown and small). Drag a box by its middle to move it, by a corner to resize it; a double tap puts it back. They are kept on the device. A tap outside the boxes, or Back, closes them.

## 7. Places

### The big ship (home)
- The game opens straight into it: no title screen.
- The biggest ship, dark petrol blue, hangs over a low-poly planet with continents, seas and clouds. With its engines at rest the planet drifts by, only just seen to move; at its top speed it goes round in 200 seconds.
- Flying it: a tap on the captain's chair on the bridge and he walks there (up the ladder if he must) and sits; then the left stick (W A S D) flies it the way it flies the small ship: pushed ahead it speeds up, pushed to a side it swings slowly round that way, let go it eases back to a drift.
- The ship stays put and the planet, its clouds and the stars turn round it. The view swings round behind the ship and pulls back to show it whole, as on the bike and in the UTV; when he gets up it goes back to where it was. A tap anywhere else gets him up and he goes there.
- The engines glow brighter the harder it flies. It never goes down to the planet.
- The ship is a landing site like the farm, built from the same kit: on board he is the same player with the same walker, thumbsticks, pads (scanner, gun, jet), Force and camera as there, and the ship's decks are its floors.
- It has no dock and no ground: under and round the ship is only space.
- The Force lifts things on board as everywhere: what floats rides over the deck, and what is set down (a crate, a vehicle, a chicken) stands on the lower room's floor where it lands. Nothing is set down out past the ship's floor unless the board is there: it shakes and floats on. A vehicle stays wherever it was left, across trips and reloads.
- The main button works on board as everywhere; the jetpack button is gone while he sits in the captain's chair or rides in the small ship.
- The UTV, the hover bike, the tractor and the trailer are in the **garage capsule**, which stands on the pod in a new game (an older save's vehicles at home go into it too). The UTV and the hover bike also have parking places in the right lower room; the tractor and the trailer have no other place aboard. A vehicle drives on the ship's floor and the board, never off into space.
- A door on the end wall of the right lower room goes to chicken planet: a tap and he walks over, it opens, and the small ship lands him on the farm.
- Another door stands at the back of the left lower room, where he starts, and works the same way: the blue one (🔄) saves the game and loads its newest version.
- For a first look at the **new station** (it is to take the big ship's place; until the owner says so both are there), a teal door (🛰️) stands left of the blue one: a tap and he is on it, and Back brings him home.
- The new station hangs over the planet at its real size, drawn from the owner's Blender file (`tools/blender/export-station.py`, `assets/station/station.bin`), parked: its boards and helipads of light are out, the small ship stands on the helipad of the deck he is on, and the engine is away. In front of each of its two big screens stands the new capsule stand, its orb floating over it; he starts at the top one. The small ship there has a screen set into its roof, its shield (the old roof, in two halves) open down its sides.
- He walks its decks, stairs, cabin and boards with the thumbstick (W A S D, Space with them jets); he walks, dodge rolls or flies off the top deck's edge anywhere along the boards and drops down onto them (the owner, 2027-01-02: "remove the block"), and comes up again by the stairs or his jetpack. Only he does: animals and vehicles stay off the edge. Nobody gets off into space: not round the outside, nor while the boards are away in flight. Standing on the beam pad takes him to the other deck. Everything that moves him, and the view, is just as on the big ship: the same side, distance and zoom settings, and a pinch, the mouse wheel, a drag or a tap on a floor do nothing. The small ship turns see-through while the view is inside it.
- On its four **top boards**, two on each side, he builds as on the big ship's board: land, digging, fences, buildings, storages and crates. Nothing is set down on the deck, over the border or on the line between two boards. Up in build mode he flies over all four. There are **six boards**, and four are out, one in each spot; the two others are put away with everything on them. The left board by the cabin starts with grass, a pen, a barn, a storage and four piles of logs; the others start empty. A spot with no board on it is blank: its grid is dim, he can walk on it, and nothing can be built or set down there. What is built there is kept apart from the big ship's. On the bottom deck he only walks.
- A thick **line** stands shut between the two boards of a side, a low wall of light nobody walks or jets through. A tap on that side's round button on the deck opens it from end to end: the whole blue wall sinks into the floor and the line on the floor goes, so the two boards are one floor, and it rises again with another tap. There are no posts. The button's ring is teal when shut and amber when open, and it stays as he left it. **Shut, the two boards know nothing of each other:** nothing goes through, and nothing on one sees, follows, fetches from, chases or shoots at anything on the other, so zombies and chickens can live side by side in peace (the owner, 2027-01-02: "zero knowledge of the thing next door. so you can farm zombies and chickens next door. and they arent distracted"). Open, they are one space and notice each other; shut again, what was on its way to something next door stops, for it cannot get there. He himself sees over it. Only chickens live on these boards so far (zombies: section 8).
- Beside that button is a round **pause button** for the same side. A tap freezes its two boards: animals stop mid-step, nothing grows, hatches, gets hungry or moves, and the grass stands still. They lie under a thin sheet of ice, the button turns amber with a triangle, and the top screen shows the board under ice with two bars. Another tap and all goes on just where it was; no time is made up. He can build on a frozen board just as on a running one, and what he puts there waits too, so he can set something up and then press play. The line between the two boards stays as it is. A board that is **put away is always frozen**, and one that is **opened**, by the six choices, its power button or a setup, goes on by itself.
- **Coming by the beam** he forms out of light on the other pad, facing the view, which already waits outside the tower's door on the side it was on, and walks out to it by himself till all of him is on the open deck: about a second. The view stands still meanwhile and after. A new push on the stick takes over at once; one still held from before counts for nothing till it is let go or points another way, so he never walks straight back onto the pad. Where something stands before that door he takes the other one.
- Stepping onto the pad in the tower's door beams him to the other deck at once, and the small ship's orb goes there by itself at the same time: on top it sits in a small holder by the helipad's stairs, below in the stand before the garage's screen. The small ship forms out of light on that deck's helipad; he can walk meanwhile.
- The **top big screen** picks the boards. It shows four large squares, one for each spot, as they lie when he stands before it, each with a real view of the board there from straight above, as if by a video camera pointing down, and between them two small ones. The views are made to cost a phone next to nothing: each is a snapshot, taken again only when something changes on the boards; only while the view is up at the screen does a board with chickens or crops on it move, one small picture at a time, each about once a second or less. A paused board, or a screen out of sight, costs nothing. A button at the lower left of each large square shows that board alone over the whole screen, as sharp as the screen can show it and live while something lives on it, with an arrow back and its power button. The grass stands still in all these views, so they never look fuzzy. A board put away keeps its last picture, in the save too; one never seen from above yet is drawn with simple shapes. The six choices, the setups and the small ship's screen show the same views. A tap on a large one shows six equal squares, all the boards, each with its number on its colour; the one in this spot is amber, and one that is out shows where. A tap on one puts it in this spot: if it was in another, that one goes blank, and what was in this spot is put away with everything on it. A tap on the one already there changes nothing and goes back. Each large square has a small **power button** in its corner: it closes that spot, its board put away with everything and everyone on it and the spot blank, and the next tap opens it with the same board again; when that board is in another spot by then, the six choices show. Nothing built is ever deleted by it. The upper small square (four boards and a star) opens his **setups**: six slots and an arrow back. A tap on an empty slot keeps which board is in which spot now, blank ones too; a tap on a kept one puts the boards back that way and returns to the main view; a hold keeps the boards as they are now over it. A setup is never a copy of what is built, so bringing one back undoes nothing. The lower small square (a house and a plus) opens the catalog. The screen is always on.
- **The view goes up to a big screen by itself**, on either deck, only once he stands right before its console, within half a metre of the spot there, and faces it: then it goes all the way in, and the whole screen fills the room the thumb controls leave. A step away and it glides back out, to his own view just as it was. Coming near, walking past or standing beside the console does nothing (the owner, 2027-01-02: "make it tighter. it grabs at me when i dont want it too"); how near is one number (`zoom.step`). The stick always works, and a push keeps its way on the ground while the view turns. While he drags something out of the catalog the view goes back out, so he sees the boards.
- The **catalog** shows its categories as large squares: buildings (barn, pen, school, military building, storage), animals (chicken, chick), fences (wood, metal, gate, double gate), plants (planted hay, seed bag, hay) and supplies (a crate of logs, one of rocks, an empty one, a log, a rock, an egg). A tap on one shows small models of everything in it, six at a time; with more, a quick swipe sideways or a tap on the dots at the left shows the next page. The arrow goes one step back (from a category to the categories, from those to the four boards), the house under it straight to the four boards. Each square has its name under its picture, and the top says where he is: Catalog, or Catalog: Animals. A tap on a model puts it in the next empty favorite circle; with all full the circles flash. No vehicles: they are on the garage's screen.
- **Favorites**: eight circles of light in two rows on the top deck's floor, always out, each with a small model in it; how many is one number (`favorites.count`). He can walk through them. They start empty.
- **Placing by dragging**: held a moment and then dragged, a model comes out of the catalog, or out of its circle, which stays full. Over a board it is at its full size with its squares on the ground, always whole on that board, red where it cannot go; let go there it stands there, at no cost, and undo takes it off. Let go on a circle it takes that circle's place (from another circle the two change places); one from a circle let go on the bare deck empties its circle; anywhere else nothing happens, nor on a blank spot. The view and he stay still meanwhile, and a second finger drops it. A fence or gate goes on the nearest edge between two kinds of ground; planted hay digs its own square; a chicken let go in a pen with room lives there. At most 8 crates and 50 chickens. How a model is grabbed is its own small part (`placing.js`), to be replaced when the owner has said how it goes in the jetpack view.
- **Picking up a favorite in build mode**: the crosshair goes onto a favorite as onto anything on a board, and a click lifts one more of it; its circle stays full. It floats at its full size, its squares show where it would stand, and the turn button turns a building. The next click stands it on a board where it fits, as one step to undo; over an empty circle it moves there; on the bare deck it only shakes. **Each click on a favorite while he holds one adds one more**, the same or another, any mix, up to five in all (one number, `favorites.most`; the owner, 2027-01-02: "the max you can grab is 5 for now"); the number on the main button counts them, and at five another click only shakes and the circles flash. A click over a board sets all the animals he holds down together, a little apart, one step to undo; everything else goes one a click, in the order he took them, and the next one then comes up. What waits floats beside what he holds, small. Undo puts back the last one he took; with one left it lets go of it. Every favorite can be picked up this way. On foot a favorite is not lifted.
- **Picking up a favorite with the capture circle**: held over a chicken or a chick it takes one of it into the mini-capsules, one from each circle for each time the button is held; the circle stays full. Buildings, fences, plants and supplies do not fit in one: they shake. Thrown onto one of the ship's boards, a chicken or a chick (captured from a board or from a circle) stands up where the capsule opens and lives there from then on, with its color and its job. Thrown anywhere else it does as it does everywhere.
- **Moving and removing** there: build mode's own way moves things, and while he holds any in the air a small red **bin** stands beside them: a tap on it takes them off the board, and undo brings them back. A removed pen's chickens stay on the board. Fences come down with the fence tool.
- The bottom deck is the **garage**: its floors of light, and the vehicles on them, are there only while he is down. Its big screen shows the UTV, the hover bike, the tractor and the trailer: a tap beams one into the small ship, or out again to its place, wherever it stood. One at a time; it goes up and down inside the small ship. They are the new station's own, and the old big ship's vehicles are left as they are until the swap. **Driving them:** he gets in, drives, boosts, gets off and hitches the trailer as anywhere else, on both decks: up and down the stairs and out on the boards, but never over an edge, through a wall, under a roof or onto a spot with no board. On the top deck a tap on the one in the small ship, or on the ramp while one is in it, and he walks to it, gets in and it backs out down the ramp by itself onto the deck; driven up to the ramp, nose first, with the hold empty, it drives itself in and he gets out at the ramp's foot (the trailer does not go in hitched: it is beamed). Each stays where he leaves it, also after a reload. A board put away or changed while one stands on it: it is beamed down to its place in the garage; while the big ship flies it is out of sight with the board, and back after. The UTV's own chicken stays with the one on the old ship until the swap.
- A tap on the bunk bed on the bridge and he walks over and changes his look; looks are a list.
- The player is on board at his own size and starts in the left lower room.
- He walks with the left thumbstick (W A S D) or to where you tap, round walls and furniture and up or down the ladder by himself, and jets with his pad (Space): the lower rooms, the bridge, the top deck, the helipad up its steps, and the roof.
- Into the ladder with the stick he climbs; on it, in is up and out is down. Where he can go is read from the Blender model.
- With the projector open a blue strip joins the ship's front to the grid between the nubs, so he walks straight out onto the blue grid and walks on it and on what it shows, his feet on its ground at any size (in every mode of the hand). The edges of the grid and the strip hold him, walking or flying: he cannot fall off. Nor can he go out into space anywhere else: every edge of the ship and the board stops him, on foot, up on his jetpack or in a vehicle, and he slides along it. Up on his jetpack he can leave the board and fly over to the ship, and comes down by himself where there is a roof over him. Up on his jetpack he goes past an edge only while his pointer is on the board; turned away from it out there, he is drawn back in over it. Should he ever come down out in space, he drops and always hits the board, at the spot nearest him (or the ship, if it is in the way). Only when the grid goes away under him is there no board to land on: he falls and is back where he started.
- On foot the site's own camera follows him, always from the same side; a drag on the floor walks him after the finger. Set as far off as it goes, it shows the whole ship.
- Four round engines at its back with a soft blue glow that breathes, no fire.
- One soft white light stands on the planet: chicken planet's farm.
- The small blue ship sits on the helipad on the roof, drawn from its own file (`tools/blender/export-shuttle.py`, `assets/vehicles/shuttle.glb`) 7.72 m across: a little under the size it is designed at in the owner's file (its hold made for the full-size UTV), so that with its back door down it still lies on the helipad.
- Its back door (the ramp) and canopy are parts that open. A tap on it or on the helipad and he walks over and gets in; it lifts off, turns its nose ahead, and the stick flies it from behind as the big ship flies: pushed ahead it goes on, pushed to a side it swings round that way, the view always behind it.
- The planet turns under it, and the big ship stays where it was over the ground, left behind. Flown back near the helipad it parks itself; a tap on the helipad parks it from anywhere it can be seen: the world swings back until the big ship is where it was, the small ship settles on its pad, and he gets out beside it.
- Flying over the white light, a card comes up low on the screen with the planet's picture and its name (Chicken Planet); a tap on it takes him down: the small ship lands by itself on the farm's dock.
- To leave the farm he taps the flying ship's cockpit, then the rocket emblem: the ship folds, speeds ahead and the view fades. That brings him back up to the big ship: it is over the farm's white light, he stands beside the small ship on the helipad, the trip is over and the game is saved.
- A projector: two short nubs slide out from under the ends of its lower rooms when a capsule is on the pod, and a see-through blue grid, **the board** (14 by 8 squares of 1.2 metres at first), spreads from their tips. A blue border runs all round it and names its squares: 1, 2, 3 across, A, B, C from the ship outward.
- The white hand on its front left corner drags it bigger or smaller, a whole square at a time, from 6 by 4 to 20 by 12; it grows to both sides alike and away from the ship, and the view steps back to keep the hand in sight.
- With land on the board, a tap on the hand locks its panning: the hand goes red and a drag on the land no longer slides it (the board still resizes); another tap unlocks it. With no land on it the hand only resizes.
- The **pod**, a low round metal plate with one glowing blue circle and four small readers round its middle, stands on the left lower room's floor in front of the build screen. Let go over it with the Force, a capsule settles above it by itself (no check mark), both light up and the capsule turns once as if switched on, the board opens, and all the capsule holds grows up out of it and stands there at life size. The pod brightens while a capsule is held over it. It takes one capsule, of any contents.
- He starts with a second capsule, the **grass capsule**, beside the pod: its board is covered in grass, four dig squares to each blue square, over dark brown dirt and tan, with two crates of logs on it. He walks, drives, digs and lays fences on it; a tap on it walks him there. Logs and rocks lying on the open board pay for what is built there.
- He also has the **zombie capsule**: bare dark brown dirt, 14 by 8 squares, with 10 zombies on it: 4 normal, 2 farmers, 2 runners, the second boss and the main boss. They are chicken planet's zombies, moved into it. An older save gets it beside the pod.
- The zombies are one mob and the main boss leads it: what he does the others do a moment later, the nearest to him first, the farmers last. The second boss is his right hand and walks beside him, the runners are the scouts and go ahead, the normal ones follow, the farmers trail behind. They never leave the board.
- When the capsule opens they lie asleep; the boss gets up first, then the rest. Their life goes round, always in the same order: he leads them to four places on their land one after another, looking for something to smash. At each he stops and they hang about near him for 8 to 14 seconds (looking about, scratching, sniffing, pacing, turning to each other); at the last he lies down and they all lie down and sleep for 14 to 20 seconds. He waits, looking back, for those who fall far behind, and the second boss gives a slow one a shove, which then runs.
- They cannot see him on the ship or in build mode. When he is on their land, on foot or in a vehicle, one sees him first (mostly a runner), stares, turns to another and that one looks back; then heads turn one after another, the boss raises his arms and slams them down, and 2 seconds after the first saw him they all run at him at full speed and crowd round him. Those asleep start up first. They do not hurt him yet.
- When he is gone they run to where he was last and search there for 11 to 15 seconds, worked up: they sniff the air, look about, pace and turn to each other, the boss in the middle and the runners farther out. Seen again in that time, he is run at straight away. Then the boss turns his back on the spot and goes off to the far side as if nothing had been there, and they follow.
- With the main boss knocked out they stand lost for 5 seconds, then the second boss leads. With both gone each strolls about by itself, but still comes for him, until a boss digs himself up.
- A building near the boss is what they are looking for: they all hit it until it is gone with all it holds (a barn has 200 life, a storage 50), but he comes first. A zombie knocked out by a gun bursts and gives nothing, and another digs itself up out of the ground 20 seconds later, lying down, never close to him, and gets up.
- Zombies are the owner's Blender models, the same everywhere, each at its own size: the main boss is more than twice as tall as he is. They move as people do, from the owner's Mixamo clips fitted to each body: standing about, sniffing the air, a walk, a run and getting up; the bosses have a roar and the second boss a shove. Their feet hold the ground as they walk, and one movement goes softly over into the next.
- Lifted off the pod with the Force, all that is out on the board (vehicles, things, chickens, fences, the land with its holes) goes back into the capsule and the board shuts: with no capsule on the pod there is no board. What was driven into the ship stays there. He cannot lift it off while he sits in a vehicle.
- On the pod again the same things stand where they stood, the board as big as it was; a reload changes nothing. Each thing is in one place only, so none is ever lost or doubled. The board never gets smaller than the vehicles on it, and a chicken on it does not walk off it.
- The chicken planet's farm yard is put away until its orb is built (section 8): the stream, the yard and part of its forest, cut out of the owner's Blender map by `tools/blender/cut-farm.py`, at life size, one to one with him.
- The mountains are only a faint see-through blue, and lower than they are. It is a still model, not the player's own farm.
- A drag on it slides it, never past its own edges, and it is always cut off at the square's edge; a pinch over it does nothing.
- He walks on its ground and climbs its rough steps and cut edges up to 1 m; higher ones stop him.
- The left lower room has an upright screen of things to build and a spot for a model; the right one is where the UTV and the hover bike are parked; the upper right room is the flight bridge; a helipad is on the roof, with the small ship on it, its back door toward the big ship's front. The spot for a model does nothing yet.
- With land on the board, a long press on the grid's hand turns it purple and sends him down as a hologram: he walks to the middle of the board (no resizing the square meanwhile), and he turns see-through.
- From then on he walks freely about 10 ft (3 m) round the middle; past that, as he runs (stick, drag or a tap on the land), the land slides under him the other way, his feet on its ground; where there is no more land to slide he walks on. Taps on the ship do nothing meanwhile.
- A tap or another long press on the hand brings him back solid and turns it white again, the land left as it is; he keeps his full running speed in the middle. Nothing down there knows he is there yet (section 8 says what a hologram will do).

### The small ship
- The small blue ship is the only small ship in the game: the owner's Roaster Tilt-Jet Shuttle, four jets, its cockpit at the front and its hold at the back with a ramp. He gets in with a tap on it (or walks up the ramp) and comes out down the ramp, driving if he drove in.
- 6 cargo slots (3 a side). The UTV rides in the hold with its trailer hitched, without using a slot; the trailer carries its 4 boxes or the tractor, never both.
- Chickens ride 5 to a slot, each still a named chicken. The whole ship, with the UTV and trailer in its hold, takes at most 2 rank-5 chickens and 10 others.
- Tapping the ship loads it in one animation: the UTV drives in, the crates pack in behind, he takes his seat, it lifts a little.
- Flying: a long press opens its rings: 6 deck circles (one opens the thrusters, the rest are empty) and 3 weapon sockets (its nose and front jets; the turret starts in the nose).
- Nothing is built from the ship. Its weapons and thruster colours cost nothing.
- Thrusters: orange (start) or blue (faster).

### Space
- Nothing in play leads here now: it waits for the space layer (section 8).
- Overhead flight: tap to set a course, hold or drag to steer, tap behind to back up; the same for every ship.
- Over a planet's land the flying ship rises to clear the ground under and just ahead of it, climbing over cliffs and sinking again past them; a cliff face higher than its hull stops it like a wall until it has risen over.
- Tap a destination (home, chicken planet) for its details; Land picks a dock pin and you arrive flying near it.
- Arriving at a planet: out of light speed, then you fly in and land on a dock.

### Chicken planet (the farm)
- Land: grass, a dirt yard with a dock, a stream, trees, rocks, and a clearing cut out of the trees.
- The ground steps in layers: the tan yard lies lowest, a ring of dark brown dirt round it a step up, then a ring of open grass a step higher before the trees; every square shows its layer's side; the player, the UTV, tractor, trailer and chickens all stand on the steps.
- A building, storage or crate stands on the highest ground under any part of it, so it never sinks into the grass: over a hole smaller than itself it stays on the rim, and it comes down only when all the ground under it is dug.
- It lies in a valley: an open meadow in front of the forest, tall striped cliffs on the left, back and right, and a dirt trail from the meadow by the stream up the foot of the left and back cliffs to a flat dirt summit on the back cliff's top.
- Whatever you leave there (crates, vehicles, chickens, buildings) stays until you come back. Anyone who lands can take it.
- **No tools:** his hands and the device on his arm are enough from the start; there is no axe, pickaxe, shovel or fence tool to find or keep, and no workbench. His backpack's rings hold only capsules.
- **Chopping and breaking:** a tap on a tree and he chops it into 2 logs, its square becoming grass; a tap on a rock and he breaks it into 2 rocks. While the Force holds a thing he shakes instead.
- **Digging** cuts one layer down a stroke (grass → dark brown → tan), never past the colour chosen (tan or dark brown). Nothing lays grass or grey.
- **Fences** sit only on a colour edge (on the board, also where a layer meets the bare board): wood (1 log) or metal (5 rocks). Gates cost 2 logs (double 4), never next to another gate, open for people, not chickens. He lays wood ones; nothing in play lays metal ones yet.
- **Buildings** stand there from the start: the barn, the pen, the school, the military and a storage (holds 10). They are lifted and turned with the Force and set down only on dirt; one that is wrecked stays wrecked. The pen is about 8.4 m wide and 10 m deep, so each of the 15 chickens it holds has room to walk about. The parking squares for the UTV and the trailer lie on the open dirt to the right of the ship; on an older farm, those he never moved go there too, so the pen has room. A pen in a save from when pens were smaller that no longer fits where it stands moves, once, just far enough to stand clear of its neighbours, of growing hay and, on the board, of the land's edge, its chickens with it; where there is no such spot it stays and can be moved with the Force.
- Nothing is built on the planet itself: building belongs to the big ship's board, which does not build yet. Its costs are set: storage or barn 50 logs, pen, school or military 20, an empty crate 5.
- The barn gives seed bags, free: a tap on it shows a spot for each seed in front of its door, and a long press on one lifts a bag.
- **Crops:** chicken hay, planted by dragging a seed bag over dirt, watered from the pen's pail (or by the stream), grows green then gold, cut with a tap into hay for the pen's trough.
- **Chickens:** the pen has a coop, a nest, water and food; hens lay eggs and chicks hatch. A chick let go on the school with the Force learns the gate; a schooled chicken wanders inside fences (it runs off where there is none). A schooled chicken let go on the barn waits at its door and gets a job there: farmer (straw hat, red neckerchief and blue overalls: does chores) or military (olive helmet, scarf and pack). It is dressed for the job as soon as it has it. A chicken let go on a pen goes in.
- **Zombies:** none live here now; they are in the zombie capsule on the big ship. The clearing in the trees that was theirs is empty.

### Chickens (everywhere)
- Every chicken is someone: a name and a rank. It leaves your slots only through a recorded event.
- Chickens are the owner's Blender models, the same everywhere: a yellow chick that grows bit by bit, a hen, a farmer and a soldier. A hen stands about 0.6 m tall, a chick 0.28 m, beside his 1.65 m; the spot a finger can touch is bigger than the chicken. Grown, each is white, rust, gold or cocoa, and keeps its colour whatever its job. They stand, look about, walk, run and peck; in and round their pen they stroll at about 0.6 m a second (a chick a little slower), with quick steps, each foot lifted and set down in front, a slight waddle and the head held level, a few steps at a time; their feet stay where they are set down, so they never seem to float. Off to eat, drink, lay or do a chore they trot, about 1.5 m a second. They run only after him, to keep up, or away; a scared one runs hopping. Its rank is not seen on the chicken: the hologram panel tells it.
- Chickens have no jetpacks. The player carries no thing in his hands, ever (only his rifle of light): every thing and every chicken, any rank, is moved only with the Force (a long press or the scanner's lock) and lands where it is let go: in the pen, the ship, a trailer box, a building, or on the floor. A lifted rank-5 leader's flock chases it.
- A rank-5 chicken leads up to five young hens on foot or behind the UTV, and can take the UTV's wheel.
- The UTV's own chicken is a military one, so it rides on the gun; when a person takes the gun it moves to the seat beside the wheel. One more chicken can ride in that seat, others in the trailer. It follows you if you walk away and hops back in when you return.
- **From egg to chick:** a grown hen that is fed and has had water sits down in the straw nest beside the coop, one at a time, and an egg lies there when she gets up. After a quarter of a minute it hatches: first it rocks now and then, then a crack runs all round it, then the top falls off and a little yellow chick stands up in the shell, looks about and walks out into the pen. The shell is gone soon after. The chick grows into a hen in a minute. The nest holds 3 eggs. No hen lays while the pen has no room for one more, and eggs wait with hatching until it has; soldiers out on patrol take no room.
- **The farmer:** on the big ship's board a pen with at least 2 grown chickens that have no job gives one farmer by itself. When the trough or the pail is half empty it goes to the barn, round whatever stands in between, and fills both. While eggs lie in the nest it comes to them now and then to turn them; a farmer lays none itself. It takes no chick to school there and leaves the ripe hay to him.
- **The soldiers' squad:** on the big ship's board a pen with 6 or more grown chickens gives one squad by itself: a leader, a fifth bigger, and three followers, all soldiers. The four keep to their squad in the save. A tap on any of them is a tap on the leader, and the scanner's panel says which it is.
- The squad patrols the edge of the land that came out of the capsule. No fence sets the way. They march in single file a little inside the edge, the leader first, evenly apart, all in step and at one steady pace, round what stands or grows there and round holes in the land. At each corner they halt together and the leader looks about. Where they have to come back the same way, they pass beside themselves. Shut in, they turn about and the last goes first.
- The followers walk exactly in the leader's footsteps and never wander off. They go into line one by one as the squad sets out, or run to their place when set down elsewhere, and the others wait for them. When the leader is lifted they wait where they are. On patrol they get neither hungry nor thirsty and lay no eggs.

## 8. Where the game is going (decided, not built yet)

*None of this is in the game. When a line is built, it moves up to sections 1 to 7. Where the owner changed their mind, only the latest word is here.*

### The whole game
- **The loop, in the owner's words (2027-01-01):** "the ui is like your atlas showing everything you have collected. the game has many points. but the saling point is to go to other people planets built for whatever they might be and you can win there metal. Or there special artifact. You have to land figure out the mission and complete it. collecting it into the atlas. The challenges could be a jeep ride over jumps. It could be survive zombies. it could be farm and collect 150 eggs. Or whatever. Everything is physical in the game as well. the thing you get as a reward doesnt become part of your atlas until you bring it back to your home. The ui is where you save. Everywhere else if you get destroyed you loose everthing you bring. so i like the idea that the board you bring is physical. so you have to put the artifact in your backpack or on teh ships capsole. I want the game to not have any invisible layers. everything takes space or is visually seen."
  - So the catalog on the top big screen becomes the **atlas**: only what he has collected and brought home. What he owns is a list of its own, apart from the list of all the game has; until then everything is in the catalog.
  - A board taken to a planet is the board itself, never a copy: its spot at home is blank, and it can be lost there. A board is only ever in one place.
  - A reward is a real thing he carries, in his backpack or the ship's capsule, and it counts once it is home. Destroyed anywhere else, he loses all he brought. (Only closing the game is not that: it opens again where he was.)
- It looks clean, stylised and pretty, not realistic, in the spirit of *Breath of the Wild*. The big ship, space and every planet are drawn in the same style with the same amount of detail; each planet has its own mood: its own colours, light and weather. Things still drawn by code (the barn, the pen) become the owner's own Blender models over time.
- **The goal is to explore and unlock:** he finds things, scans them and researches them, and that opens new places and new abilities.
- **The point of the game** is to explore, survive and build. Building is how he survives and reaches his goals: without fences and recruited chickens he cannot hold off the zombie invasion, however well he shoots.
- He can research and further any species: for now chickens and zombies, either or both, his choice; more to discover comes later. The chickens are the underdog, so a hero will naturally save them, but nothing makes him.
- The planet itself shows how it is going: seen from the ship, green spreads where he holds the zombies back, black patches show where they win, and white lights show the places he has opened. There is no score.
- The game saves all the time, on a planet too: closed in the middle of a trip, it opens again where he stood, with everything he had.
- Upgrades, for vehicles, the small ship and the board, are opened by research and paid for with logs and rocks.
- Saves are cleared once, when capsules replace crates and storages. After that no update ever loses anything.
- There is no money: logs and rocks, the only materials for now, pay for building (more kinds come later; a price not set yet gets a starting one when the thing is built, and the owner tunes it), and scanning and research open new things. Stars leave the game.
- It leans on exploring: the way the land lies is part of the fun, not a flat floor behind the action.
- Controls do what you expect without learning much.
- The first goal is a friends release: about five close friends play it and help find its limits. They get a private web link, opened on an iPad, phone or computer and added to the home screen. From that link they can also play together on the same wifi: one hosts, the others join.

### The new station
- It becomes the home and takes the old big ship's place once everything on it works; until then the teal door is the way in.
- What is built first, in this order: parked and flying (the cockpit); the small ship, its screen and shield, and flying it from there; driving the garage's vehicles; then the swap.
- The top big screen controls what is on the boards, the bottom one the garage. Capsule layouts are designed only there and on the small ship.
- The garage's screen stays plain as it is until the owner describes its own, one of a kind (2027-01-02).
- **The garage** is the bottom deck: there he picks which vehicle is in the small ship. Its floors of light are on only while he is down there; the top boards stay on.
- **The small ship's orb:** the small ship stands on the helipad of the deck its orb is on. Going through the tower's door is all he does: it beams him to the other deck and at the same time the orb goes there by itself, and the small ship leaves the one helipad and forms on the other. He never walks to the orb or picks it up, and never waits for it: he can walk as soon as he arrives. On top the orb sits in a small holder of its own by the helipad's stairs, below on the stand in front of the garage's screen.
- **Zombies on the boards:** they can be put on a board like all else, and live by the pause and the wall as the rest does. Before the wall between two boards is first opened, they know nothing of what is next door. Once it has been open with both there, they remember it, and that is kept with the boards: with the wall up again they gather at it, smell the chickens and keep trying to get through. They cannot break out; the story may use that one day. The owner (2027-01-02): "oh they remember after that intial opening. The zombies are always trying to get out. and they can smell the chickens and the walls barely hold them in. Zombies arent really a good thing to collect. I feel for now they shouldnt be able to break out, but i feel like the story could have it in it."
- **Chickens that know of the zombies next door** build on the far side of their board and arm the side closer to the wall, by themselves. The owner: "The chickens will build on the other side, and will militarize the side closer. So the ai needs to be interactive that will be fun to program."
- **The cabin's camera:** when he walks into the cabin the view cuts to a fixed camera high at its back, looking forward over him to the controls and the windows, and turning only a little where he would be out of the picture; when he walks out it cuts back. It does not flip while he stands in a doorway. The stick goes the ways this view shows; one held while it changes keeps its way till let go. Flying starts from there.
- **Parked and flying:** he goes into the cabin by either side door or from the tower, and a tap on the **dash** starts the ship (the owner, 2027-01-02: "make it so i have to press the dash to start the ship. instead of just going into the room"): from anywhere in the cabin he then walks up to the controls and sits down. A power sign glows softly over the dash while he is in there, and a tap on it is the same. Only walking about in the cabin starts nothing. Its power then goes from the lights to the engine: the boards and all on them, the top helipad with the small ship and what is in it, and his favourites' circles go away, and the engine forms out of light where its beams hold it. The view swings round behind the ship to show it whole, and the thumbstick flies it just as it flew the old big ship: pushed ahead it speeds up, pushed to a side it swings slowly round, let go it eases to a drift. The engine glows brighter the harder it flies. A tap on the ship and he gets out by the door he came in: the engine goes, and all is back as it was, paused boards still paused. In the air the boards are frozen, as all that is put away. Parked, the planet only just drifts by. He does not sit down while he holds something up with the Force or is up in build mode. Left while flying, the ship is parked when he comes back.
- **The small ship flies** from the helipad of either deck. A tap on it or its helipad and he walks to its ramp and gets in, or he walks up the ramp himself. It lifts off, its ramp and canopy shut, and flies away over the back of the big ship, seen from behind, the thumbstick flying it as it does the big one; the vehicle in it goes along. The big ship stays over the ground where it was, its boards out and going on. Flown back near the helipad, or with a tap on the big ship, it parks by itself and he gets out at the ramp. It does not land on a planet from here yet: until the swap the way down is the old big ship's.
- **Moving things from the view from above** (an idea, not decided; the owner, 2027-01-02): "what i am going to do in the future as well is you can move stuff from this ui. Not sure if it will pan out though. and it might just get someone using the ui only."
- **The cockpit's own screen** (later; the owner, 2027-01-02): "in the future i want to make it so when he walks into the cabin he will automatically walk up to the screen like this thats inside. remove the chair that is currently there and make it like a stand up controls. there will be cameras in there of different spots of the ship. with the main one big and that view that its already in when you go into there to drive. clicking that camera will expand it. the others will be other pov. This is in the future not built yet but the other cameras will be the 4 turrents of the ship. The game will have a level where you have to protect your ship. something on that lines."
  - Read so, not yet confirmed: a stand-up console and a wall screen like the top big screen in place of the chair; walking in takes him to it and the view goes up to it. One large picture, the flying view of today, and four small ones, one from each turret; a tap on one makes it large, and the large one is how he flies. The ship has no turrets yet. In a level to come he defends the ship, going from turret to turret.
- **Its roof:** the shield's two halves close over its screen as it lifts off and open when it has landed. The screen shows and does just what the top big screen does. It lies too flat to read from the deck, so the first tap on it takes the view up over it; a tap beside it, or a step, and the view is back.

### The big ship
- Its design is not final. The right side is empty for now: most likely a chicken pen, though anything can be built there.
- The helipad on the roof gets bigger. The small ship can also land on the board.
- The UTV and the hover bike cannot be used in space: the edge of the ship and of the board stops them.
- Nothing alive gets on or off the ship, or on or off the board, by itself: only the Force moves it across. A co-op player walks on and off, and a vehicle crosses because someone drives it.
- **Research** is done by scanning. Each species has a short list of goals, shown on the ship as pictures (scan 5 kinds, see one lay an egg); a finished list opens the next ability, then come harder goals.
- Researching chickens opens a new skill for all his chickens at each step. They are easier to research than zombies.
- Researching zombies first makes him better at holding them back; later he can tame those he has caught in capsules, and they work for him.

### Capsules and the board
- He builds in three ways, all the same building: on the board in a capsule set on the blue circle; on the board through an orb, which builds on the real land; and down on the planet in the area of a capsule he has opened there, with only his favourites to pick from.
- Capsules are the only thing that stores anything: crates and the storage building leave the game.
- There is **one kind of capsule**, and it holds anything from one soldier chicken, through a barn with its pen, fences, crops, vehicles and chickens, up to a full playable level carried in a pocket.
- The board has no size limit by design; today's sizes (section 7) are only a choice for now.
- Picking a capsule's emblem himself may come later.
- It works like a briefcase: opened, everything in it stands on the ground; closed, everything in its area goes with him. It does not choose: zombies and boils come along too.
- Building is paid with logs and rocks, on the board too. All the capsules on the ship count as one total, so one capsule can be just materials; the ones lying in an open capsule's area count.
- An opened capsule on the planet looks and works like the board on the ship: while he uses the Force its squares and the slots at its sides show, and the white hand sizes it.
- What he leaves standing stays there for good, and the empty capsule can be picked up and used again. To take the things along, he closes it over them.
- A zombie that reaches a closed capsule breaks it: what fits on the ground there comes out, and the rest is lost.
- Logs and rocks go into a capsule by being put in the area of an open one with the Force; closing it takes them all along.
- He starts with four empty capsules, kept in the right lower room. Finishing a set of research goals gives another one.
- Wherever this says the blue circle, it is the pod's (section 7).
- The build screen and the spot beside it are how things get onto the board: the screen sorts everything he has scanned, the one picked shows as a model on the spot, and the Force drags it onto the board.
- The right thumbstick brings up a screen's interface. A tap zooms in on it, though it never fills the whole view; moving him leaves it.
- On the board he builds a place by moving things on with the Force or driving them on. He can pause it first or not, as he likes: on a paused one everything stands still, and pressed play, it comes alive: zombies and chickens move, turrets shoot, chickens harvest. That is what the wall between two boards is for too: a zombie fight is set up, and then the wall opens.
- **A closed capsule is frozen**, like a board that is put away: nothing in it grows, moves, harvests or fights. Opened, it goes on by itself.
- Opened on a planet, a capsule sets everything in it down at once. Opening, it destroys everything wild in its area to make room, down to tan ground: trees, rocks, grass, zombies, boils. What cannot be destroyed, such as the stream, and his own buildings, vehicles, chickens and people show red, and it stays shut.
- **A capsule sets the area:** the land that comes out of it is what its chickens look after and what the soldiers patrol. Fences do not mark an area. It works the same on the ship's board and on a planet.
- A capsule is a world in a jar, as big as its own board. It keeps going when it is put away: crops grow and chickens lay. What is in it cannot see him or the ship and cannot leave the board.
- Slots down the sides of the board, in place of the squares' names there, hold two things. A **favourite** is dim: it can be built again and again, paid with logs and rocks. A **real thing** put away there, such as a fence, is fully lit: it is off the ground and cannot be used, and it costs nothing to put back. A slot can be empty, and a real thing can cover a favourite.
- A plus and a minus on its front border raise and lower the board.
- Two small signs sit on the front border beside the white hand: one locks it, the other switches it between sizing the board and moving it. Moving, the hand takes the whole board about, never into or behind the ship, and only a little way: about one ship's height up or down and one board's length out.

### Seeing the planet from the ship
- A place on the planet is seen live through its **orb**, set on the blue circle like a capsule. The farm's orb is on the ship from the start. Orbs are never lost: a place he has opened stays open.
- The next orb is earned by finishing a set of research goals, such as scanning five animals and a plant. It appears on the ship and lights another white light on the planet: he can look at that place or fly there, and the next set of goals is harder.
- The board shows only the square of land that fits on it, and the square can be moved. It is a camera in the sky: he sees what happens there but cannot touch, shoot or harm anything by hand.
- **Beaming down:** what he drops on that square with the Force is really built there. A turret beamed down really shoots; a rocket from space really blows a place up.
- **Beaming up:** only what is in a capsule.
- Beaming is free for now, up and down.
- **Just looking,** he is a ghost nobody notices. **Walking in the middle of the board,** he is a hologram on the planet: he can be seen, fly and beam things with his scanner, but harms nothing. A hit breaks the hologram, not him; he can go down again at once.
- He himself is always on the ship while he uses the board.
- Chickens left at a place report to him when it is in trouble: the hologram panel on his arm tells him. On the ship he can open the board to see what is happening. Left alone, a place can be destroyed.
- The infestation goes on at places he has left while he plays. With the game closed, everything waits.

### The small ship
- It is the only way to go down in person, and it is free: what is loaded goes with him.
- It carries 6 capsules and one vehicle, and nothing else: whatever goes aboard is in a capsule, except a vehicle that fits. A vehicle is driven in, or goes in a capsule too. Players walk on. Squads ride in a capsule; the sidekick rides in the UTV.
- On a planet it lands on a **helipad**, and the dock goes. The farm starts with one where the dock is. Anywhere else the helipad is part of a capsule opened there; a capsule without one builds one, or shows red wherever he tries to put it. Flying over a place, he opens the ship's slots and drags a capsule down onto the ground; then he can land on it. There can be several, such as on the summit and in the meadow.
- Every ship has a holder for one capsule, and he can switch which capsule is in it. What is in it goes with the ship.
- The small ship's holder is seen in its hull and works like the big ship's pod: wherever it lands, that capsule's board forms beside it, and the farthest view (build mode) shows the board and edits it. When he leaves, everything on that board goes back into the capsule and comes with him; anything off the board stays on the planet. So the small ship is his home wherever it is.
- The board on the big ship is finished before any board opens on a planet. Whether a capsule can also be laid down away from the ship and form its board there is not settled.
- A landing place is fenced and safe: no enemy gets in. What he wants to leave, he leaves in a capsule.
- It can be changed and upgraded later; its weapons are the first of that.
- Wrecked, it explodes: its capsules and all in them are lost, and he wakes on the big ship. A plain new small ship stands on the helipad, free; the old one's upgrades are lost with it. If he has fewer than four capsules left, he gets empty ones up to four.

### Vehicles
- The tractor is for farm work: it digs, plants and cuts hay in wide strips, faster than by hand. The trailer is the tractor's, and carries chickens and loose logs and rocks. The UTV never tows, and rides in the small ship's hold by itself.
- Every size comes from the person: each vehicle, ship and building is so many times his height, never made to fit a bay or a door.
- With two people in the UTV, the first drives and the second has the gun, and nobody switches. When one gets out, the other can switch, and a newcomer takes the free place.
- Getting off is the same on every vehicle: a tap on it. Holding a finger on it moves him to its other seat, if it has a free one.
- He can get on the hover bike from its right side too.
- Every vehicle gets a workshop: a view from above where it is changed and upgraded.

### Him
- His tools are abilities of the device on his arm, not things he finds. Aimed at a tree he knows, it chops; a rock, it breaks; ripe hay, it cuts. It digs too, square by square, anywhere on the land. Fences and gates are laid from it too, only on the edges where grass, brown dirt and tan meet. Each tool is formed from the device in the owner's own animations. The digging colour and the kind of fence are picked from rings round him.
- The thumbstick alone moves him. A tap on a thing still uses it: he walks there by himself and gets in the UTV, or chops the tree; pushing the stick stops him. A tap on bare ground does nothing. Vehicles and ships are the same: the stick alone moves them.
- **The throw:** a see-through ball in the rifle's blue light, a little bigger than a softball, forms out of the device into his hand; he aims at a spot, throws, and what is in it appears where it lands: a building, a turret, a piece of meat. He can do this from over the shoulder. His moves for it are made; which button it has, and whether the ball is a capsule, are not decided.
- His eyes open wide when he is surprised.
- The capsules he carries and those in the ship are always on screen on a planet, as a small bar of pictures, and he can drop one from it at any time. The ones he carries go aboard when he boards; if they do not fit, he drops one first.

### Chickens and animals
- Chickens are his team, and what he protects. The point is that he can leave them at a place, and they survive or not.
- **Squads:** chickens live in squads of 4: a leader and its 3 followers. A tap on any of the four is a tap on the leader. The leader is a little bigger and stronger than its followers, and the only one whose death matters.
- **Three jobs,** and a squad all has its leader's: farmers, soldiers and builders (they chop down trees and build; their model is not made yet). The followers are its support.
- **What each leader is like with its squad:** the soldiers' leader is strict and its squad marches in step; when zombies come, all of them run to that side and stand in a line, the leader in the middle. The farmers are a parent with ducklings: from chore to chore in a row, and hurried into the pen when there is danger, the leader last. The builders are a boss and a crew: they work on one thing together, nap in a heap when idle, and mend fences behind the soldiers.
- **The barn** is where he chooses which job a squad has. There is no school.
- **A pen** holds three squads, one of each job: 12 chickens. More pens give him more squads.
- **How many:** big battles, as in *StarCraft 2*: about 100 zombies and 50 chickens in a place at once, on a phone too. It is tried on a Pixel 10a, and goes up or down by that. Four pens make 48 chickens, and the sidekick.
- When a chicken dies (it blinks, then poof) a chick hatches in its place, with the farmers' help.
- **No ranks.** A squad that survives a wave of zombies earns its leader an upgrade that its whole crew has.
- **The sidekick:** one chicken is always with him. It alone follows him about, goes places with him and rides in the UTV.
- Zombies scare chickens, which outrun them in the open, but a fence can corner them. They run to their pen. Soldiers do not flee.
- *Suggested by Claude, not settled:* when a leader dies one of its followers takes its place and the upgrades are lost; the barn can always turn a squad into farmers, so he is never left with none; the sidekick is knocked out and never dies; after a wave he picks one of two upgrades, at most three for a leader; only leaders and the sidekick have names.
- The zombie infestation is eating chicken planet's land. He can teach the chickens to cope, or bring them to the big ship and let it have the planet.
- Other animals come later, such as lambs.

### Zombies and damage
- Zombies are chicken planet's **infestation**. It starts in random places and can never be destroyed, only held back: he can destroy every boil, but one always shows up again in the end.
- It shows before it starts: trees turn black and collapse, then the grass round them turns to bare dirt, then purple boils come up. Zombies come out of the boils, and an opened boil is a pit.
- Popping a closed boil spreads the infestation faster. Waiting until its zombies are out and then destroying it keeps it from spreading, from the very first boil on.
- A capsule that covers the whole infested area when it opens destroys every boil there. If any infested land is left, a new boil is more likely right there.
- The first version only shows how it happens, on the ship's board: healthy land, trees and ground dying, boils, zombies. When and where it strikes is settled later.
- The biggest zombie rips trees out to make the area bigger. It hits 5 times as hard as a small one, and the medium boss 3 times.
- Zombies chase and hit him when he comes near. He can take about 10 hits from a small one, and heals slowly when left alone for a few seconds; his life shows on the device on his arm.
- Enemies hurt everything: him, chickens, vehicles, buildings and the ship on the ground. What each can reach depends on its weapons; today's have only their hands.
- Every vehicle has a life by its size, as buildings do. At none it blows up and nothing is left; he builds another on the board, as with anything he has scanned.
- A damaged building or vehicle is mended by holding the Force on it, for a few logs or rocks from his capsules.
- If he dies he wakes on the big ship, and the small ship flies home by itself with what is on board. What he left standing on the planet stays there.
- A turret is one of the buildings. With the UTV's gun and his blaster, that is all that fights zombies for now.
- Later, a zombie that throws rocks can hit the ship in the air.

### Chicken planet
- A lost farm can be won back: its buildings are gone and the land is bare, but he can land, beat the zombies and build again. A few wild chickens always survive in the trees.
- Trees do not grow back by themselves; seeds for them come later. So does a factory.
- The trail is tan with a green edge, the cliffs look like real rock in a stylised low-poly way, and bridges cross the gaps.
- The summit is dirt that can be built on.
- Where things stand can be laid out in Blender, and the game puts the real ones there.

### Space
- A space layer, where the big ship flies between planets. Pinching out shows every planet, with no zoom or map button.
- A tap on a planet takes the ship there: a light-speed jump, a quick fly-in, and the arrival follows with no pause.
- Smashed asteroids leave rocks to collect by flying through them: the same rocks he builds with.

### Playing together
- On the same wifi, one player hosts from the game link and the others join, up to four in all. The host's screen shows a short code of pictures or numbers, and a friend taps in the same one; that moment needs the internet, the play after it does not. An online server may come later.
- A planet starts when the first player lands. Anyone after joins beside them, without a restart. There is no timer, and one can leave for the big ship while the other stays.
- A player who dies lies there as a blue hologram and watches until the other, aiming the Force at them for a few seconds, brings them back. When all are dead, all wake on the big ship and the planet stays just as it was.
- The ship leaves once everyone aboard is ready.
- A player on the planet shows on the ship's board, and the one on the ship shows there as a hologram. The one on the ship can ask to beam the other up, and it happens on a yes: their capsules come with them, and what they were driving stays. Nobody goes in a capsule.
- A home can have several members, who share everything in it, and a member has to let you in. Someone who leaves goes back to their own home or makes a new one; with neither they have only their small ship and nowhere to save.
- Every planet says whether two can play there. Where they cannot, it says so instead of breaking.

### New planets
- Chicken planet is the only planet for now. Every other planet has its own story; the infestation is only chicken planet's. Each new one is open from the big ship and continues where you left it.
- A planet is made by choosing what it has (zombies, a stream, a helipad), and gives back the chickens and things you bring.

## 9. Galaxies (for creators, later)

- The universe is a home for small, rough games: a creator makes a **galaxy** of planets and presents it there, and players fly to it. Above your own galaxy, the universe view shows them all; a tap picks one.
- A creator owns a **galaxy folder** and builds planets in it on their own computer, with their own AI agent. Others can be added as members of it.
- Think of a WordPress theme: the **stock game is the parent** (the same for everyone, updated for everyone, never edited by a creator); a **galaxy is the child** (its own folder, never overwritten by an update).
- The **galaxy kit** is a starter folder that runs as it is, with the same checks this game has and a written definition of a galaxy. A galaxy talks to the stock game only through it, inside a sandbox: it can never read your save or another galaxy, or change the rules.
- The one standard every galaxy meets: your avatar can come in, play, and leave. Taking your cargo is a choice; where a galaxy does not, your ship and cargo wait safely outside.
- Planets cost resources, and each galaxy has a most it can hold.
- **Shared assets:** a planet's own assets exist only on that planet; once approved they move to the shared assets folder and work everywhere.
- A galaxy opens for others only after the computer's checks pass and the owner says yes.
- A parent makes a child's account: no real name, no chat, no photo.
- The stock game never needs an account or the internet. Going online does: a *member* joins someone's home; a *creator* also gets a folder. A community's server could pay for itself through its users.

---

*Sections 10 to 12 are about building the game, not what it is.*

## 10. How it is built

- Build order (plan.yaml): home, the big ship, with the garage capsule on the board and then the slots at its sides (R6, now) → chickens and their buildings on the board (R18) → the infestation on the board (R19) → capsules and the small ship on the planet (R8) → fighting the infestation there (R20) → research (R21) → playing together (R9) → friends release (R17) → space (R7) → galaxy kit and example galaxy (R15–R16).
- Test first, then fix. Every bug gets a test that would have caught it.
- Files: at most 800 lines, functions at most 60. No hint text, no `console.log`, no HTML strings.
- For building maps in Blender: `rebuild.exportScene()` in the browser console saves the open place as a .glb at real scale (one unit is one metre). The farm saves as `chicken-planet.glb`. Cameras, lights and anything switched off are left out. Things drawn many times (trees, rocks, ground squares, the trail, cliffs) are baked into plain meshes, so any Blender shows them. An asset shelf stands on the farm's meadow in the file: one of every building, vehicle, kind of chicken in each of its colours, zombie kind and cargo item, each named after its kind.
- Models live in three Blender scenes in `blender/untitled.blend`, all at 1 Blender unit = 1 m with the person 1.65 m tall (60.8 game units, so 1 m is 36.848). "Assets | game size" has him and every asset at exactly the size the game draws it, and every new model is made there; the big ship (with its deck, the projector's board, and all aboard but a UTV or hover bike), the small ship, the UTV and the hover bike are there in their real parts, each under a handle named like `utv | game size`. "World | game size" is the planet (about 900 m across). "Farm | game size" is chicken planet's farm with its land, stream, forest, rocks, fences and crops, and the buildings and vehicles on it. `tools/blender/build-scale-scene.py` builds all three again and prints each size beside the game's; what the game draws by code comes out of the running game with `tools/blender/scale-things.js`. The file's other scenes are the owner's originals.
- A save that still has a chicken in his hands puts it back: the UTV's own to the UTV, any other onto the big ship's floor. Anything else it still has there (the Force's, when the game shut) is set down on the floor at his feet.
- The big ship and its planet are made in Blender (`blender/untitled.blend`) and packed for the game by `tools/blender/export-orbit.py`, which sizes the ship from a figure of the player on its bridge (collection 'Scale reference | player at game size'); the ship, with the small ship and vehicles, was made 1.555 times bigger to fit him.
- The capsule and its pod are made by `tools/blender/build-capsule.py` (into `blender/capsule.blend`) and packed by `export-capsule.py`; `export-orbit.py` leaves the copied chair and round platform in the left lower room out of the ship and puts the pod where they stand.
- Commit only with `tools/ship.cjs`; the checks must pass.

## 11. Open questions for the owner

- Exactly when and where the infestation strikes, and how much likelier a destroyed boil makes the next one there. (Parked by the owner until it can be seen on the board.)
- Should every tap action also be a named command, so an AI helper, a test bot or voice could use it later? (Parked by the owner.)

## 12. Known tangles to straighten (before more features)

1. Getting off differs: the tractor with a long press, the UTV and the hover bike with a tap. Section 8 makes it a tap on all of them.
2. The tap router (`kit/site/taps.js`) checks hand-written lists of kinds; it should ask group standards.
3. Lifting with the Force is wired building by building, though the groups already say buildings and vehicles lift.
4. The player has no single state (on foot, carrying, driving, aboard, flying, climbing); flags are checked in many files.
5. The touchable things listed at the end of section 5 have no group.
6. Most edits land in the shared site files (`kit/site/`: `tuning.js`, `taps.js`, `lift.js`): the likeliest place for breakage.
