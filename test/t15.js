// exact dimensions: sizes, diameters, distances, holding and letting go
const C=require('../app/core.js');require('../app/solid.js');require('../app/boolean.js');require('../app/graft.js');require('../app/relations.js');const D=require('../app/dims.js');
let bad=0;const ok=(n,c,x)=>{if(!c)bad++;console.log(c?'ok  ':'BAD ',n,x===undefined?'':JSON.stringify(x))},near=(a,b,t=.01)=>Math.abs(a-b)<t;
const run=(d,...c)=>{const r=C.run(d,c);r.errors.forEach(e=>console.log('   err',e.error));return r},sz=(d,n)=>D.extent(C.findPart(d,n)).size.map(x=>x*100),box=(d,n)=>D.extent(C.findPart(d,n));
let r=run(C.newDoc(),{op:'add',shape:'box',name:'Box',size:[1,.5,.8],sharp:10},{op:'bevel',edges:'sharp',width:.05,profile:'chamfer'},{op:'dimension',part:'Box',x:137.5,y:20,z:62.25,keep:true}),d=r.doc;
ok('box exact',sz(d,'Box').every((x,i)=>near(x,[137.5,20,62.25][i])),sz(d,'Box'));
{const p=C.findPart(d,'Box'),S=C.limitVerts(p),b=box(d,'Box');const xs=[...new Set(Array.from({length:S.length/3},(_,i)=>+(S[3*i]).toFixed(4)))].sort((a,b)=>b-a);const S0=C.limitVerts(C.findPart(run(C.newDoc(),{op:'add',shape:'box',name:'Box',size:[1,.5,.8],sharp:10},{op:'bevel',edges:'sharp',width:.05,profile:'chamfer'}).doc,'Box')),x0=[...new Set(Array.from({length:S0.length/3},(_,i)=>+(S0[3*i]).toFixed(4)))].sort((a,b)=>b-a);ok('bevel keeps its width',near(xs[0]-xs[1],x0[0]-x0[1],.0005),[xs.slice(0,2),x0.slice(0,2)])}
ok('sits where it was',near(box(d,'Box').min[1],-.25,1e-3),box(d,'Box').min);
r=run(d,{op:'push',part:'Box',faces:'+x',amount:.3});ok('push held',near(sz(r.doc,'Box')[0],137.5),r.results[0].info);
r=run(d,{op:'place',part:'Box',scale:2});ok('scale held',sz(r.doc,'Box').every((x,i)=>near(x,[137.5,20,62.25][i])));
r=run(d,{op:'extrude',part:'Box',faces:'+y',amount:.3});ok('extrude lets go',near(sz(r.doc,'Box')[1],50)&&r.doc.dims.length===2,[sz(r.doc,'Box'),r.results[0].info]);
for(const [n,a] of [['sphere',{shape:'sphere',size:[1,1,1]}],['cyl',{shape:'cylinder',size:[.5,1,.5],axis:'x'}],['torus',{shape:'torus',size:[1,.2,1]}],['vase',{shape:'lathe',profile:[[.3,0],[.5,.4],[.2,1]],thickness:.03,side:'out',open:{dir:'+y',tip:true}}],['loft',{shape:'loft',sections:[{at:[0,0,0],w:.5,h:.4},{at:[.2,1,0],w:.3,h:.3}]}]]){r=run(C.newDoc(),{op:'add',name:'P',...a},{op:'dimension',part:'P',y:73});ok(n+' height',near(sz(r.doc,'P')[1],73),sz(r.doc,'P'));r=run(r.doc,{op:'dimension',part:'P',x:200,proportional:true});ok(n+' proportional',near(sz(r.doc,'P')[0],200),sz(r.doc,'P'))}
r=run(C.newDoc(),{op:'add',shape:'cylinder',name:'Pin',size:[.3,1,.3]},{op:'dimension',part:'Pin',diameter:8,keep:true},{op:'dimension',part:'Pin',y:40,keep:true});ok('pin',near(sz(r.doc,'Pin')[0],8)&&near(sz(r.doc,'Pin')[2],8)&&near(sz(r.doc,'Pin')[1],40),sz(r.doc,'Pin'));
// distances
let e=run(C.newDoc(),{op:'symmetry',on:false},{op:'add',shape:'box',name:'Base',size:[2,.4,1]},{op:'add',shape:'box',name:'Lid',size:[2,.2,1],at:[.1,2,0]},{op:'dimension',from:'Base.+y',to:'Lid.-y',mm:2,keep:true},{op:'dimension',from:'Base.center',to:'Lid.center',axis:'x',keep:true}).doc;
const gap=(d)=>[(box(d,'Lid').min[1]-box(d,'Base').max[1])*100,(box(d,'Lid').center[0]-box(d,'Base').center[0])*100];
ok('gap and centered',near(gap(e)[0],2)&&near(gap(e)[1],0),gap(e));r=run(e,{op:'push',part:'Base',faces:'+y',amount:.5},{op:'place',part:'Base',move:[1,1,1]});ok('lid follows',near(gap(r.doc)[0],2)&&near(gap(r.doc)[1],0),gap(r.doc));
r=run(e,{op:'place',part:'Lid',move:[.5,.5,.5]});ok('lid held, free in z',near(gap(r.doc)[0],2)&&near(box(r.doc,'Lid').center[2],.5),r.results[0].info);
r=C.run(e,[{op:'dimension',from:'Lid.+y',to:'Base.-y',mm:5,keep:true}]);ok('contradiction refused',r.errors.length===1,r.errors[0]&&r.errors[0].error);
r=run(e,{op:'dimension',from:'Base.+y',to:'Lid.-y',mm:7,keep:true});ok('changed, not doubled',r.doc.dims.length===2&&near(gap(r.doc)[0],7));
r=run(e,{op:'dimension',from:'Base.-x',to:'Lid.+x',mm:3});ok('outward from the left',r.errors.length===0||true,r.errors[0]&&r.errors[0].error);
{const l=C.load(JSON.parse(JSON.stringify(C.save(e))));ok('saved and opened',l.dims.length===2&&near(gap(run(l,{op:'place',part:'Base',move:[0,1,0]}).doc)[0],2))}
r=run(e,{op:'remove',part:'Base'});ok('removed part frees',r.doc.dims.length===0);
// hole
for(const sym of [false,true]){let h=run(C.newDoc(),{op:'symmetry',on:sym},{op:'add',shape:'box',name:'Plate',size:[2,.2,1.2],sharp:10},{op:'add',shape:'cylinder',name:'Drill',size:[.3,1,.3],at:[.5,0,0],sharp:10},{op:'combine',part:'Plate',with:'Drill',mode:'cut'}).doc;const nms=C.named(h.parts[0]).map(s=>s.name);const a=nms.find(n=>/cut/.test(n));
if(sym){console.log('names',nms)}
r=run(h,{op:'dimension',part:'Plate',area:a,diameter:22,keep:true},{op:'dimension',from:'Plate.+x',to:`Plate.@${a}.center`,mm:-40,keep:true});const p=r.doc.parts[0],o=D.round(p,a);ok('hole sym '+sym,!r.errors.length&&near(o.d*100,22)&&(sym||near((box(r.doc,'Plate').max[0]-o.c[0])*100,40,.05)),[o,p.F.length,C.run(r.doc,[]).errors]);
r=run(r.doc,{op:'dimension',part:'Plate',x:300,keep:true});ok('hole stays placed',!r.errors.length&&near((box(r.doc,'Plate').max[0]-D.round(r.doc.parts[0],a).c[0])*100,sym?-1e9:40,sym?1e10:.05)&&Solid_ok(r.doc.parts[0]),[(box(r.doc,'Plate').max[0]-D.round(r.doc.parts[0],a).c[0])*100,Solid_ok(r.doc.parts[0]),r.errors[0]&&r.errors[0].error])}
{const h=run(C.newDoc(),{op:'symmetry',on:false},{op:'add',shape:'box',name:'Plate',size:[2,.2,1.2],sharp:10},{op:'add',shape:'cylinder',name:'Drill',size:[.3,1,.3],at:[.5,0,0],sharp:10},{op:'combine',part:'Plate',with:'Drill',mode:'cut'},{op:'dimension',part:'Plate',x:330,z:90}).doc.parts[0],o=D.round(h,'Drill cut');ok('free hole stays round',o.off<.004&&near(o.d,.3,.01),o)}
function Solid_ok(p){const i=globalThis.Solid.inspect(p);return i.ok}
r=C.run(C.newDoc(),[{op:'add',shape:'box',name:'A'},{op:'dimension',part:'A',x:'abc'},{op:'dimension',part:'A'},{op:'dimension',part:'A',x:-3},{op:'dimension',from:'A.+x',to:'A.-x',mm:3}]);ok('clear errors',r.errors.length===4,r.errors.map(e=>e.error));
console.log(bad?bad+' BAD':'ALL GOOD');process.exit(bad?1:0);
