/* Starting models, written in the same commands a person or a model can use. */
(function (root) {
const A = '#c4c8cc', K = '#2e3033', R = '#e0402a', W = '#ece9e2';
/* a car body as one form: every section is half an outline, from under the sill over side, shoulder and glass to the middle of the roof */
const half = (z, low, w, mid, shoulder, glass, edge, roof) => { const r = [[w * .8, low], [w * .97, low + .1], [w, mid], [w * .96, shoulder], [glass, edge], [glass * .86, roof]].map(p => p.map(x => +x.toFixed(3))); return { at: [0, 0, z], outline: [[0, low], ...r, [0, +(roof + .016).toFixed(3)], ...r.map(([x, y]) => [-x, y]).reverse()] }; };
const S = '#b3202b', G = { finish: 'glass', round: .05 }, T = '#1b1c1e', tyre = (n, z) => [{ op: 'add', shape: 'cylinder', name: n + ' tyre', axis: 'x', size: [.64, .24, .64], at: [.79, .32, z], color: T, finish: 'rubber', sharp: 4 }, { op: 'add', shape: 'cylinder', name: n + ' rim', axis: 'x', size: [.44, .25, .44], at: [.795, .32, z], color: '#c9ccd0', finish: 'metal', sharp: 4 }, { op: 'repeat', part: n + ' tyre', mirror: { axis: 'x', at: 0 } }, { op: 'repeat', part: n + ' rim', mirror: { axis: 'x', at: 0 } }];
root.Samples = {
  Car: [
    { op: 'symmetry', on: true },
    { op: 'add', shape: 'loft', name: 'Body', color: S, finish: 'paint', edge: 0, why: 'the whole car body as one flowing form', sections: [half(2.08, .36, .6, .5, .58, .5, .61, .62), half(1.95, .27, .78, .5, .63, .64, .68, .69), half(1.45, .24, .88, .55, .72, .7, .78, .795), half(.85, .23, .87, .57, .77, .68, .85, .87), half(.62, .23, .865, .57, .79, .68, .89, .93), half(.05, .23, .86, .57, .81, .6, 1.16, 1.235), half(-.55, .23, .865, .58, .83, .58, 1.17, 1.25), half(-1.15, .24, .885, .6, .85, .62, 1, 1.08), half(-1.65, .28, .86, .62, .84, .68, .9, .925), half(-2.05, .38, .76, .64, .8, .62, .84, .855), half(-2.13, .46, .66, .64, .76, .56, .79, .8)] },
    { op: 'panels', on: 'Body', why: 'then divided into hood, doors, glass and lamps', panels: [
      { name: 'Hood', points: [[-.6, .7, 1.86], [.6, .7, 1.86], [.66, .86, .8], [-.66, .86, .8]] },
      { name: 'Windscreen', ...G, points: [[-.6, .94, .58], [.6, .94, .58], [.5, 1.2, .12], [-.5, 1.2, .12]] },
      { name: 'Rear window', ...G, points: [[-.5, 1.2, -.72], [.5, 1.2, -.72], [.55, .98, -1.4], [-.55, .98, -1.4]] },
      { name: 'Side window', ...G, points: [[.72, .93, .42], [.62, 1.14, .02], [.6, 1.16, -.55], [.66, 1.05, -.92], [.76, .92, -.9]] },
      { name: 'Door', points: [[.86, .83, .5], [.86, .83, -.62], [.86, .32, -.62], [.86, .32, .5]] },
      { name: 'Trunk lid', points: [[-.58, .93, -1.55], [.58, .93, -1.55], [.54, .84, -2.04], [-.54, .84, -2.04]] },
      { name: 'Headlamp', color: '#f4f7ff', finish: 'glow', round: .02, points: [[.42, .6, 2.05], [.66, .6, 1.98], [.66, .52, 2], [.42, .52, 2.08]] },
      { name: 'Grille', color: '#121314', finish: 'plastic', points: [[-.34, .5, 2.1], [.34, .5, 2.1], [.3, .42, 2.1], [-.3, .42, 2.1]] },
      { name: 'Tail lamp', color: '#ff2a1a', finish: 'glow', round: .02, points: [[.3, .74, -2.12], [.64, .74, -2.05], [.64, .66, -2.05], [.3, .66, -2.12]] },
      { name: 'Door handle', color: '#d5d8dc', finish: 'metal', lift: .012, points: [[.87, .75, -.36], [.87, .75, -.54], [.87, .715, -.54], [.87, .715, -.36]] }] },
    ...tyre('Front', 1.42), ...tyre('Rear', -1.3),
    { op: 'add', shape: 'sphere', name: 'Mirror', size: [.2, .13, .12], at: [.86, .9, .42], color: S, finish: 'paint' }, { op: 'panels', on: 'Body', carry: ['Mirror'] }, { op: 'repeat', part: 'Mirror', mirror: { axis: 'x', at: 0 } }
  ],
  Drone: [
    { op: 'add', shape: 'loft', name: 'Body', color: W, sections: [{ at: [0, 0, 1.15], w: .42, h: .26, square: .35 }, { at: [0, .03, .7], w: .78, h: .46, square: .4 }, { at: [0, .05, 0], w: .92, h: .54, square: .45 }, { at: [0, .05, -.6], w: .7, h: .42, square: .4 }, { at: [0, .08, -1.1], w: .36, h: .22, square: .3 }], sharp: 1.5 },
    { op: 'inset', faces: { dir: '+y', within: { min: [-1, -1, -.7], max: [1, 1, .8] }, cone: .8 }, amount: .07, sharp: 3 },
    { op: 'extrude', faces: 'last', amount: -.05, sharp: 2 },
    { op: 'add', shape: 'pipe', name: 'Duct', color: A, at: [1.25, .1, .85], size: [1.1, .3, 1.1], wall: .13, sharp: 2 },
    { op: 'mirror', name: 'Duct left' },
    { op: 'add', shape: 'pipe', name: 'Rear duct', color: A, at: [1.2, .1, -.85], size: [1.1, .3, 1.1], wall: .13, sharp: 2 },
    { op: 'mirror', name: 'Rear duct left' },
    { op: 'add', shape: 'sweep', name: 'Arm', color: K, points: [[.3, .06, .4], [.6, .1, .55], [.8, .1, .68]], radius: [.12, .09, .1], flat: .6 },
    { op: 'mirror', name: 'Arm left' },
    { op: 'add', shape: 'sweep', name: 'Rear arm', color: K, points: [[.28, .06, -.4], [.55, .1, -.55], [.75, .1, -.68]], radius: [.12, .09, .1], flat: .6 },
    { op: 'mirror', name: 'Rear arm left' },
    { op: 'add', shape: 'sweep', name: 'Blade', color: K, points: [[.78, .12, .74], [1.0, .14, .8], [1.25, .13, .85], [1.5, .14, .9], [1.72, .12, .96]], radius: [.05, .07, .035, .07, .05], flat: .18, sharp: 0 },
    { op: 'mirror', name: 'Blade left' },
    { op: 'add', shape: 'sweep', name: 'Rear blade', color: K, points: [[.73, .12, -.74], [.95, .14, -.8], [1.2, .13, -.85], [1.45, .14, -.9], [1.67, .12, -.96]], radius: [.05, .07, .035, .07, .05], flat: .18, sharp: 0 },
    { op: 'mirror', name: 'Rear blade left' },
    { op: 'add', shape: 'cylinder', name: 'Hub', color: R, at: [1.25, .13, .85], size: [.2, .22, .2], sharp: 2 }, { op: 'mirror', name: 'Hub left' },
    { op: 'add', shape: 'cylinder', name: 'Rear hub', color: R, at: [1.2, .13, -.85], size: [.2, .22, .2], sharp: 2 }, { op: 'mirror', name: 'Rear hub left' },
    { op: 'add', shape: 'lathe', name: 'Camera', color: K, rotate: [90, 0, 0], at: [0, -.02, 1.02], profile: [[.2, 0, 3], [.21, .2, 3], [.15, .22, 3], [.13, .14], [0, .17]] }
  ],
  'Block to shape': [{ op: 'add', shape: 'box', name: 'Block', size: [1.6, 1, 1.2], sharp: 3, color: A }],
  Pebble: [{ op: 'add', shape: 'sphere', name: 'Pebble', size: [1.6, 1.2, 1.4], segs: 4, color: W }],
  Vase: [{ op: 'add', shape: 'lathe', name: 'Vase', color: R, profile: [[0, -.9], [.38, -.9, 3], [.62, -.35], [.5, .3], [.22, .7], [.34, 1, 3]], thickness: .07, open: { dir: '+y', cone: .6, within: { min: [-9, .9, -9] } } }]
};
if (typeof module !== 'undefined') module.exports = root.Samples;
})(typeof globalThis !== 'undefined' ? globalThis : window);
