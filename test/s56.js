/* Palettes in "Colors of the model" and the low-poly pack in Export, on a computer and a phone */
const {open}=require('./shot');let bad=0;const ok=(n,v,x='')=>{if(!v)bad++;console.log(v?'ok  ':'BAD ',n,x)};
const init=()=>{window.claude={use:async n=>n==='downloads'?{save:async r=>{let s='';const u=r.data;for(let i=0;i<u.length;i+=8192)s+=String.fromCharCode(...u.subarray(i,i+8192));window.saved=[r.filename,/_LOD0\.glb/.test(s),/palette\.hex/.test(s),/palette\.gpl/.test(s),/"palette"/.test(s)]}}:null}};
(async()=>{for(const desk of [true,false]){const p=await open({...(desk?{desk:true}:{}),init});p.setDefaultTimeout(30000);const w=desk?'computer: ':'phone: ';
await p.evaluate(()=>marfa.run([{op:'new'},{op:'add',shape:'box',name:'Box',color:'#cc4455'},{op:'add',shape:'sphere',name:'Ball',at:[0,1,0],color:'#101a90'}]));
await p.evaluate(()=>document.querySelector('#bView').click());await p.locator('#sheet button',{hasText:/colors/i}).first().click();
ok(w+'the sheet has palettes',await p.locator('#sheet h3',{hasText:'Palette'}).count()===1);
await p.fill('#palT','Client: #d1495b, 2B2D42 #fff3d6');await p.click('text=Use my values');await p.waitForTimeout(300);
const S=()=>p.evaluate(()=>{const d=marfaState.doc;return{p:d.palette&&d.palette.colors,s:d.palette&&d.palette.strict,c:d.parts.map(x=>x.color)}});let s=await S();
ok(w+'own values, exact',s.p&&s.p.join()==='#d1495b,#2b2d42,#fff3d6'&&s.c.join()==='#d1495b,#2b2d42',JSON.stringify(s));ok(w+'swatches',await p.locator('.pals i').count()===3);
await p.screenshot({path:'/tmp/dr/lp/ui_'+(desk?'d':'p')+'.png'});
ok(w+'nothing wider than the sheet',await p.evaluate(()=>{const e=document.querySelector('#sheet');return e.scrollWidth<=e.clientWidth+1}));
await p.click('text=Only these colors');await p.waitForTimeout(200);ok(w+'not strict',(await S()).s===false);
await p.click('text=Use another palette');await p.locator('#sheet button',{hasText:'Triad'}).click();await p.waitForTimeout(300);s=await S();ok(w+'grown from a key color',s.p&&s.p.length===20,s.p&&s.p.length);
await p.click('text=Use another palette');await p.locator('#sheet button',{hasText:'Commodore 64'}).click();await p.waitForTimeout(300);s=await S();ok(w+'old machine',s.p&&s.p.length===16);
await p.evaluate(()=>document.querySelector('#bExport').click());const row=p.locator('.ex',{hasText:'Low-poly pack'});await row.waitFor();ok(w+'export names the palette',/Commodore 64/.test(await row.textContent()));await row.locator('button').click();await p.waitForFunction(()=>window.saved);const v=await p.evaluate(()=>saved);ok(w+'saved with models and palette files',v.slice(1).every(Boolean),v.join());
ok(w+'no errors',!p.errs.length,p.errs.join());await p.shut()}
console.log(bad?bad+' FAILED':'all ok');process.exit(bad?1:0)})();
