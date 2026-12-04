// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {projectedSortMoves} from '../../dist/gameplay/NativeTank4WidgetSchedule.js';
const {WidgetManager,Widget}=await import(pathToFileURL(join(process.argv[3],'dist/widgets.js')).href);
for(const c of JSON.parse(readFileSync(process.argv[2],'utf8'))){
 const mgr=new WidgetManager(640,480);mgr.mNativeLiveOrder=true;mgr.id=0;
 let visited=[],updated=[],fired=false;
 class W extends Widget{
  constructor(id,z,type,crown){super();Object.assign(this,{id,mZOrder:z,type,crown});}
  UpdateAll(frame){if(this.attachedTo(mgr))visited.push(this.id);super.UpdateAll(frame);}
  Update(){updated.push(this.id);if(this.id===c.at&&!fired){fired=true;actions();}}
 }
 const nodes=[mgr,...c.z.map((z,i)=>new W(i+1,z,c.types[i],c.crowns[i]))];
 for(let i=1;i<nodes.length;i++)if(c.parent[i-1]>=0)nodes[c.parent[i-1]].AddWidget(nodes[i]);
 const sort=()=>{
  const list=t=>nodes.slice(1).filter(x=>x.mParent===mgr&&x.type===t);
  const moves=projectedSortMoves({overlay1:list(1)[0],dead:list(2),pentas:list(3),grubbers:list(4),
   food:list(5),fish:list(6),oscars:list(7),gekkos:list(8),ultras:list(9),breeders:list(10),
   crowns:list(6).filter(x=>x.crown),aliens:list(11),bilaterus:list(12),pets:list(13),
   missiles:list(14),energyBalls:list(15),shots:list(16),coins:list(17),overlay2:list(18)[0]});
  for(const x of moves)mgr.BringToFront(x);
 };
 const actions=()=>{
  for(const [op,owner,target,ref] of c.actions){
   if(op===6){sort();continue;}
   const name=['AddWidget','RemoveWidget','BringToFront','BringToBack','PutBehind','PutInfront'][op];
   nodes[owner][name](nodes[target],nodes[ref]);
  }
 };
 if(c.types[0])sort();
 for(let frame=1;frame<=2;frame++){
  visited=[];updated=[];mgr.UpdateFrame();
  console.log(JSON.stringify({id:c.id,frame,visited,updated,orders:nodes.map(n=>n.mWidgets.map(w=>w.id)),counts:nodes.map(n=>n.mUpdateCnt)}));
 }
}
