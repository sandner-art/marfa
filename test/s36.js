/* the final check gets close-ups next to the four views, and the view comes back as it was */
const {open}=require('./shot'),fs=require('fs');let bad=0;const ok=(n,v,x='')=>{if(!v)bad++;console.log(v?'ok  ':'BAD ',n,v?'':x)};
(async()=>{const p=await open({desk:true});p.setDefaultTimeout(60000);
await p.evaluate(()=>marfa.run([{op:'new'},{op:'add',shape:'box',name:'Body',size:[.3,.5,1.6],at:[0,.25,0],sharp:10},{op:'pocket',at:[.15,.25,.4],size:[.5,.12],round:true,depth:.04,name:'Slot'},{op:'pocket',at:[0,.25,.8],size:[.16,.16],round:true,depth:.2,name:'Bore'}]));
await p.waitForTimeout(1500);
const r=await p.evaluate(async()=>{const v=marfaState.view,a=JSON.stringify([v.o,v.w,v.h]),b=await v.closeups(),u=await new Promise(k=>{const f=new FileReader;f.onload=()=>k(f.result);f.readAsDataURL(b)}),i=new Image;i.src=u;await i.decode();return {u,w:i.width,h:i.height,same:a===JSON.stringify([v.o,v.w,v.h])}});fs.writeFileSync('/tmp/s36.jpg',Buffer.from(r.u.split(',')[1],'base64'));ok('four large pictures',r.w===1280&&r.h===1280);ok('the view is as before',r.same);
await p.context().browser().close();console.log(bad?bad+' FAILED':'all fine');process.exit(bad?1:0)})().catch(e=>{console.log('BAD',e.message);process.exit(1)});
