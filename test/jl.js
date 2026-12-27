const C=require('../app/core.js');for(const f of ['solid','boolean','graft','relations','dims','recipes','game','joins'])globalThis[({solid:'Solid',boolean:'Boolean3',graft:'Graft',relations:'Relations',dims:'Dims',recipes:'Recipes',game:'Game',joins:'Joins'})[f]]=require('../app/'+f+'.js');
module.exports=C;
