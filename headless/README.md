# Headless Marfa

Runs one request in Marfa with nobody at the screen. Every question that Marfa asks the language model is written to a file, and the answer is read from a file. So any model, script or person can answer, and no API key is needed here.

    npm install                                          # once, in the repository root
    bash headless/start.sh cup-1 simple-short steps      # starts in the background, in runs/cup-1
    node headless/next.js runs/cup-1                     # waits, then names the next question file

`next.js` prints one of these:

- `QUESTION n`: read `qn.txt` (and `qn.jpg` if there is one), then write `an.json`: one JSON object in the format the question asks for. Run `next.js` again.
- `WAIT`: still working. Run it again.
- `DONE` or `FAILED`: finished. A failure is explained in `failed.txt`.

Write each answer under another name and rename it to `an.json`, so that a half-written file is never read. An answer must arrive within 40 minutes.

- **Request:** the second word is a name from `tasks.json`. Add your own requests there.
- **Way:** `steps` is Marfa's normal way, with checks, pictures and corrections. `single` takes one answer and does nothing more.
- **Folder:** `RUNS=/some/folder` puts the runs somewhere else than `runs/`.
- **Browser:** `CHROME=/path/to/chrome`, as for the tests.

A finished run holds `model.json` (opens in Marfa), `result.json` (times, sizes, checks, triangles) and `result.jpg`.

    node headless/export.js runs/cup-1 out/cup           # writes out/cup.json and out/cup.glb
