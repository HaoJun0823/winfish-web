// SPDX-License-Identifier: AGPL-3.0-only
import {Widget,type Renderer,ResourceManager} from 'poplib-web';
import {WinFishApp} from './WinFishApp.js';
import {TitleScreen} from './screens/TitleScreen.js';
import {GameSelector,type SelectorAction,type SelectorProfile} from './screens/GameSelector.js';
import {NoticeDialog} from './screens/NoticeDialog.js';
export interface ClassicGameOptions{
  playerName?:string;
  playSample?:(id:number)=>void;
  onStatus?:(message:string)=>void;
  onScreen?:(screen:'title'|'selector')=>void;
  random?:()=>number;
}
/** First faithful-screen milestone. No Board simulation or save/profile port yet. */
export class ClassicGame extends WinFishApp{
  readonly profile:SelectorProfile;
  private title:TitleScreen|null=null;
  private current:Widget|null=null;
  private modal:NoticeDialog|null=null;
  private booting=false;private booted=false;
  constructor(renderer:Renderer,readonly resources:ResourceManager,private readonly options:ClassicGameOptions={}){
    super(renderer,resources);
    if(renderer.width!==640||renderer.height!==480)throw new Error('Classic game requires logical 640x480');
    this.profile={name:options.playerName??'Player',tank:1,level:1,finishedGame:false,shells:0};
  }
  private click=()=>{const id=this.resources.GetSound('SOUND_BUTTONCLICK');if(id>=0)this.options.playSample?.(id);};
  private setScreen(screen:Widget):void{
    if(this.current)this.mWidgetManager.RemoveWidget(this.current);
    this.current=screen;this.mWidgetManager.AddWidget(screen);
  }
  async Boot(onTitle?:()=>void):Promise<void>{
    if(this.booting||this.booted)throw new Error('ClassicGame already initialized');
    this.booting=true;
    try{
      if(!await this.LoadResourceManifest()||!await this.LoadInitResources())
        throw new Error(this.resources.GetErrorText());
      if(!await this.resources.LoadImage('IMAGE_STINKY'))throw new Error(this.resources.GetErrorText());
      this.title=new TitleScreen(this.resources,()=>this.showSelector(),this.click);
      this.setScreen(this.title);this.options.onScreen?.('title');onTitle?.();
      const groups=['Register','LoadingThread'];
      const total=groups.reduce((sum,group)=>sum+this.resources.GetNumResources(group),0);
      let done=0;
      for(const group of groups){
        if(!await this.resources.LoadResources(group,{onProgress:p=>{
          this.title?.SetLoadingProgress((done+p.loaded)/Math.max(1,total));
        }}))throw new Error(this.resources.GetErrorText());
        done+=this.resources.GetNumResources(group);
      }
      this.booted=true;this.title.SetLoadingProgress(1,true);
      this.options.onStatus?.('Classic resources loaded. Select Play.');
    }finally{this.booting=false;}
  }
  private showSelector():void{
    if(!this.booted)return;
    this.setScreen(new GameSelector(this.resources,this.profile,a=>this.select(a),this.click,this.options.random));
    this.options.onScreen?.('selector');this.options.onStatus?.('Classic mode selector. Gameplay is not ported yet.');
  }
  private select(action:SelectorAction):void{
    if(action==='time-trial'&&this.profile.tank<2&&!this.profile.finishedGame){
      this.notice('Not Yet!',"You'll need to complete a tank in Adventure Mode before this option becomes available.");return;
    }
    if(action==='challenge'&&!this.profile.finishedGame){
      this.notice('Not Yet!',"You'll need to beat Adventure Mode before this option becomes available.");return;
    }
    this.notice('Web port preview',`${action.replaceAll('-',' ')} is not implemented yet.`);
    this.options.onStatus?.(`Selected ${action}; original game logic is pending.`);
  }
  private notice(title:string,message:string):void{
    if(this.modal)return;
    this.modal=new NoticeDialog(this.resources,title,message,()=>{
      if(this.modal)this.mWidgetManager.RemoveWidget(this.modal);this.modal=null;this.click();
    });
    this.modal.mZOrder=100;this.mWidgetManager.AddWidget(this.modal);
  }
}
