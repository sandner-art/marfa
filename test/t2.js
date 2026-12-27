const fs=require('fs'),C=require('../app/core.js'),X=require('../app/export.js');
const docs={};const mk=(n,...cs)=>{let d=C.newDoc();const r=C.run(d,cs);if(r.errors.length)console.log(n,r.errors);docs[n]=r.doc};
mk('sphere',{op:'add',shape:'sphere'});mk('cyl',{op:'add',shape:'cylinder'});mk('box',{op:'add',shape:'box'});mk('boxhard',{op:'add',shape:'box',sharp:10});
mk('mix',{op:'add',shape:'box',size:[2,1,2],segs:[2,1,2]},{op:'hole',faces:'+y',amount:.3},{op:'extrude',faces:{dir:'+x'},amount:.5},{op:'sculpt',at:[1.5,0,.3],radius:.8,amount:.3},{op:'add',shape:'sheet',at:[0,2,0],size:[2,0,2]},{op:'sculpt',at:[0,2,0],radius:.7,amount:.5},{op:'add',shape:'torus',at:[0,-2,0]},{op:'sharpen',edges:{near:[0,-2,0],loop:true},value:1.5});
const out={};
for(const k in docs){const t=Date.now(),s=X.step(docs[k],100,k);fs.writeFileSync('/tmp/'+k+'.step',s.text);
 let v=0,a=0;for(const p of docs[k].parts){if(!C.isClosed(p.F))continue;const {t:tt,pos}=C.evaluate(p,5);let f=[];for(let i=0;i<tt.last.fv.length;i+=4)f.push([...tt.last.fv.subarray(i,i+4)]);v+=C.volume(pos,f)*1e6}
 out[k]=v;console.log(k,JSON.stringify(s.stats),(s.text.length/1e6).toFixed(2)+'MB',Date.now()-t+'ms')}
fs.writeFileSync('/tmp/vols.json',JSON.stringify(out));
X.gamePack(docs.mix,2,.1,'mix').then(z=>fs.writeFileSync('/tmp/mix.zip',z));
// uv overlap / range
