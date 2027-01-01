// an answer that cannot be read at all is asked for once more, and only once
(async()=>{const {open}=require('./shot');const p=await open({}),J=(f,a)=>p.evaluate(f,a);let bad=0;const ok=(n,c,x)=>{if(!c)bad++;console.log(c?'ok  ':'BAD ',n,x===undefined?'':JSON.stringify(x))};
await p.click('#bProj');await p.click('#shB >> text=New project');await p.click('#sheet >> text=Empty');await p.waitForTimeout(400);
await J(()=>{window.calls=[];window.A=['{"commands":[{"op":"add" "shape":"box"','{"commands":[{"op":"add","shape":"box","name":"Box"}],"say":"A box."}','{"commands":[]}'];marfaState.sample=Object.assign(async t=>{calls.push(t);return{text:A[Math.min(calls.length,A.length)-1]}},{limits:async()=>({images:0})})});
const ask=async t=>{await p.click('[data-m=ask]').catch(()=>{});await p.fill('#askI',t);await p.click('#askGo');await p.waitForFunction(()=>document.querySelector('#askGo').textContent==='Build',null,{timeout:40000});await p.waitForTimeout(300)};
await ask('A box');const r=await J(()=>({parts:marfaState.doc.parts.map(x=>x.name),last:calls[1]&&calls[1].slice(-260),e:marfaState.asklog.mem[0]}));
ok('the second answer is built',r.parts.join()==='Box',r.parts);ok('it is told why',/could not be read/.test(r.last),r.last);ok('the log keeps the unreadable one',r.e.rounds[0].unread&&r.e.rounds[0].again&&r.e.status==='done',r.e.status);
await J(()=>{calls.length=0;A=['{"commands":[{"op" "x"']});await ask('Another box');const q=await J(()=>({n:calls.length,s:marfaState.asklog.mem[0].status,parts:marfaState.doc.parts.length}));ok('it stops after the second try',q.n===2&&q.parts===1,q);
console.log(bad?bad+' BAD':'all good');await p.context().browser().close().catch(()=>{});process.exit(bad?1:0)})();
