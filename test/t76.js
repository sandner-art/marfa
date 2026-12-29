/* puppets with faces of their own, and hands made of round fingers */
const D='../app/';for(const n of ['core','solid','boolean','graft','relations','dims','recipes','design','game','joins','rig','mech','decals','curved','recess','print','lames','headdata','face','headfit','bodydata','puppet','body','skin','fender','flow','fit','crease','lines','light','panels','palette','lowpoly','style','export','bake','outline','tuck','language'])require(D+n+'.js');
let bad=0;const ok=(n,v,x)=>{if(!v)bad++;console.log(v?'ok  ':'FAIL',n,x===undefined?'':x)},go=(...l)=>{const r=Core.run(Core.newDoc(),l);if(r.errors.length)throw new Error(r.errors[0].error);return r.doc},hd=d=>d.parts.find(p=>p.face),K=['puppet_jaw','puppet_nose','puppet_smile','puppet_eyes','puppet_cheeks'];
const far=(a,b)=>{let m=0;for(let i=0;i<a.P.length;i+=3)m=Math.max(m,Math.hypot(a.P[i]-b.P[i],a.P[i+1]-b.P[i+1],a.P[i+2]-b.P[i+2]));return m},puppet=dials=>go({op:'add',shape:'head',style:'puppet',dials}),A=hd(puppet({}));
for(const k of K)for(const x of [1,-1]){const h=hd(puppet({[k]:x})),c=Solid.crossings(h,20).length;ok(`${k} ${x}`,c===0&&far(h,A)>.02&&Core.isClosed(h.F)&&h.F.every(f=>f.length===4),`moved ${far(h,A).toFixed(3)}, ${c} crossings`)}
for(const [n,v] of [['all up',{puppet_jaw:1,puppet_nose:1,puppet_smile:1,puppet_eyes:1}],['slim',{puppet_jaw:-1,puppet_nose:-1,puppet_smile:-1,puppet_eyes:-1,puppet_cheeks:1}],['mixed',{puppet_jaw:-1,puppet_nose:1,puppet_smile:.5,puppet_eyes:-.5}],['calm mouth',{grin:0,puppet_nose:1,puppet_jaw:1}]]){const h=hd(puppet(v));ok('no crossings: '+n,Solid.crossings(h,20).length===0)}
{const a=hd(go({op:'add',shape:'head',style:'plain'})),b=hd(go({op:'add',shape:'head',style:'plain',dials:{puppet_nose:1,puppet_jaw:1}}));ok('a human head does not take them',far(a,b)<1e-9)}
{const d=puppet({puppet_nose:.4}),r=Core.run(d,[{op:'face',part:hd(d).name,puppet_nose:-.6}]);ok('changed later',!r.errors.length&&Math.abs(hd(r.doc).face.v.puppet_nose+.6)<1e-9)}
/* hands */
const hand=(g,b='puppet')=>go({op:'add',shape:'body',name:'P',build:b,hair:'none',...(g?{gesture:g}:{})}).parts.filter(p=>/hand/i.test(p.name));
for(const g of [null,'wave','hold','forward','side'])ok('open hand clean: '+(g||'rest'),hand(g).every(h=>Solid.crossings(h,5).length===0));
for(const g of ['fist up','point up','thumbs up']){const [l,r]=hand(g);ok('mirrored: '+g,l.P.every((x,i)=>Math.abs((i%3?x:-x)-r.P[i])<1e-6));const S=Core.bounds(l.P).size;ok('compact: '+g,Math.max(...S)<.32*2.2,S.map(x=>x.toFixed(2)).join(' '))}
{const d=go({op:'add',shape:'body',name:'P',build:'puppet',gesture:{left:'wave',right:'fist up'},rig:true}),q=Core.load(JSON.parse(JSON.stringify(Core.save(d))));ok('rigged, saved and loaded',d.rig.bones.length>10&&q.parts.length===d.parts.length)}
ok('in the guide',K.every(k=>Language.GUIDE.includes(k)));
console.log(bad?bad+' FAILED':'all ok');process.exit(bad?1:0);
