// drawn plates: outline is exact, no hard line crosses the face, wall stays even after extruding a corner
const C=require('../app/core.js'),S=require('../app/solid.js');let bad=0;const ok=(n,c,x)=>{if(!c)bad++;console.log(c?'ok  ':'BAD ',n,x||'')};
const O={pent:[[-.95,.85],[.95,.85],[.95,-.45],[0,-.85],[-.95,-.45]],tri:[[-1,-1],[1,-1],[0,1]],L:[[-1,-1],[1,-1],[1,0],[0,0],[0,1],[-1,1]],quad:[[-1,-1],[1,-1],[1.2,1],[-1,.8]]};
for(const n in O){const a={op:'add',shape:'slab',name:'P',outline:O[n],depth:.14,plate:true},p=C.run(C.newDoc(),[a]).doc.parts[0],l=C.limitVerts(p);const miss=Math.max(...O[n].map(q=>{let m=9;for(let i=0;i<l.length;i+=3)m=Math.min(m,Math.hypot(l[i]-q[0],l[i+1]-q[1]));return m}));
ok(n+' corners',miss<1e-3,miss.toFixed(4));ok(n+' no inner creases',[...p.C.keys()].every(k=>C.kA(k)===C.kB(k)));const w=S.thickness(p);ok(n+' wall',w.min>.138&&w.max<.142);
if(p.F.length>4){const q=C.run(C.newDoc(),[a,{op:'extrude',faces:[0],amount:.4}]).doc.parts[0],v=S.thickness(q);ok(n+' extruded corner',v.min>.11&&v.max<.17&&S.inspect(q).ok,[v.min,v.avg,v.max].map(x=>x.toFixed(3)).join())}
const s=C.load(JSON.parse(JSON.stringify(C.save({...C.newDoc(),parts:[p]})))).parts[0];ok(n+' reload',s.C.size===p.C.size)}
console.log(bad?bad+' BAD':'ALL GOOD');
