/* Living joins: the handle follows the cup */
const C=require('./jl.js'),{V}=C;let bad=0;const ok=(c,m,x='')=>{if(!c)bad++;console.log((c?'ok   ':'BAD  ')+m,x)};
const cup={op:'add',shape:'lathe',name:'Cup',profile:[[.45,0],[.6,.1],[.62,.6],[.65,1.3]],thickness:.05,open:{dir:'+y',tip:true}},cyl={op:'add',shape:'cylinder',name:'Cup',size:[1.2,1.3,1.2],at:[0,.65,0],thickness:.05,open:'+y'},box={op:'add',shape:'box',name:'Cup',size:[1.2,1.3,1.2],at:[0,.65,0],sharp:3};
const start=(b,fit,style='round')=>{const r=C.run({...C.newDoc(),sym:false},[b,{op:'handle',on:'Cup',style,fit}]);if(r.errors[0])throw Error(r.errors[0].error);return r.doc};
const H=d=>d.parts.find(p=>p.name==='Handle'),span=d=>V.dist(H(d).on.at[0].p,H(d).on.at[1].p),bb=p=>C.bounds(C.limitVerts(p));
const seated=d=>{const h=H(d),S=Joins.surf(d.parts.find(p=>p.id===h.on.part)),e=Joins.ends(h,S);return e.length===2&&e.every(x=>x.crossed)};
const woven=(d,lax)=>{const r={...Joins.of(d,H(d).on.part),lax};if(r.error)return r.error+' ('+r.why+')';const x=Solid.inspect(r.part);return x.ok&&x.pieces===1&&(!r.note||r.lax)?true:'inspect '+JSON.stringify({ok:x.ok,p:x.pieces,n:r.note,c:x.cross.length})};
const E={wider:[{op:'place',part:'Cup',scale:[1.3,1,1.3],about:[0,0,0]}],taller:[{op:'place',part:'Cup',scale:[1,1.4,1],about:[0,0,0]}],shorter:[{op:'place',part:'Cup',scale:[1,.75,1],about:[0,0,0]}],bigger:[{op:'place',part:'Cup',scale:[1.5,1.5,1.5],about:[0,0,0]}],moved:[{op:'place',part:'Cup',move:[.5,.2,.3]}],turned:[{op:'place',part:'Cup',rotate:[0,70,15]}],detail:[{op:'detail',part:'Cup'}],narrow:[{op:'place',part:'Cup',scale:[.8,1,.8],about:[0,0,0]}],both:[{op:'place',parts:['Cup','Handle'],move:[.4,0,.2],rotate:[0,40,0]}],back:[{op:'place',part:'Cup',scale:[1.4,1.4,1.4],about:[0,0,0]},{op:'place',part:'Cup',scale:[1/1.4,1/1.4,1/1.4],about:[0,0,0]}]};
for(const [bn,b] of [['cup',cup],['cyl',cyl],['box',box]])for(const fit of ['size','stretch','fingers'])for(const e in E){const d=start(b,fit),h=H(d),s0=span(d),b0=bb(h);const t=Date.now(),r=C.run(d,E[e]),ms=Date.now()-t;if(r.errors[0]){ok(false,`${bn} ${fit} ${e}`,r.errors[0].error);continue}const q=r.doc,w=woven(q,e==='shorter');let m=[];if(w!==true)m.push(w);if(!seated(q))m.push('not seated');const s1=span(q),k={taller:1.4,shorter:.75,bigger:1.5}[e]||1;
 const want=fit==='size'?s0:fit==='stretch'?s0*k:Math.max(s0,s0*k);if(Math.abs(s1-want)>want*.05)m.push(`span ${s1.toFixed(3)} want ${want.toFixed(3)}`);
 if(e==='back'){let x=0;H(q).P.forEach((v,i)=>x=Math.max(x,Math.abs(v-h.P[i])));if(x>.004)m.push('did not come back '+x)}
 if(fit==='size'&&['wider','narrow','moved','taller'].includes(e)){const z=bb(H(q)).size;if(V.dist(z,b0.size)>.03)m.push('size changed '+V.dist(z,b0.size))}
 if(fit==='fingers'&&e!=='turned'&&e!=='both'){const g=bb(H(q)).max[0]-H(q).on.at[0].p[0],g0=b0.max[0]-h.on.at[0].p[0];if(g<g0-.02)m.push('room lost '+g+' '+g0)}
 ok(!m.length,`${bn} ${fit} ${e}`,(m.join('; ')||'')+` ${ms} ms`)}
{const d=start(cup,'size'),n=(m,c,f)=>{const r=C.run(d,c);ok(f(r),m,r.errors.map(e=>e.error).join()||'');return r.doc};
n('too short a cup is refused with a reason',[{op:'place',part:'Cup',scale:[1,.35,1],about:[0,0,0]}],r=>r.errors.length===1&&/fits/.test(r.errors[0].error)&&r.doc===d);
n('rename keeps it untouched',[{op:'rename',part:'Cup',name:'Mug'},{op:'color',part:'Mug',color:'#aa3322'}],r=>H(r.doc)===H(d));
n('new faces on the cup',[{op:'extrude',part:'Cup',faces:'-y',by:.1}],r=>woven(r.doc)===true&&seated(r.doc));
n('handle moved up stays on the cup',[{op:'place',part:'Handle',move:[0,.12,0]}],r=>woven(r.doc)===true&&H(r.doc).on.at[0].p[1]>H(d).on.at[0].p[1]+.1);
n('handle pulled away stays on the cup',[{op:'place',part:'Handle',move:[.2,0,0]}],r=>woven(r.doc)===true&&bb(H(r.doc)).max[0]>bb(H(d)).max[0]+.1);
n('handle reshaped, then cup wider',[{op:'place',part:'Handle',scale:[1.2,1,1],about:[.6,.7,0]},{op:'place',part:'Cup',scale:[1.2,1,1.2],about:[0,0,0]}],r=>woven(r.doc)===true);
n('handle with more detail',[{op:'detail',part:'Handle'},{op:'place',part:'Cup',scale:[1.2,1,1.2],about:[0,0,0]}],r=>woven(r.doc)===true);
n('swap style',[{op:'handle',part:'Handle',style:'square'}],r=>woven(r.doc)===true&&H(r.doc).on.style.style==='square'&&r.doc.parts.length===2);
n('move to another side and height',[{op:'handle',part:'Handle',side:'-z',low:.4,high:.8}],r=>woven(r.doc)===true&&bb(H(r.doc)).min[2]<-.8);
n('fit changed alone does not move it',[{op:'attach',part:'Handle',fit:'stretch'}],r=>H(r.doc).on.fit==='stretch'&&H(r.doc).P===H(d).P);
n('crisp seam',[{op:'attach',part:'Handle',seam:'crisp'}],r=>woven(r.doc)===true);
n('frozen into quads',[{op:'attach',part:'Handle',freeze:true}],r=>r.doc.parts.length===1&&!!r.doc.parts[0].shell&&r.doc.parts[0].F.every(f=>f.length===4)&&Solid.inspect(r.doc.parts[0]).ok);
n('separated',[{op:'attach',part:'Handle',off:true},{op:'place',part:'Cup',scale:[1.3,1,1.3]}],r=>!H(r.doc).on&&H(r.doc).P.every((x,i)=>x===H(d).P[i]));
n('cup removed: handle stays, free',[{op:'remove',part:'Cup'}],r=>r.doc.parts.length===1&&!H(r.doc).on&&/separate/.test(r.results[0].info.free));
n('live mirror: two handles',[{op:'repeat',part:'Handle',mirror:'x'}],r=>woven(r.doc)===true&&Relations.tunnels(Solid.of(Joins.of(r.doc,'p1').part))===2);
n('second handle by duplicate and turn',[{op:'handle',on:'Cup',side:'-x',name:'Left'}],r=>r.doc.parts.length===3&&woven(r.doc)===true);
n('combined with something else',[{op:'add',shape:'cylinder',name:'Foot',size:[1,.2,1],at:[0,-.05,0]},{op:'combine',part:'Foot',with:'Cup'}],r=>!r.errors.length&&H(r.doc).on&&H(r.doc).on.part===r.doc.parts.find(p=>p.name==='Foot').id);
const j=JSON.parse(JSON.stringify(C.save(d))),l=C.load(j);ok(H(l).on&&woven(l)===true,'saved and loaded');const l2=C.run(l,[{op:'place',part:'Cup',scale:[1.3,1,1.3],about:[0,0,0]}]).doc,d2=C.run(d,[{op:'place',part:'Cup',scale:[1.3,1,1.3],about:[0,0,0]}]).doc;ok(H(l2).P.every((x,i)=>Math.abs(x-H(d2).P[i])<1e-3),'follows the same after loading');
const rep=C.report(d,2);ok(rep.parts===1&&rep.open===0&&rep.nonQuadCage===0,'report counts one closed all-quad shape',JSON.stringify(rep));const b=Game.levels(d,6000);ok(b.fits&&b.L.length===1,'budget sees one shape',b.tris);const f=Solid.finished(d);ok(f.parts.length===1,'finished document has one part');
const X=require('../app/export.js'),o=X.obj?X.obj(d,1):'';ok(typeof o==='string'&&(o.match(/^o /gm)||[]).length===1,'OBJ has one object');
const c=C.run(d,[{op:'material',part:'Handle',color:'#aa2211',finish:'leather'}]);ok(!c.errors.length&&Game.matSets(Joins.of(c.doc,'p1').part).length===1,'handle keeps its own material in the joined shape',c.errors[0]?.error||'');
const u=C.run(d,[{op:'dimension',part:'Cup',size:{y:200}}]);ok(woven(u.doc)===true,'exact size on the cup',u.errors[0]?.error||'')}
console.log(bad?bad+' BAD':'ALL GOOD');
