// SPDX-License-Identifier: AGPL-3.0-only
// Audit actual loaded resource dimensions when a legal resource pack
// is available. This is a source-addressability contract, not a claim
// about the original image files or pixel appearance.
const raw=(width,height,source)=>({width,height,source});
const cells=(count,source,clip)=>({count,source,clip});
export const requirements=Object.freeze({
 SMALLDIE:raw(800,400,'DeadFish::Draw (ordinary guppy/Oscar)'),
 HUNGRYBREEDER:raw(800,720,'DeadFish::Draw (three breeder sizes)'),
 ULTRA:raw(1600,640,'DeadFish::Draw (Ultra)'),
 BILATERUS:raw(800,640,'BilaterusBone::DrawBone / DrawBoneHelper'),
 BALROG:raw(1600,160,'DeadAlien::Draw'),
 DESTRUCTOR:raw(1600,160,'DeadAlien::Draw'),
 ULYSSES:raw(1600,160,'DeadAlien::Draw'),
 PSYCHOSQUID:raw(1600,160,'DeadAlien::Draw'),
 MISSILE:raw(1280,80,'Missle::DrawHelper (16 directions)'),
 WARPHOLE:cells(18,'Warp::Draw',[80,220]),
 WARPGLOW:cells(18,'Warp::Draw',[100,220]),
 LASERS:{cols:14,rows:6,source:'Shot::Update/Draw (live age 1..14)',clip:[80,80]},
 CHOMP:cells(5,'Shot::Update/Draw (type 1)',[50,30]),
 EXPLOSION:cells(9,'Shot::Update/Draw (type 3)',[80,80]),
 EXPLOSIONSMALL:cells(9,'Shot::Update/Draw (type 4)',[60,60]),
 EXPLOSIONTINY:cells(9,'Shot::Update/Draw (type 5)',[80,80]),
 SMOKETINY:cells(19,'Shot::Update/Draw (type 6)',[40,40]),
 SMOKESMALL:cells(19,'Shot::Update/Draw (type 7)',[60,60]),
 SMOKEMISSILE:cells(9,'Shot::Update/Draw (type 8)',[40,40])
});
export function auditNativeWidgetAtlases(getImage){
 const items=[];
 for(const [name,requirement] of Object.entries(requirements)){
  const id='IMAGE_'+name,im=getImage(id);
  if(!im){items.push({id,requirement,status:'missing'});continue;}
  const {mWidth:width,mHeight:height,mNumCols:cols,mNumRows:rows}=im;
  const valid=[width,height,cols,rows].every(n=>Number.isSafeInteger(n)&&n>0);
  const cellWidth=valid?Math.trunc(width/cols):0,cellHeight=valid?Math.trunc(height/rows):0;
  const addressable=valid&&(requirement.width!==undefined?
   width>=requirement.width&&height>=requirement.height:
   cellWidth>0&&cellHeight>0&&(requirement.count!==undefined?cols*rows>=requirement.count:cols>=requirement.cols&&rows>=requirement.rows));
  const clipped=!!requirement.clip&&(cellWidth>requirement.clip[0]||cellHeight>requirement.clip[1]);
  items.push({id,requirement,width,height,cols,rows,cellWidth,cellHeight,clipped,
   status:addressable?'addressable':'insufficient'});
 }
 const missing=items.filter(r=>r.status==='missing').length,insufficient=items.filter(r=>r.status==='insufficient').length;
 return {scope:'Source rectangle/cel addressability; no pixel or texture identity guarantee',
  status:!missing&&!insufficient?'addressable':missing===items.length?'missing-resources':'incomplete',checked:items.length,missing,insufficient,items};
}
