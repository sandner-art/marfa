# Marfa

A 3D surface modeler that runs in the browser. It is made for fingers on a phone or tablet as much as for a mouse, and a language model can use it through the same commands.

- **Modeling:** push, extrude, inset, bevel, loops, bridges, sculpting brushes, drawn tubes, spun shapes and slabs. Walls keep a constant thickness, and parts can be joined and cut.
- **Surfaces:** every part is a control cage of quads. Its surface is the Catmull-Clark limit of that cage, which is a bicubic B-spline on every regular face. Game meshes and CAD patches are both read off that one surface.
- **Fitting:** a light part takes the surface of another one and keeps its own few faces, so a heavy or cut shape becomes a clean one.
- **Lighten:** takes away the faces a part does not need and keeps its shape, sharp edges, colors and clean quads.
- **Pull onto a picture:** the edge of a model moves onto the outline of the thing in one or more pictures. Its faces and layout stay.
- **Places in pictures:** a language model marks where parts are in reference pictures, and Marfa measures how far each one is off. It can also tuck skin under a hood or helmet without cutting the head open.
- **Smoothness:** each part gets a score for how much its surface wavers, with red dots on dents. A row of edges can become a ridge, a groove or a step that fades out.
- **Fenders:** pick a body and a wheel, and a fender in even rows of quads lies on the body and follows both when they change.
- **Heads:** a ready-made head with styles and sliders, all quads, that can take the proportions of a face in a picture. An open mouth gets teeth and a tongue that follow the lips.
- **Export:** quad meshes with UVs, baked textures, detail levels, bones and motions for games (GLB, OBJ), and NURBS STEP files for CAD.
- **Language models:** a command language in JSON, measured checks of the result, and rules for things such as stairs and hand grips.

## Run it

    node serve.js         # then open http://localhost:8080

There is nothing to build. The page loads three.js and a font from the internet, so it needs a connection.

**Ask** talks to Claude directly only when Marfa is opened as a Claude artifact, because the page has no API key of its own. In your own copy, use "Use another model or a script" in the same panel: copy the brief into any chat model and paste its answer back. Projects are stored in the browser.

## Read pictures

"Fit to a picture" and "Measure" find the face in a picture and how near everything is. Their models are large and come from other publishers, so they are not in this repository. Everything else works without them. To get them:

    node tools/get-reader.js      # Node 18 or newer, or: npm run reader

This downloads about 85 MB once, at fixed versions with checksums, and keeps 60 MB in `app/read/`. Pictures are read on your own device, and the reader sends nothing out. MediaPipe would report usage figures to Google, and Marfa blocks that. `tools/read_picture.py` does the same without a browser, and blocks it too.

## Folders

| | |
| --- | --- |
| `app/` | the page. The geometry files have no DOM code and also run in Node |
| `headless/` | builds a model from a request without a screen, see [headless/README.md](headless/README.md) |
| `tools/` | gets the picture reader, and reads a picture without a browser |
| `test/` | the tests, see [test/README.md](test/README.md) |

From Node:

```js
const Core = require('./app/core.js');
const { doc, errors } = Core.run(Core.newDoc(), [{ op: 'add', shape: 'box', name: 'Block', size: [2, 1, 1] }]);
```

The version and its changes are in `app/version.js`, and in the app under the project name.

## License

[Apache License 2.0](LICENSE). Parts by others:

- **three.js** is loaded from a public server and has its own license (MIT).
- **The ready-made head** (`app/headdata.js`) is derived from the [MakeHuman](https://github.com/makehumancommunity/makehuman/blob/master/LICENSE.md) base mesh and targets, which their authors released under CC0 1.0. No MakeHuman program code is used.
- **The picture reader**, once you download it, is MediaPipe (Apache 2.0), ONNX Runtime (MIT) and Depth Anything V2 Small (Apache 2.0). See [app/read/LICENSES.txt](app/read/LICENSES.txt).
