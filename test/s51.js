/* the Style sheet: ready styles, sliders with a live view, off again, on a phone too */
const {open}=require('./shot');let bad=0;const ok=(n,v,x='')=>{if(!v)bad++;console.log(v?'ok  ':'BAD ',n,x)};
(async()=>{for(const desk of [true,false]){const p=await open(desk?{desk:true}:{});p.setDefaultTimeout(60000);const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.evaluate(()=>marfa.run([{op:'new'},{op:'add',shape:'box',name:'Car',size:[1.4,.7,3.4],at:[0,.9,0],sharp:3},{op:'add',shape:'cylinder',name:'Tyre',axis:'x',size:[.8,.3,.8],at:[.75,.4,1.1],sharp:3},{op:'repeat',part:'Tyre',mirror:{axis:'x',at:0}}]));
const P=()=>p.evaluate(()=>JSON.stringify(marfaState.doc.parts.map(q=>q.P))),z=()=>p.evaluate(()=>Core.bounds(marfaState.doc.parts[0].P).size[2]),plain=await P();
await p.evaluate(()=>{const b=[...document.querySelectorAll('#ctx button')].find(b=>b.textContent==='Clear');if(b)b.click()});
if(!await p.locator('#ctx button',{hasText:/^Style$/}).count())await p.evaluate(()=>{marfaState.sel=null});
if(await p.locator('#ctx button',{hasText:/^Style$/}).count())await p.click('#ctx button:text-is("Style")');else{await p.click('#bParts');await p.click('#sheet button:text-is("Style")')}
ok('the sheet opens',await p.locator('#sheet input[type=range]').count()===5);
await p.click('#sheet button:text-is("Toy")');ok('Toy makes it shorter',await z()<3,await z());ok('its button is lit',await p.locator('#sheet .fin').first().locator('button.on').innerText()==='Toy');
if(process.env.SHOT)await p.screenshot({path:`/tmp/dr/s/ui${desk?1:2}.png`});
const s=p.locator('#sheet input[type=range]').first();await s.evaluate(e=>{e.value=-.6;e.dispatchEvent(new Event('input',{bubbles:true}))});await p.waitForTimeout(150);ok('sliding only shows it',await p.evaluate(()=>marfaState.doc.style.v.chunky)===.9);
await s.evaluate(e=>e.dispatchEvent(new Event('change',{bubbles:true})));ok('letting go sets it',await p.evaluate(()=>marfaState.doc.style.v.chunky)===-.6&&await z()>3.4,await z());
await p.click('#bUndo');ok('undo goes one step back',await p.evaluate(()=>marfaState.doc.style.v.chunky)===.9);
if(!await p.locator('#sheet button:text-is("Plain")').isVisible())await p.click('#ctx button:text-is("Style on")');await p.click('#sheet button:text-is("Plain")');ok('Plain is the model as it was',await P()===plain);ok('no errors',!errs.length,errs.join());await p.close()}
console.log(bad?bad+' BAD':'all good');process.exit(bad?1:0)})().catch(e=>{console.log('BAD',e.message);process.exit(1)});
