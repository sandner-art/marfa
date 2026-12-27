(async()=>{const {open}=require('./shot');const S=(p,n)=>p.screenshot({path:'/tmp/'+n+'.png'});let p=await open();
const empty=async()=>{await p.click('#bProj');await p.click('#shB >> text=New project');await p.click('#sheet >> text=Empty');await p.waitForTimeout(250);await p.click('[data-m=draw]');await p.waitForTimeout(350)};
await empty();await p.touch([[[210,250]],[[300,300]],[[330,400]],[[260,480]],[[280,560]],[[300,600]]],6);await S(p,'a');
await empty();await p.click('text=Spin');await p.waitForTimeout(450);await p.touch([[[204,250]],[[290,290]],[[320,400]],[[240,480]],[[280,560]],[[202,565]]],6);await S(p,'b');
await empty();await p.click('text=Slab');await p.waitForTimeout(450);await p.touch([[[100,300]],[[300,300]],[[300,400]],[[200,400]],[[200,550]],[[100,550]],[[100,306]]],8);await S(p,'c');
await empty();await p.waitForTimeout(450);const c=[];for(let i=0;i<=24;i++)c.push([[200+100*Math.cos(i*.26),400+(70+30*Math.sin(i*.52))*Math.sin(i*.26)]]);await p.touch(c,2);await S(p,'d');
// hole, edge loop, whole part, undo/redo, replay
await p.click('#bProj');await p.click('#shB >> text=New project');await p.click('#sheet >> text=Block');await p.waitForTimeout(500);const P=q=>p.evaluate(q=>marfaState.view.project(q),q);
await p.touch([[await P([.2,.5,.1])]]);await p.click('text=Hole');await p.waitForTimeout(300);await S(p,'e');
let e=await p.evaluate(()=>{marfaState.sel=null;const v=marfaState.view,w=[...v.parts.values()][0],c=w.t.chains,b=w.t.base;let best=null;c.forEach((ch,i)=>{const s=v.project([0,1,2].map(d=>w.pos[3*ch[4]+d]));const h=v.pick(s[0],s[1],true);if(h&&h.kind==='edge'&&!best)best=s});return best});
await p.touch([[e]]);console.log('edge',await p.evaluate(()=>marfaState.sel));await p.click('text=Loop across');await p.touch([[e],[[e[0]+15,e[1]+10]]]);console.log(await p.evaluate(()=>JSON.stringify(marfaState.hist.at(-1))));await S(p,'f');
await p.touch([[await P([.8,-.2,.3])]]);await p.touch([[await P([.8,-.2,.3])]]);await p.touch([[await P([.8,-.2,.3])]]);console.log('grow',await p.evaluate(()=>JSON.stringify(marfaState.sel)));await S(p,'g');
await p.evaluate(()=>{window.h=JSON.stringify(marfa.save().parts);});await p.click('#bUndo');await p.click('#bUndo');await p.click('#bRedo');await p.click('#bRedo');
console.log('undo/redo',await p.evaluate(()=>h===JSON.stringify(marfa.save().parts)),'replay',await p.evaluate(()=>{const r=Core.run(Core.newDoc(),marfaState.hist);return [r.errors.length,JSON.stringify(Core.save(r.doc).parts.map(q=>q.P))===JSON.stringify(marfa.save().parts.map(q=>q.P))]}));
await p.reload();await p.waitForFunction(()=>window.marfaState&&marfaState.view);console.log('restored',await p.evaluate(()=>marfaState.doc.parts.map(q=>q.name)));console.log('errs',p.errs);await p.shut()})()
