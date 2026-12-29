# Tests

    npm install
    npm test              # geometry, export and language: t*.js, in Node
    npm run test:page     # the page in a real browser: s*.js
    node test/run.js page s40 s16     # only these

The page tests need Chrome or Chromium. They look for `/usr/bin/google-chrome`; set `CHROME=/path/to/chrome` for another place. They write their pictures to `/tmp`, so they run on Linux and macOS.

Some of the oldest tests only print measurements. They fail when something throws, not when a number changes.

## Optional models

Some checks use larger models that are not in this repository. Put them in `test/data/` to run those checks. Without them:

| File | What is left out |
| --- | --- |
| `mech.json` | all of `t27`, two checks in `t28` (reported as SKIP) |
| `face.json` | one check in `t50`, two checks in `t51` (reported as SKIP) |
| `rider-before.json` | the last two checks in `t45` |
| `lander.jpg` | nothing; `s30` draws a picture of its own instead |

`s42` also reads a picture when the picture reader is there (`node tools/get-reader.js`). Without it, that part is reported as SKIP, and so is `s44`, which checks for a minute that reading a picture sends nothing out, and `s58`, which fits a head to a picture of one of Marfa's own heads.

`replay.js` plays a recorded headless run again and shows where the time goes: `node test/replay.js <run folder>`.
