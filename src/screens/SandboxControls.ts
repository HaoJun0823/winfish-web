// SPDX-License-Identifier: AGPL-3.0-only
import {Widget,DialogButton,Graphics,ResourceManager,Color,Rect,type ButtonListener} from 'poplib-web';
import {lt} from '../i18n/Localizer.js';
import {SANDBOX_FISH,SANDBOX_PETS,SANDBOX_ALIENS,type SandboxAction} from '../gameplay/Sandbox.js';
export class SandboxControls extends Widget implements ButtonListener{
 private actions=new Map<number,SandboxAction>();
 constructor(private readonly res:ResourceManager,private readonly act:(action:SandboxAction)=>void,private readonly close:()=>void){
  super();this.Resize(0,0,640,480);this.mZOrder=100;
  const image=res.GetImageThrow('IMAGE_DIALOGBUTTON'),cw=Math.trunc(image.mWidth/3),ch=image.mHeight;
  const add=(id:number,label:string,x:number,y:number,w:number,action?:SandboxAction)=>{
   const b=new DialogButton(image,id,this);b.mLabel=lt(res,label);b.mDoFinger=true;
   b.mNormalRect=new Rect(0,0,cw,ch);b.mOverRect=new Rect(cw,0,cw,ch);b.mDownRect=new Rect(cw*2,0,cw,ch);
   const font=res.GetFontThrow('FONT_JUNGLEFEVER10OUTLINE');b.SetFont(font.StringWidth(b.mLabel)>w-8?res.GetFontThrow('FONT_TINY'):font);b.SetColor(0,new Color(0xffff64));b.SetColor(1,Color.White);
   b.Resize(x,y,w,28);this.AddWidget(b);if(action)this.actions.set(id,action);
  };
  const group=(labels:readonly string[],kind:'fish'|'pet'|'alien',base:number,y:number)=>{
   labels.forEach((name,id)=>add(base+id,name,25+(id%6)*99,y+Math.floor(id/6)*31,96,{kind,id}));
  };
  group(SANDBOX_FISH,'fish',100,62);group(SANDBOX_PETS,'pet',200,149);group(SANDBOX_ALIENS,'alien',300,296);
  add(401,'Previous backdrop',25,379,180,{kind:'background',delta:-1});
  add(402,'Next backdrop',217,379,180,{kind:'background',delta:1});
  add(0,'Back',421,379,185);
 }
 override Draw(g:Graphics){
  g.SetColor(new Color(0,0,0,150));g.FillRect(0,0,640,480);
  g.DrawImageBox(new Rect(12,12,616,435),this.res.GetImageThrow('IMAGE_DIALOG'));
  g.SetFont(this.res.GetFontThrow('FONT_JUNGLEFEVER10OUTLINE'));g.SetColor(new Color(0xffe66a));
  for(const [label,y] of [['Sandbox — fish',49],['Pets',136],['Aliens',283]] as const)g.DrawString(lt(this.res,label),25,y);
  g.SetColor(Color.White);g.DrawString(lt(this.res,'Sandbox changes are not saved.'),25,430);
 }
 ButtonDepress(id:number){const action=this.actions.get(id);if(action)this.act(action);else if(id===0)this.close();}
}
