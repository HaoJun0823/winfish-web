// SPDX-License-Identifier: AGPL-3.0-only
import {Widget,type Renderer,ResourceManager} from 'poplib-web';
import {WinFishApp} from './WinFishApp.js';
import {TitleScreen} from './screens/TitleScreen.js';
import {GameSelector,type SelectorAction,type SelectorProfile} from './screens/GameSelector.js';
import {NoticeDialog} from './screens/NoticeDialog.js';
import {TankMenu} from './screens/TankMenu.js';
import {Board} from './gameplay/Board.js';
import type {TankEvent} from './gameplay/Tank1Model.js';
export interface ClassicGameOptions{
  playerName?:string;
  playSample?:(id:number)=>void;
  onStatus?:(message:string)=>void;
  onScreen?:(screen:'title'|'selector'|'board')=>void;
  random?:()=>number;
}
/** Classic screens and the first playable Adventure tank. Native profiles/saves and later levels are pending. */
export class ClassicGame extends WinFishApp{
  readonly profile:SelectorProfile;
  private title:TitleScreen|null=null;
  private current:Widget|null=null;
  private modal:Widget|null=null;
  private board:Board|null=null;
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
    this.board=null;
    this.setScreen(new GameSelector(this.resources,this.profile,a=>this.select(a),this.click,this.options.random));
    this.options.onScreen?.('selector');this.options.onStatus?.('Classic mode selector. Adventure Tank 1-1 is available.');
  }
  private select(action:SelectorAction):void{
    if(action==='adventure'){this.startTank();return;}
    if(action==='time-trial'&&this.profile.tank<2&&!this.profile.finishedGame){
      this.notice('Not Yet!',"You'll need to complete a tank in Adventure Mode before this option becomes available.");return;
    }
    if(action==='challenge'&&!this.profile.finishedGame){
      this.notice('Not Yet!',"You'll need to beat Adventure Mode before this option becomes available.");return;
    }
    this.notice('Web port preview',`${action.replaceAll('-',' ')} is not implemented yet.`);
    this.options.onStatus?.(`Selected ${action}; original game logic is pending.`);
  }
  private startTank():void{
    this.closeModal();
    this.board=new Board(this.resources,event=>this.tankEvent(event),()=>this.showTankMenu(),this.options.random);
    this.setScreen(this.board);
    this.options.onScreen?.('board');this.options.onStatus?.('Tank 1-1 — feed your fish, collect coins, buy three egg pieces.');
    this.playSound('BUBBLES');
  }
  private playSound(name:string):void{const id=this.resources.GetSound('SOUND_'+name);if(id>=0)this.options.playSample?.(id);}
  private tankEvent(event:TankEvent):void{
    if(event.kind==='sound'){this.playSound(event.name);return;}
    if(event.kind==='message')return;
    if(event.kind==='loan'){
      this.notice('OUT OF MONEY!',"You've run out of money! Because you're new, we'll float you a loan, but be careful next time!",
        ()=>this.board?.model.acceptLoan(),'Continue');return;
    }
    if(event.kind==='rescue'){
      this.notice('YOUR LAST FISH HAS DIED!',"Normally this would end your game, but this time we'll give you another fish to keep playing! Make sure you keep it well fed!",
        ()=>this.board?.model.acceptRescue(),'Continue');return;
    }
    if(event.kind==='won'){
      this.playSound('HATCH');this.options.onStatus?.('Tank 1-1 completed! HatchScreen and Tank 1-2 are pending.');
      this.notice('LEVEL COMPLETE!', 'Tank 1-1 completed. The next classic milestone is hatching Stinky and Tank 1-2.',
        ()=>this.showSelector(),'Main Menu');
    }
  }
  private closeModal():void{if(this.modal){this.mWidgetManager.RemoveWidget(this.modal);this.modal=null;}}
  private showTankMenu():void{
    if(!this.board||this.modal)return;
    this.board.model.setPaused(true);
    this.modal=new TankMenu(this.resources,action=>{
      this.closeModal();this.click();
      if(action==='resume')this.board?.model.setPaused(false);
      else if(action==='restart')this.startTank();
      else this.showSelector();
    });
    this.mWidgetManager.AddWidget(this.modal);
  }
  private notice(title:string,message:string,after:()=>void=()=>{},label='OK'):void{
    if(this.modal)return;
    this.modal=new NoticeDialog(this.resources,title,message,()=>{
      this.closeModal();this.click();after();
    },label);
    this.modal.mZOrder=100;this.mWidgetManager.AddWidget(this.modal);
  }
}
