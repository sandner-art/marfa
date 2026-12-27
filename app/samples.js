/* Starting models, written in the same commands a person or a model can use. */
(function (root) {
const A = '#c4c8cc', K = '#2e3033', R = '#e0402a', W = '#ece9e2';
root.Samples = {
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
