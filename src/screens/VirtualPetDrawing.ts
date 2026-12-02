// SPDX-License-Identifier: AGPL-3.0-only
// Row/phase mapping from OtherTypePet.cpp and FishTypePet.cpp.
// Steering still uses the virtual model, not native C++ physics.
import {Color,Graphics,Rect,type ResourceManager} from 'poplib-web';
import {PET_ART} from '../gameplay/Tank1Model.js';
import type {VirtualTankModel} from '../gameplay/VirtualTank.js';

export function virtualPetPose(model:VirtualTankModel,slot:number){
 const d=model.data,id=slot===19?d.prestoForm:slot,t=d.petTimers[slot],st=model.petRuntime(slot);
 const [x,y,direction]=model.petPosition(slot),turn=st?.turn??0,battle=!!d.combat.alien;
 let mirror=direction,frame=Math.floor(d.tick/2)%10,row=0;
 if(turn){frame=Math.max(0,9-Math.trunc(Math.abs(turn)/2));mirror=turn>0;row=1;}
 if(id===1){
  frame=t<1224?Math.abs(d.tick%19-9):t<1234?t-1224:t<1440?9:Math.max(0,1449-t);
  const collected=st?.nikoCollected??(t>=1234&&!d.shells.some(c=>c.nikoSlot===slot&&!c.pickedUp));
  row=t<1224?0:t<1234?1:collected?2:1;mirror=false;
 }else if(id===0&&(st?.hide??0)>0){row=2;frame=st!.hide!;}
 else if(id===2){row=(battle?2:0)+(turn?1:0);}
 else if(id===3){
  const left=(st?.birthInterval??930)-t;
  if(turn)row=2;
  else if(left<200&&left>0){
   row=left>190||left<5?3:1;
   if(row===3)frame=left>190?Math.trunc((200-left)/2):10-left;
  }
 }else if(id===4&&!turn&&st?.spit){row=2;frame=10-st.spit;}
 else if(id===5){row=0;mirror=false;const a=d.tick%40;frame=a<7?Math.floor(a/2):a<16?4:Math.floor(a/4);}
 else if(id===6&&!turn){const a=d.tick%20;frame=a<10?a:19-a;}
 else if(id===7){row=st?.vx===0||!battle?1:0;mirror=false;}
 else if(id===14){row=st?.skillPose?1:0;mirror=false;if(st?.skillPose)frame=Math.floor(st.skillPose/2);}
 else if(id===8){row=turn?2:t>=1300?1:0;}
 else if(id===9&&st?.guardTicks){
  const t=st.guardTicks;row=2;
  frame=!st.guarding&&t>20?9-Math.trunc((29-t)/2):st.guarding&&t>110?9-Math.trunc((119-t)/2):t<11?9-Math.trunc((t-1)/2):5;
 }
 else if(id===10&&!turn)frame=Math.floor(d.tick/8)%10;
 else if(id===17&&!turn&&st?.gashBite){row=2;frame=st.gashBite;}
 else if(id===20&&!turn){row=0;frame=Math.floor(d.tick/4)%10;}
 else if(id===22){
  const open=st?.guardTicks??(battle?10:0);
  if(battle&&open<10||!battle&&open>0){row=5;frame=open;}
  else if(battle&&st?.skillPose){row=4;frame=st.skillPose;}
  else if(battle)row=turn?3:2;
 }
 else if(id===23&&!turn&&st?.walterTicks){
  const a=st.walterTicks;row=2;frame=a>=30?9-Math.trunc((a-21)/2):a>=10?4:Math.floor(a/2);
 }
 return {id,x:Math.trunc(x),y:Math.trunc(y),frame:Math.max(0,Math.min(9,frame)),row,mirror};
}

export function drawVirtualPet(g:Graphics,res:ResourceManager,model:VirtualTankModel,slot:number){
 const {id,x,y,frame,row,mirror}=virtualPetPose(model,slot);
 const d=model.data,st=model.petRuntime(slot),im=(name:string)=>res.GetImageThrow('IMAGE_'+name);
 const image=im(PET_ART[id]),src=image.GetCelRect(frame,row);
 g.DrawImageMirror(image,x,y,src,mirror);
 const pulse=Math.abs((d.tick%20)/10-1),overlay=(art:string,color:Color)=>{
  g.PushState();g.SetDrawMode(Graphics.DRAWMODE_ADDITIVE);g.SetColorizeImages(true);g.SetColor(color);
  g.DrawImageMirror(im(art),x,y,im(art).GetCelRect(frame,row),mirror);g.PopState();
 };
 if(id===1&&slot===1&&d.background===3)g.DrawImage(im('NIKOTOWER'),x+4,y+67);
 if(id===11&&(st?.outputInterval??1080+id*13)-d.petTimers[slot]<50)overlay('SHRAPNEL',new Color(255,255,255,Math.floor(pulse*255)));
 if(id===12&&d.combat.alien)overlay('GUMBOLIGHT',new Color(255,255,0,Math.floor(pulse*255)));
 if(id===16&&(d.petTimers[slot]>=3000||st?.ampCool&&!d.combat.alien)){
  const clicks=st?.ampClicks??0;overlay('AMPCHARGE',new Color(255,clicks===2?100:clicks===1?200:255,clicks?100:200,Math.min(255,Math.floor(pulse*510))));
 }
 if(id===18)overlay('HALO',new Color(255,255,255,Math.floor(pulse*255)));
 if(slot===19&&st?.morph){
  g.PushState();g.SetDrawMode(Graphics.DRAWMODE_ADDITIVE);g.SetColorizeImages(true);g.SetColor(new Color(0xafafaf));
  g.DrawImageMirror(im('PRESTO'),x,y,new Rect(Math.floor((20-st.morph.ticks)/2)*80,160,80,80),mirror);g.PopState();
 }

}

export function drawVirtualPetNotes(g:Graphics,res:ResourceManager,model:VirtualTankModel){
 const d=model.data;
 for(const slot of d.pets){
  if((slot===19?d.prestoForm:slot)!==8)continue;
  const st=model.petRuntime(slot),t=d.petTimers[slot];
  if(st?.noteX!==undefined&&st.noteY!==undefined&&t>=1300&&t<1400){
   const yy=st.noteY-(t-1300);
   if(yy>=50)g.DrawImageCel(res.GetImageThrow('IMAGE_MISCITEMS'),Math.trunc(st.noteX),Math.trunc(yy),1);
  }
 }
}
