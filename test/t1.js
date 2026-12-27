const C=require('../app/core.js');const {V}=C;let bad=0;const ok=(n,c,x='')=>{if(!c)bad++;console.log(c?'ok  ':'FAIL',n,x)};
const vol=(p,L=4)=>{const {t,pos}=C.evaluate(p,L);let F=[];for(let i=0;i<t.last.fv.length;i+=4)F.push([...t.last.fv.subarray(i,i+4)]);return C.volume(pos,F)};
const add=(o,d=C.newDoc())=>C.apply(d,{op:'add',...o});
for(const s of ['box','sphere','cylinder','cone','pipe','torus','sheet']){const r=add({shape:s});const p=r.doc.parts[0];ok(s,p.F.every(f=>f.length===4)&&(s==='sheet'||C.isClosed(p.F)&&vol(p)>0),`faces ${p.F.length} vol ${vol(p).toFixed(4)} bounds ${C.bounds(C.evaluate(p,3).pos).size.map(x=>x.toFixed(3))}`)}
{const p=add({shape:'sphere'}).doc.parts[0],q=C.evaluate(p,4).pos;let a=9,b=0;for(let i=0;i<q.length/3;i++){const r=V.len(C.pt(q,i));a=Math.min(a,r);b=Math.max(b,r)}ok('sphere radius',b-a<.03,`${a} ${b}`)}
{const p=add({shape:'cylinder',sharp:10}).doc.parts[0],q=C.evaluate(p,4).pos;let a=9,b=0;for(let i=0;i<q.length/3;i++){if(Math.abs(q[3*i+1])<.4){const r=Math.hypot(q[3*i],q[3*i+2]);a=Math.min(a,r);b=Math.max(b,r)}}ok('cyl radius',b-a<.004,`${a} ${b}`)}
for(const c of [{shape:'sweep',points:[[0,0,0],[0,1,0],[1,1.5,0],[2,1,1]],radius:[.2,.15,.1,.05]},{shape:'loft',sections:[{at:[0,0,-1],w:.5,h:.4},{at:[0,0,0],w:1,h:.6,square:.8},{at:[0,.1,1],w:.4,h:.3}]},{shape:'lathe',profile:[[0,-1],[.5,-.9],[.7,0],[.3,.5],[.4,1]]},{shape:'slab',outline:[[0,0],[2,0],[2,1],[1,1],[1,2],[0,2]],segs:16},{shape:'slab',outline:[[0,0],[2,0],[2,1],[0,1]]}]){const p=add(c).doc.parts[0];ok(c.shape,C.isClosed(p.F)&&p.F.every(f=>f.length===4)&&vol(p)>0,`${p.F.length} vol ${vol(p).toFixed(3)} b ${C.bounds(C.evaluate(p,3).pos).size.map(x=>x.toFixed(3))}`)}
// densify keeps surface
{const p=add({shape:'cylinder'}).doc.parts[0],v=vol(p,5);const q=C.densify(C.clone(p));ok('densify same surface',Math.abs(vol(q,4)-v)<1e-6,`${v} ${vol(q,4)}`)}
// ops
const seq=(...cs)=>{let d=C.newDoc();for(const c of cs){d=C.apply(d,c).doc;}return d};
const good=(n,d,x)=>{const p=d.parts[0];ok(n,C.isClosed(p.F)&&p.F.every(f=>f.length===4)&&vol(p)>0,`F${p.F.length} vol ${vol(p).toFixed(3)}`);
 if(d.sym){const M=C.mirrorMap(p.P);let m=0;for(let i=0;i<p.P.length/3;i++)if(M(i)<0)m++;ok('  symmetric',m===0,m)}return d};
const box={op:'add',shape:'box',size:[2,1,2]};
good('extrude top',seq(box,{op:'extrude',faces:'+y',amount:.5}));
good('extrude side sym',seq(box,{op:'extrude',faces:'+x',amount:.5},{op:'inset',amount:.2},{op:'extrude',amount:-.2,sharp:2}));
good('loop',seq(box,{op:'loop',edges:{along:'x',near:[0,.5,1]},t:.5},{op:'loop',edges:{along:'z',near:[1,.5,0]},t:.3}));
good('loop sym off centre',seq(box,{op:'loop',edges:{along:'x',near:[0,.5,1]},t:.5},{op:'loop',edges:{along:'x',near:[.5,.5,1]},t:.3}));
good('hole',seq(box,{op:'hole',faces:'+y'}));
good('hole 2x2',seq({...box,segs:[2,1,2]},{op:'hole',faces:'+y',amount:.3},{op:'sculpt',at:[1,0,0],radius:.8,amount:.2}));
good('bridge c',seq({...box,segs:[3,1,1],size:[3,1,1]},{op:'extrude',faces:{dir:'+y',near:[1,.5,0]},amount:.6}));
good('delete+fill',seq({op:'add',shape:'cylinder'},{op:'delete',faces:'+y'},{op:'fill'}));
good('dissolve',seq({...box,segs:[1,2,1]},{op:'delete',edges:{near:[0,0,1],loop:true}}));
good('move faces',seq(box,{op:'move',faces:'+y',by:[0,.3,.4]},{op:'rotate',faces:'+y',degrees:20,axis:'x'},{op:'scale',faces:'+y',by:.5}));
for(const b of ['draw','inflate','smooth','flatten','pinch','grab'])good('sculpt '+b,seq({op:'add',shape:'sphere',segs:4},{op:'sculpt',brush:b,delta:[.1,.2,0],at:[.3,.4,0],radius:.3,amount:.05}));
{const d=seq(box,{op:'push',faces:'+y',amount:.5});const b=C.bounds(C.evaluate(d.parts[0],4).pos);ok('push follows',Math.abs(b.max[1]-1)<.03,b.max[1])}
{const d=seq({op:'add',shape:'box',segs:[2,1,2]},{op:'hole',faces:'+y',sharp:10});const p=d.parts[0],q=C.evaluate(p,4).pos;}
const t=Date.now();{const p=seq({op:'add',shape:'sphere',segs:12},{op:'detail'}).parts[0];C.evaluate(p,2);const t1=Date.now();C.evaluate({...p,P:p.P.slice()},2);console.log('3456 cage L2 build',t1-t,'eval',Date.now()-t1)}
console.log(bad?'BAD '+bad:'ALL GOOD');
