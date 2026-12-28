/* the Panel sheet: picked faces become a panel, its sliders, a fitting that keeps its place, on a phone too */
const {open}=require('./shot');let bad=0;const ok=(n,v,x='')=>{if(!v)bad++;console.log(v?'ok  ':'BAD ',n,x)};
(async()=>{for(const desk of [true,false]){const p=await open(desk?{desk:true}:{});p.setDefaultTimeout(60000);const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.evaluate(()=>marfa.run([{op:'new'},{op:'add',shape:'sphere',name:'Shell',size:[2,1.4,2.6],at:[0,.8,0]},{op:'add',shape:'box',name:'Lamp',size:[.2,.2,.2],at:[.95,.8,0],sharp:3}]));
const N=()=>p.evaluate(()=>marfaState.doc.parts.map(q=>q.name+(q.skin?'*':'')+(q.sit?'+':'')).join()),btn=t=>p.locator('#ctx button').filter({hasText:t}).first();
await p.evaluate(()=>{const d=marfaState.doc,q=d.parts[0];marfaState.sel={part:q.id,faces:Core.pickFaces(q,{dir:'+y',near:[0,1.5,0],count:4},null)};marfa.run([])});
if(!await btn(/^Panel$/).count())await p.evaluate(()=>marfaState.refresh&&marfaState.refresh());
ok('faces can become a panel',await btn(/^Panel$/).count()===1);await btn(/^Panel$/).click();ok('it is there',/Panel\*/.test(await N()),await N());ok('the sheet opens',await p.locator('#sheet input[type=range]').count()===3);
const lift=p.locator('#sheet input[aria-label=Raised]');await lift.evaluate(e=>{e.value=e.max;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))});ok('raised',await p.evaluate(()=>marfaState.doc.parts.at(-1).skin.c.lift)>.05);if(process.env.SHOT)await p.screenshot({path:`/tmp/dr/p/ui${desk?1:2}.png`});
await p.click('#bUndo');ok('undo',await p.evaluate(()=>marfaState.doc.parts.at(-1).skin.c.lift)===undefined);
ok('no errors',!errs.length,errs.join());await p.close()}
console.log(bad?bad+' BAD':'all good');process.exit(bad?1:0)})().catch(e=>{console.log('BAD',e.message);process.exit(1)});
