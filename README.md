# Marfa

A 3D surface modeler that runs in the browser. It is made for fingers on a phone or tablet as much as for a mouse, and a language model can use it through the same commands.

- **Modeling:** push, extrude, inset, bevel, loops, bridges, sculpting brushes, drawn tubes, spun shapes and slabs. Walls keep a constant thickness, and parts can be joined and cut.
- **Surfaces:** every part is a control cage of quads. Its surface is the Catmull-Clark limit of that cage, which is a bicubic B-spline on every regular face. Game meshes and CAD patches are both read off that one surface.
- **Export:** quad meshes with UVs, baked textures, detail levels, bones and motions for games (GLB, OBJ), and NURBS STEP files for CAD.
- **Language models:** a command language in JSON, measured checks of the result, and rules for things such as stairs and hand grips.

## Run it

    node serve.js         # then open http://localhost:8080

There is nothing to build. The page loads three.js and a font from the internet, so it needs a connection.

**Ask** talks to Claude directly only when Marfa is opened as a Claude artifact, because the page has no API key of its own. In your own copy, use "Use another model or a script" in the same panel: copy the brief into any chat model and paste its answer back. Projects are stored in the browser.

## Folders

| | |
| --- | --- |
| `app/` | the page. The geometry files have no DOM code and also run in Node |
| `headless/` | builds a model from a request without a screen, see [headless/README.md](headless/README.md) |
| `test/` | the tests, see [test/README.md](test/README.md) |

From Node:

```js
const Core = require('./app/core.js');
const { doc, errors } = Core.run(Core.newDoc(), [{ op: 'add', shape: 'box', name: 'Block', size: [2, 1, 1] }]);
```

The version and its changes are in `app/version.js`, and in the app under the project name.

## License

[Apache License 2.0](LICENSE). three.js is loaded from a public server and has its own license (MIT).
