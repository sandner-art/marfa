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
- **Heads:** a ready-made head with styles and sliders, all quads, that can take the form of a face in a picture: its rings of quads move onto the lines of the face, and its surface follows the depth read from the picture. The mesh stays the same, so the sliders still work. The eyes have a crease over the lid, lids that lie on the eyeball and, if you like, eyelashes and brows of fine hairs. An open mouth gets teeth and a tongue that follow the lips.
- **Design lines:** a car body, boat hull or plane is drawn as a few long lines from front to back, such as roof, shoulder and sill. The surface follows them, a crease can start and fade, and a line can still be moved after wheel openings and panels are cut. Lines can run on across the front and the back, with sunk places for lamps, grille and plate, and the ends can be bowed seen from above.
- **Panels:** a body is built as one piece and then divided into hoods, doors, hatches or armor plates with an even dark line around them. A panel takes its surface from the body and follows it when it changes.
- **Palettes:** a model or a whole set of models keeps to a fixed list of colors: your own exact values, a row grown from a key color, or an approximation of an old machine such as the Commodore 64. The low-poly pack exports light models that share one tiny color texture. Their shading can be plain, faceted, in shades from your palette or a gradient, with corner shadows and an ink outline if you like.
- **Style:** one form for the whole model, from slim to chunky and from crisp to soft, with ready styles such as Toy and Heroic. Parts stay together, wheels stay round, and the style can be changed or taken off later. Claude can also give the model the style of a picture; that picture is then sent to Claude.
- **People:** a ready-made adult in simple clothes, all quads, with sliders for build, height and age, a face, hair in locks, brows of single hairs, two hands with fingers and a skeleton that can walk. Every person gets a face of their own, and the baked detail paints living skin, irises, hair strands and, with age, wrinkles.
- **Puppets and mascots:** a ready-made figure with a large round head, ball nose, toothy grin, soft body and big hands, with sliders for a face of its own, gestures, thick hair in several colors and simple clothes. The gestures work for ordinary people too.
- **Export:** quad meshes with UVs, baked textures, detail levels, bones and motions for games (GLB, OBJ), and NURBS STEP files for CAD.
- **Language models:** a command language in JSON, measured checks of the result, and rules for things such as stairs and hand grips.

## Where the NURBS are

Marfa is a surface modeler with quads as its handles. You never edit a mesh of small flat faces: you move a few control points, and a smooth surface follows them.

- **The surface.** Each part is a control cage of quads, and its shape is the Catmull-Clark limit surface of that cage. Where four faces meet at every corner and no edge is sharp, that surface is exactly a uniform bicubic B-spline, which is a NURBS surface with all weights at 1. The cage points there are its control points.
- **Where it is not one plain B-spline.** Around corners where three, five or more faces meet, and along partly sharp edges, the surface is a subdivision surface. This is what lets one part have branches, handles and holes without patches that must be cut and sewn together.
- **CAD export.** The STEP file has one untrimmed bicubic B-spline patch for each cage face. Neighbors share the same boundary curve, so a closed part arrives as a solid. Regular faces are exact. The others are fitted, and where fitted patches meet, smoothness is close but not exact. A soft box of 200 × 100 × 100 mm was off by 0.19 mm at most where it was measured, and a sharp one was exact. A box, a sphere, a cylinder and a box with a hole all opened as valid solids in OpenCASCADE, the kernel that FreeCAD uses.
- **Games and 3D printing.** Game files are quads, and STL files are triangles, sampled from the same surface at the detail you choose.

What it does not do: there are no weights or knots to edit, no trimmed surfaces, and no import of STEP files. A cylinder is therefore very close to round, not exactly round (within 0.12 % of its radius with the ready-made one). Recesses, which are cut into the finished surface, are left out of the CAD file.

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

## Cite

Marfa is archived on Zenodo: [10.5281/zenodo.25767512](https://doi.org/10.5281/zenodo.25767512). This DOI stands for all versions and leads to the newest one. If a result depends on the version, name the version too.

The details for a citation are in [CITATION.cff](CITATION.cff), and GitHub shows them under "Cite this repository".

## License

[Apache License 2.0](LICENSE). Parts by others:

- **three.js** is loaded from a public server and has its own license (MIT).
- **The ready-made head and body** (`app/headdata.js`, `app/bodydata.js`) are derived from the [MakeHuman](https://github.com/makehumancommunity/makehuman/blob/master/LICENSE.md) base mesh and targets, which their authors released under CC0 1.0. No MakeHuman program code is used. The form of the head was then corrected after generated pictures of four heads made by the owner of this project. The puppet is our own form, with proportions read from pictures of three mascots. None of these pictures are in the repository.
- **The picture reader**, once you download it, is MediaPipe (Apache 2.0), ONNX Runtime (MIT) and Depth Anything V2 Small (Apache 2.0). See [app/read/LICENSES.txt](app/read/LICENSES.txt).
