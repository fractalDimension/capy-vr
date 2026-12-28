# Capybara Yard

A small pet game for the Meta Quest 2 browser, built with [three.js](https://threejs.org) and WebXR. It also plays on a laptop with mouse and keyboard. Look after a capybara: feed it, brush it, clean up after it, pet it and take it swimming.

## How it works

The bubble over its head shows what it wants, in symbols only: a carrot, a brush, waves, a hand and heart, or a poop on its way to the trash can. The board behind the table shows how full each need is.

- **Food** is in the bucket on the table. Bring it to the capybara's mouth, throw it, or leave it on the grass. A while after a meal it poops.
- **Poop** goes in the trash can. Its lid opens when you hold one. A throw that would land close goes in.
- **Brushing** takes the leaves out of its fur and dress. The brush returns to the table if you leave it lying about.
- **Swimming:** point at the pond to send it in. If you don't, it goes by itself in the end.
- **The dress** is a purple princess dress. It gets dusty with the fur, and the brush cleans both.
- **Moods:** it jumps when it is excited and dances when it is happy.
- **Sounds** are all made in code. It calls now and then by itself, and answers what you do.

Easy, medium and hard change how fast it needs things; see `LEVELS` in `capy.js`. The game saves in the browser. While you are away its needs drop slowly and never below a quarter, unless they were lower already.

## Try it on a laptop

Open `index.html` in Chrome or Edge by double-clicking it. There is nothing to install or build. VR itself needs an `https://` address, such as GitHub Pages.

## Controls

| | Laptop | Headset |
|---|---|---|
| Move | W A S D | Left stick |
| Turn | Mouse, or Q and E | Right stick |
| Pick up | Click it | Hold trigger or grip |
| Feed | Click its face, or drop the food | Bring food to its mouth, or drop it |
| Brush | Hold the click on its fur | Rub the brush on its fur |
| Pet | Click it, empty-handed | Touch it, or point and pull the trigger |
| Send it swimming | Click the pond | Point at the pond and pull the trigger |
| Throw or drop | Click to throw, right-click to drop | Let go |
| Pause | P | Push a stick in |

Address options: `?difficulty=easy`, `medium` or `hard`; `?seed=5` for repeatable behaviour; `?scale=1` for a lighter picture if the headset stutters (it is 1.2 otherwise).

## The capybara's voice

Based on descriptions, not on recordings: contented phrases of 5 to 7 short, low, evenly spaced tones and an "eep" that rises at the end when it wants something ([Giant Hamster](https://gianthamster.com/capybara-language/)), a guttural purr ([San Diego Zoo](https://ielc.libguides.com/sdzg/factsheets/capybaras/behavior)), and whines while waiting for food and short low barks at a fright ([Barros and others, 2011](https://www.academia.edu/3830367/Vocal_Repertoire_of_Captive_Capybara_Hydrochoerus_hydrochaeris_Structure_Context_and_Function)). The exact pitches are guesses.

## Files

- `capy.js`: what the capybara needs, decides and where it walks. No drawing, so node can test it.
- `capybara.js`: its body, dress and movements
- `world.js`: the yard and the things in it
- `symbols.js`: every picture in the bubbles and hints
- `sounds.js`: every sound
- `game.js`: controls, holding, throwing, saving and the main loop
- `tests/`: run with `node --test tests/*.test.js`
- `vendor/three.min.js`: three.js 0.188.0 as one plain script. To rebuild it, install `three@0.188.0` and `esbuild` with npm and run:

  ```
  npx esbuild node_modules/three/build/three.module.js --bundle --minify --format=iife --global-name=THREE --target=chrome80 --legal-comments=inline --outfile=vendor/three.min.js
  ```

## Version number

The start menu shows it, set at `#version` in `index.html`. Raise it in every pull request that changes the game: minor for a feature, patch for a fix.
