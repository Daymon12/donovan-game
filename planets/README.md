# Make your own planet 🪐

Anyone can add a planet to Donovan's Games. It shows up out in space and on
the map, and when a player flies over it they land and play your planet.

You only ever change **your own folder**. A check runs on every pull request
and blocks changes to anything else.

## Adding a planet

1. **Fork** this repository on GitHub (the Fork button, top right).
2. Copy `planets/example/` to `planets/<your-planet-name>/`.
   The name uses lower-case letters, numbers and dashes, like `lava-world`.
3. Edit `planets/<your-planet-name>/owner.txt` so it holds just your GitHub username.
4. Add one line to `planets/list.js`:
   ```js
     'lava-world',
   ```
5. Write your planet in `planet.js`. Put any models, pictures and sounds in `assets/`.
6. Open a **pull request**. The `planet-guard` check makes sure you only changed
   your own folder. Then the owner tries your planet and merges it.

Later changes work the same way: fork (or update your fork), change files in
your folder, and open a pull request.

## Trying it on your computer

From the repository folder:

```
python -m http.server 8080
```

Then open http://localhost:8080, start **Space Rocks**, pinch out (or press 🔍)
to see the map, and fly to your planet.

## planet.js

```js
export default {
  name: 'Lava World',   // shown on the map
  icon: '🌋',
  color: '#e0552b',     // colour of the planet in space
  look: 'bands',        // 'bands' or 'craters'

  start(kit) {
    // Build your planet here. It runs when the player lands.
    // Return a function to tidy up when they leave (optional).
  },
};
```

## The kit

`start(kit)` gets everything your planet needs:

| | |
|---|---|
| `kit.W`, `kit.H` | Screen size in board pixels. (0, 0) is the top left. |
| `kit.at(x, y, h)` | A board spot as a 3D position. `h` is height above the board. |
| `kit.spawn(name, size)` | One of the game's models: `'ship'`, `'rock'`, `'piece'`, `'zombieA'`, `'zombieC'`, `'boss'`, `'pine'`, `'pineCrooked'`. |
| `kit.loadModel(url, size)` | Load a `.glb` model, `size` pixels across (async). |
| `kit.here('file.glb')` | The path to a file in **your** `assets/` folder. |
| `kit.assetUrl('other-planet', 'file.glb')` | The path to a file in **another planet's** `assets/` folder. Everyone's assets can be used by everyone. |
| `kit.onFrame((now, dt) => ...)` | Runs every frame until the player leaves. |
| `kit.onTap((x, y) => ...)` | Runs when the screen is tapped, with the board spot. |
| `kit.button(x, y, 'Label', onPress)` | A big button. |
| `kit.el('div', 'title')` | A new HTML element. Add it with `kit.ui.append(...)`. |
| `kit.burst(x, y, {color})`, `kit.shake()` | Sparks and screen shake. |
| `kit.sound` | `boom()`, `drum()`, `clap()`, `cluck()`, `bawk()`, `flap()`... |
| `kit.save(data)`, `kit.load()` | Your planet's own save on the device. |
| `kit.backToSpace()` | Leave the planet. (There's always a 🚀 Space button too.) |
| `kit.scene`, `kit.root`, `kit.BABYLON` | The [Babylon.js](https://doc.babylonjs.com) scene, for anything else. Parent your meshes to `kit.root` and they're cleaned up for you. |

## Rules

- Only change files in your own planet folder (plus your one line in `list.js`).
- Keep each file under 5 MB.
- Only use assets you made yourself or that are free to share (CC0 is best), and
  add a `License.txt` next to anything you didn't make.
- No talking to the internet, no ads, no collecting anything about players.
  Use `kit.save` / `kit.load`, not `localStorage`.
- Keep it friendly: young kids play this game.

If your planet crashes, the game shows "being fixed" and the player can fly
away, so nobody's game breaks.
