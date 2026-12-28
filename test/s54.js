/* Add, Bust and the Skin sliders of a face, on a computer and a phone */
const {open}=require('./shot');let bad=0;const ok=(n,v,x='')=>{if(!v)bad++;console.log(v?'ok  ':'BAD ',n,x)};
(async()=>{for(const desk of [true,false]){const p=await open(desk?{desk:true}:{});p.setDefaultTimeout(60000);const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.evaluate(()=>marfa.run([{op:'new'}]));await p.click('#dock button[data-m="add"]');await p.click('#sheet button:has-text("Bust")');
const hd=()=>p.evaluate(()=>{const q=marfaState.doc.parts.find(x=>x.face);return{skin:q.face.skin||{},v:JSON.stringify(q.face.v),bust:!!marfaState.doc.parts.find(x=>x.figure).figure.bust}});
ok('a bust stands there',(await hd()).bust);ok('without sliders for the build',await p.locator('#sheet input[type=range]').count()===0);const v0=(await hd()).v;
await p.click('#sheet button:text-is("Another face")');ok('another face',(await hd()).v!==v0);
await p.click('#sheet button:text-is("Bob")');await p.click('#sheet button:text-is("Face")');await p.click('#sheet button:text-is("Skin")');ok('four sliders',await p.locator('#sheet input[type=range]').count()===4);
await p.locator('#sheet input[type=range]').nth(2).evaluate(e=>{e.value=.6;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))});ok('freckles',(await hd()).skin.freckles===.6,JSON.stringify((await hd()).skin));
await p.locator('#sheet input[type=color]').first().evaluate(e=>{e.value='#446633';e.dispatchEvent(new Event('change',{bubbles:true}))});ok('green eyes',await p.evaluate(()=>marfaState.doc.parts.some(q=>/eye/i.test(q.name)&&Game.mats(q).l.some(m=>m.color==='#446633'))));
if(process.env.SHOT){await p.waitForTimeout(900);await p.screenshot({path:`/tmp/dr/s/uk${desk?1:2}.png`});}
ok('no errors',!errs.length,errs.join());await p.context().browser().close().catch(()=>{});}
console.log(bad?`${bad} BAD`:'all good');process.exit(bad?1:0)})();
