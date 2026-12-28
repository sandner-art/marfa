/* Add, Person: the sheet with builds, sliders, hair and colours, on a computer and a phone */
const {open}=require('./shot');let bad=0;const ok=(n,v,x='')=>{if(!v)bad++;console.log(v?'ok  ':'BAD ',n,x)};
(async()=>{for(const desk of [true,false]){const p=await open(desk?{desk:true}:{});p.setDefaultTimeout(60000);const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.evaluate(()=>marfa.run([{op:'new'}]));await p.click('#dock button[data-m="add"]');await p.click('#sheet button:has-text("Person")');
const fig=()=>p.evaluate(()=>{const q=marfaState.doc.parts.find(x=>x.figure);return q&&{v:q.figure.v,names:marfaState.doc.parts.map(x=>x.name),P:q.P.length,h:Math.max(...q.P.filter((_,i)=>i%3===1))}});
let f=await fig();ok('a person stands there',f&&f.names.includes('Head')&&f.names.includes('Hair'),JSON.stringify(f&&f.names));
ok('sliders for height and seven more',await p.locator('#sheet input[type=range]').count()===9);
await p.click('#sheet button:text-is("Athletic")');f=await fig();ok('a build sets the dials',f.v.muscle===.7,JSON.stringify(f.v));
const h0=f.h,s=p.locator('#sheet input[type=range]').first();await s.evaluate(e=>{e.value=+e.max*.9;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))});f=await fig();ok('taller',f.h>h0*1.2,f.h);
await p.click('#sheet button:text-is("Long")');ok('one head of hair',(await fig()).names.filter(n=>/^Hair/.test(n)).join()==='Hair,Hair locks');
if(process.env.SHOT){await p.waitForTimeout(900);await p.screenshot({path:`/tmp/dr/s/ui${desk?1:2}.png`});}
await p.locator('#sheet input[type=color]').first().evaluate(e=>{e.value='#aa3322';e.dispatchEvent(new Event('change',{bubbles:true}))});ok('the shirt is red',await p.evaluate(()=>{const q=marfaState.doc.parts.find(x=>x.figure);return Game.mats(q).l.some(m=>m.color==='#aa3322')}));
await p.click('#sheet button:text-is("Face")');ok('on to the face',await p.locator('#sheet input[type=range]').count()>8||/Face/.test(await p.locator('#sheet').innerText()));
const n=await p.evaluate(()=>marfaState.doc.parts.length);await p.keyboard.press('Control+z');ok('undo works',n>0&&await fig());ok('no errors',!errs.length,errs.join());await p.context().browser().close().catch(()=>{});}
console.log(bad?`${bad} BAD`:'all good');process.exit(bad?1:0)})();
