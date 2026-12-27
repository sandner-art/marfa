/* The version people note while testing. Raise it with every update of the page, newest first, a few plain lines each. */
(function (root) {
const CHANGES = [
  { v: '0.16', date: '2026-12-27', what: ['A closed loop, or the border of picked faces, becomes a circle, a rectangle with rounded corners or a square. Size, corner radius and angle stay adjustable afterwards.', 'Two new bevels for hard surfaces: Machined, a flat cut with slightly rounded lines, and Facets, a rounding made of flat steps. All bevel types now show their cross-section.', 'Rounded edges meet in clean corners, also around sunken areas, where small folds could appear before.', 'This version number, also written into the log of requests.'] },
  { v: '0.15', date: '2026-12-27', what: ['Painted patterns: stripes, checks, dots, rings and more.', 'Beaten metal and tarnish.', 'Layered plates that bend with a joint.', 'Compare the outline of a model with a reference picture.', 'Large sunken faces and windows on balls and other round bodies.', 'When Claude corrects a model, the good steps stay even if one goes wrong.'] }
];
root.Version = { v: CHANGES[0].v, date: CHANGES[0].date, changes: CHANGES };
if (typeof module !== 'undefined') module.exports = root.Version;
})(typeof window !== 'undefined' ? window : typeof self !== 'undefined' ? self : globalThis);
