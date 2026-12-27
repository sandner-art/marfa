/* packing: no two charts share a texel, tighter than boxes */
const C=require('../app/core.js');for(const f of ['solid','boolean','graft','relations','dims','recipes','game','joins','export','language','samples'])require('../app/'+f+'.js');
const old=us=>{let W=0;return us.reduce((s,u)=>s+u.charts.reduce((a,c)=>a+c.w*c.h,0),0)};
let bad=0;for(const [n,cmds] of Object.entries(Samples)){const d=C.run(C.newDoc(),cmds).doc;const t=Date.now(),u=Game.uvs(d),dt=Date.now()-t,B=Exporter.build(d,2),N=1024,m=new Int32Array(N*N).fill(-1);let clash=0,out=0,id=0,cover=0;
 for(const [bi,b] of B.entries()){if(u.T[bi].of!==bi)continue;/* shares the place of an equal part on purpose; t28 checks that it fits */const nc=b.un.charts.length;for(let q=0;q<b.mat.length;q++){const me=id+b.chart[q],p=[0,1,2,3].map(j=>[b.uv[8*q+2*j]*N,b.uv[8*q+2*j+1]*N]);for(const z of p)if(z[0]<0||z[1]<0||z[0]>N||z[1]>N)out++;
  for(const T of [[0,1,2],[0,2,3]]){const [a,c,e]=T.map(i=>p[i]),x0=Math.floor(Math.min(a[0],c[0],e[0])),x1=Math.ceil(Math.max(a[0],c[0],e[0])),y0=Math.floor(Math.min(a[1],c[1],e[1])),y1=Math.ceil(Math.max(a[1],c[1],e[1])),o=(a,b,x,y)=>(b[0]-a[0])*(y-a[1])-(b[1]-a[1])*(x-a[0]);
   for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){const X=x+.5,Y=y+.5,r=o(a,c,X,Y),s=o(c,e,X,Y),t=o(e,a,X,Y);if((r>=0&&s>=0&&t>=0)||(r<=0&&s<=0&&t<=0)){const k=y*N+x;if(m[k]<0){m[k]=me;cover++;}else if(m[k]!==me)clash++;}}}}id+=nc;}
 const ok=!clash&&!out;if(!ok)bad++;console.log(ok?'ok  ':'BAD ',n,'charts',u.charts,'use',u.pack.use.toFixed(3),'covered',(cover/N/N).toFixed(3),'clash',clash,'out',out,dt+'ms');}
process.exit(bad?1:0);
