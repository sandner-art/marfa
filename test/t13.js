// spun shapes with a foot: the base must not cross itself, the wall must fit or fill in

const C=require('../app/core.js'),S=require('../app/solid.js');let s=7;const R=(a,b)=>{s=(s*16807)%2147483647;return a+(b-a)*s/2147483647};let bad=0,eased=0,worst=1,ms=0,n=40;
for(let i=0;i<n;i++){const f=R(.3,.6),nk=R(.18,.4),h=R(.05,.25),sh=[1,2,3,8,10][Math.floor(R(0,5))],t=R(.03,.13),pr=[[0,0],[f,0,sh],[f*R(.9,1.1),h,R(0,1)<.5?sh:0],[nk,h+R(.05,.2)],[R(.6,1.1),R(.8,1.2)],[R(.5,1),1.6],[R(.3,.5),2.1],[R(.4,.7),2.5,3]].map(q=>q.map(x=>+x.toFixed(3)));const r=C.run({...C.newDoc(),sym:false},[{op:'add',shape:'lathe',segs:[8,12,16][i%3],profile:pr,thickness:t,open:{dir:'+y',tip:true}}]);if(r.errors.length){console.log(r.errors[0].error);continue}const T=Date.now(),x=S.inspect(r.doc.parts[0]);ms=Math.max(ms,Date.now()-T);if(!x.ok){bad++;console.log('BAD',i,t.toFixed(3),x.cross.length,x.folded,JSON.stringify(pr))}if(x.eased)eased++;worst=Math.min(worst,x.wall.min/t)}
console.log({n,bad,eased,worst,ms});
console.log(bad?bad+' BAD':'ALL GOOD');
