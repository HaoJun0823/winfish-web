import {hasVirtualThreat} from './gameplay/VirtualCombat.js';
import {recordAdventureResult,loadAdventureRecords,saveAdventureRecords,type AdventureRecords} from './gameplay/AdventureRecords.js';
import {HelpScreen} from './screens/HelpScreen.js';
import {bindLocale,localizer,resolveLocale,lt,tr,type Locale} from './i18n/Localizer.js';
// SPDX-License-Identifier: AGPL-3.0-only
import {Widget,type Renderer,ResourceManager,type SampleOptions} from 'poplib-web';
import {captureRun,restoreRun,makeRunRandom,validateLiveRuns,pendingRunEvent,type RunMode,type RunSnapshot} from './gameplay/RunSnapshot.js';
import {Tank1Model} from './gameplay/Tank1Model.js';
import {ClassicCodeInput,classicExtras,setClassicExtras,toggleClassicCode,requestClassicBubbles,showClassicExtraNotice,CLASSIC_CODES} from './gameplay/ClassicExtras.js';
import {BUBBULATOR_POS} from './screens/TankAtmosphere.js';
import {canTransferShells} from './gameplay/ProfileManager.js';
import {SandboxModel,SandboxUnlockSequence,sandboxUnlocked,sandboxKey} from './gameplay/Sandbox.js';
import {SandboxControls} from './screens/SandboxControls.js';
import {BonusRound} from './gameplay/BonusRound.js';
import {WinFishApp} from './WinFishApp.js';
import {OptionsDialog} from './screens/OptionsDialog.js';
import {defaultClassicSettings,validateClassicSettings,type ClassicSettings} from './gameplay/ClassicSettings.js';
import {boardMusic,type ClassicMusicName} from './gameplay/ClassicMusic.js';
import type {FishSongLibrary} from './gameplay/FishSongs.js';
import type {FishBiographyCatalog} from './gameplay/VirtualBiography.js';
import {VirtualTankModel,VIRTUAL_NAMES,type VirtualOffer} from './gameplay/VirtualTank.js';
import {VirtualTankScreen,VirtualStoreScreen,VirtualFishScreen,VirtualOptionsScreen,defaultObservationOptions,type VirtualObservationOptions,type VirtualAction} from './screens/VirtualTankScreens.js';
import {StoryScreen} from './screens/StoryScreen.js';
import {challengeTankUnlocked,recordChallengeResult,loadChallengeRecords,saveChallengeRecords,unlockChallengeStory,type ChallengeResult} from './gameplay/Challenge.js';
import {TankScreen} from './screens/TankScreen.js';
import {HighScoreScreen} from './screens/HighScoreScreen.js';
import {loadTrialRecords,saveTrialRecords,recordTrialResult,trialTankUnlocked,type TrialTank,type TrialResult,type TrialRecords} from './gameplay/TimeTrial.js';
import {TitleScreen} from './screens/TitleScreen.js';
import {prepareTitleMask,prepareTankMasks} from './screens/BackgroundMasks.js';
import {GameSelector,type SelectorAction} from './screens/GameSelector.js';
import {NoticeDialog} from './screens/NoticeDialog.js';
import {TankMenu} from './screens/TankMenu.js';
import {Board} from './gameplay/Board.js';
import type {TankEvent,AdventureLevel} from './gameplay/Tank1Model.js';
import {PetsScreen} from './screens/PetsScreen.js';
import {BonusRoundScreen} from './screens/BonusRoundScreen.js';
import {BonusResultsScreen} from './screens/BonusResultsScreen.js';
import {PrestoDialog} from './screens/PrestoDialog.js';
import {InterludeScreen} from './screens/InterludeScreen.js';
import {HatchScreen} from './screens/HatchScreen.js';
import {loadProfile,saveProfile,completeLevel,completeBonus,completeBoss,recordBossLoss,beginBonusAdventure,beginLevelBonus,completeRepeatBoss,bonusItem,purchaseBonus,petLimit,type ClassicProfile,type ProfileStorage} from './gameplay/Profile.js';
export interface ClassicGameOptions{
  playerName?:string;
  persistRuns?:boolean;
  openProject?:()=>void;
  cursorAvailable?:()=>boolean;
  language?:Locale;
  playSample?:(id:number,options?:SampleOptions)=>void;
  stopSampleGroup?:(group:string)=>void;
  stopSamples?:()=>void;
  onMusic?:(cue:ClassicMusicName|null)=>void;
  onAudioPause?:(paused:boolean)=>void;
  onMusicPause?:(paused:boolean)=>void;
  onSettings?:(settings:ClassicSettings)=>void;
  toggleFullscreen?:()=>void;
  fishSongs?:FishSongLibrary;
  onStatus?:(message:string)=>void;
  onScreen?:(screen:'title'|'selector'|'board'|'hatch'|'pets'|'bonus'|'ending'|'bonus-results'|'tank-select'|'hall-of-fame'|'help'|'story'|'virtual-tank'|'virtual-store'|'virtual-fish'|'virtual-options'|'virtual-observe')=>void;
  random?:()=>number;
  storyText?:readonly string[];
  storyTextLocale?:Locale;
  fishBios?:FishBiographyCatalog;
  now?:()=>number;
  requestFishName?:(initial:string,complete:(name:string|null)=>void)=>void;
  requestShellTransfer?:()=>void;
  storage?:ProfileStorage;
}
/** Classic Adventure Tank 1 through Tank 5-1, pet hatching, and browser-local progression checkpoints. */
export class ClassicGame extends WinFishApp{
  readonly profile:ClassicProfile;
  readonly trialRecords:TrialRecords;
  readonly challengeRecords:TrialRecords;
  readonly adventureRecords:AdventureRecords;
  private helpPage=1;
  private readonly sandboxSequence=new SandboxUnlockSequence();
  private giveSequence='';
  private resetSelectorCodes(){this.sandboxSequence.reset();this.giveSequence='';}
  private readonly classicCodeInput=new ClassicCodeInput();
  private challengeMode=false;
  private trialTank:TrialTank|null=null;
  private title:TitleScreen|null=null;
  private current:Widget|null=null;
  private modal:Widget|null=null;
  private modalResumeBoard:Board|null=null;
  private board:Board|null=null;
  private virtual:VirtualTankModel|null=null;
  private observing=false;
  private backgrounded=false;private hostSettingsOpen=false;private observationSound=true;
  private musicCue:ClassicMusicName|null|undefined;private audioPaused:boolean|undefined;private musicPaused:boolean|undefined;private gameAudioPaused=false;
  private booting=false;private booted=false;
  private closing=false;private closePromise?:Promise<void>;
  private checkOpen(){if(this.closing||this.mShutdown)throw Error('ClassicGame closing or shut down');}
  /** Resource-owning close for the browser host. Stop consumers first;
   * wait for the active ResourceManager operation; release host-owned
   * glyph/audio adapters before destroying the renderer. The first
   * call owns the optional cleanup callback. */
  CloseAsync(beforeRendererDestroy?:()=>void|Promise<void>):Promise<void>{
    if(this.closePromise)return this.closePromise;
    if(this.mShutdown)return Promise.resolve();
    // Publish the terminal operation before invoking any external cleanup.
    // In particular a reentrant host callback must not start a second close.
    let complete!:()=>void,fail!:(error:unknown)=>void;
    this.closePromise=new Promise<void>((resolve,reject)=>{complete=resolve;fail=reject;});
    this.closing=true;
    const errors:unknown[]=[];
    const attempt=(fn:()=>void)=>{try{fn();}catch(error){errors.push(error);}};
    attempt(()=>this.Stop());
    attempt(()=>this.DetachInput());
    attempt(()=>this.mWidgetManager.ReleaseOwnedFonts());
    errors.push(...this.mWidgetManager.fontReleaseErrors);
    const finish=async()=>{
      try{await this.resources.DisposeAsync();}catch(error){errors.push(error);}
      try{await beforeRendererDestroy?.();}catch(error){errors.push(error);}
      // The above already performs AppBase's Stop/input/font phases.
      // Do not repeat fallible release operations through super.Shutdown().
      this.mShutdown=true;
      try{await (this.renderer.destroyAsync??this.renderer.destroy)?.call(this.renderer);}catch(error){errors.push(error);}
      if(errors.length)throw new AggregateError(errors,'ClassicGame close failed');
    };
    void finish().then(complete,fail);
    return this.closePromise;
  }
  override Shutdown():void{
    if(this.mShutdown)return;
    if(this.booting||this.closing)throw Error('Use CloseAsync while ClassicGame is loading or closing');
    super.Shutdown();
  }
  override Init():void{this.checkOpen();super.Init();}
  override Start():void{this.checkOpen();super.Start();}
  override BindInput(canvas:HTMLCanvasElement):void{this.checkOpen();super.BindInput(canvas);}
  override DrawFrame():void{if(!this.closing&&!this.mShutdown)super.DrawFrame();}
  private lastRunSave=-1;
  constructor(renderer:Renderer,readonly resources:ResourceManager,private readonly options:ClassicGameOptions={}){
    super(renderer,resources);
    if(renderer.width!==640||renderer.height!==480)throw new Error('Classic game requires logical 640x480');
    this.profile=loadProfile(options.playerName??'Player',options.storage);
    bindLocale(resources,resolveLocale(this.profile.settings?.language,resolveLocale(options.language)));
    this.adventureRecords=loadAdventureRecords(options.storage);this.trialRecords=loadTrialRecords(options.storage);this.challengeRecords=loadChallengeRecords(options.storage);
    this.options.onSettings?.(this.GetSettings());
  }

  GetLanguage():Locale{return localizer(this.resources).locale;}
  GetSettings():ClassicSettings{return {...(this.profile.settings??defaultClassicSettings())};}
  ApplySettings(patch:Partial<ClassicSettings>){
    if(this.closing||this.mShutdown)return;
    const settings=validateClassicSettings({...this.GetSettings(),...patch});this.profile.settings=settings;
    this.syncClassicExtras();
    this.options.onSettings?.({...settings});this.saveCheckpoint();this.syncAudio();
  }
  SetHostSettingsOpen(open:boolean){
    if(this.closing||this.mShutdown||this.hostSettingsOpen===open)return;this.hostSettingsOpen=open;this.resetSelectorCodes();this.classicCodeInput.reset();this.ResetTiming();this.CancelInput();this.syncAudio();
    if(open&&this.options.persistRuns)this.SaveCurrentCheckpoint();
  }
  SetBackgrounded(hidden:boolean){
    if(this.closing||this.mShutdown||this.backgrounded===hidden)return;this.backgrounded=hidden;this.resetSelectorCodes();this.classicCodeInput.reset();this.ResetTiming();this.CancelInput();this.syncAudio();if(hidden&&this.options.persistRuns)this.SaveCurrentCheckpoint();
  }
  private stopFishVoices(){
    for(let i=0;i<20;i++)this.options.stopSampleGroup?.('fish-'+i);
  }
  private virtualSongAudio(enabled=true){
    if(!this.options.fishSongs)return undefined;
    return {library:this.options.fishSongs,note:(id:number,n:import('./gameplay/FishSongs.js').ToneEvent)=>{
      const sample=this.resources.GetSound('SOUND_'+n.sample);
      if(enabled&&sample>=0)this.options.playSample?.(sample,{volume:n.volume,semitones:n.semitones,delayMs:n.delayMs,group:'fish-'+id});
    },stop:(id:number)=>this.options.stopSampleGroup?.('fish-'+id)};
  }
  private syncAudio(){
    if(!this.options.onMusic&&!this.options.onAudioPause&&!this.options.onMusicPause)return;
    const current=this.current;
    const backgroundPause=this.backgrounded&&this.GetSettings().pauseOnBlur;
    const boardPaused=!!(current instanceof Board&&current.model.paused);
    const virtualPaused=current instanceof VirtualTankScreen&&current.paused;
    // Options intentionally allow music and sample previews while gameplay is paused.
    const paused=this.backgrounded||this.observing&&!this.observationSound;
    const musicPaused=paused;
    if(paused!==this.audioPaused){this.audioPaused=paused;this.options.onAudioPause?.(paused);}
    if(musicPaused!==this.musicPaused){this.musicPaused=musicPaused;this.options.onMusicPause?.(musicPaused);}
    const gamePaused=this.hostSettingsOpen||backgroundPause||boardPaused||virtualPaused||this.modal instanceof OptionsDialog;
    if(gamePaused&&!this.gameAudioPaused){this.options.stopSamples?.();this.stopFishVoices();}this.gameAudioPaused=gamePaused;
    let cue:ClassicMusicName|null=null;
    if(current instanceof TitleScreen)cue='tank4';
    else if(current instanceof Board){
      const m=current.model;cue=boardMusic(m.tank,!m.isSandbox&&m.alienTimer<=275&&m.alienTimer>0&&!m.bossDefeated,!!(m.alien||m.boss||m.missiles.length));
    }else if(current instanceof VirtualTankScreen&&!this.observing){
      const d=current.model.data;cue=boardMusic(0,d.attractorOn&&d.combat.timer<=275,hasVirtualThreat(d.combat),true);
    }else if(current instanceof BonusRoundScreen)cue='bonus';
    else if(current instanceof HatchScreen||current instanceof BonusResultsScreen)cue='hatch';
    else if(current instanceof StoryScreen)cue='story';
    else if(current instanceof InterludeScreen)cue=current.mUpdateCnt>=3000?'lullaby':'story';
    else if(current&&!(current instanceof VirtualTankScreen))cue='menu';
    if(cue!==this.musicCue){this.musicCue=cue;this.options.onMusic?.(cue);}
  }
  override UpdateFrame(){
    if(this.closing||this.mShutdown||this.hostSettingsOpen||this.backgrounded&&this.GetSettings().pauseOnBlur)return;
    super.UpdateFrame();this.syncAudio();
    if(this.options.persistRuns){const model=this.activeRun();if(model&&!(model instanceof SandboxModel)&&model.tickCount!==this.lastRunSave&&model.tickCount%180===0)this.SaveCurrentCheckpoint();}
  }
  OpenSettings(fromPause=false){
    if(this.closing||this.mShutdown||this.modal||this.observing||!this.current)return false;
    const board=this.current instanceof Board?this.current:null,virtual=this.current instanceof VirtualTankScreen?this.current:null;
    const wasPaused=board?.model.paused??false,wasVirtualPaused=virtual?.paused??false;
    if(board)board.model.setPaused(true);if(virtual)virtual.paused=true;this.stopFishVoices();
    this.modal=new OptionsDialog(this.resources,()=>this.GetSettings(),patch=>this.ApplySettings(patch),this.click,()=>{
      this.closeModal();
      if(fromPause&&board){this.showTankMenu();}
      else{if(board)board.model.setPaused(wasPaused);if(virtual)virtual.paused=wasVirtualPaused;}
      this.syncAudio();
    },this.options.toggleFullscreen,this.options.cursorAvailable?.()??true);
    this.addModal();this.syncAudio();return true;
  }
  private status(message:string){this.options.onStatus?.(lt(this.resources,message));}
  private click=()=>{const id=this.resources.GetSound('SOUND_BUTTONCLICK');if(id>=0)this.options.playSample?.(id);};
  private syncClassicExtras(){
    const screen=this.current;
    if(screen instanceof Board||screen instanceof VirtualTankScreen||screen instanceof BonusRoundScreen)
      setClassicExtras(screen.model,this.GetSettings().classicExtras??0);
  }
  private setScreen(screen:Widget):void{
    this.resetSelectorCodes();this.classicCodeInput.reset();this.lastRunSave=-1;
    this.stopFishVoices();
    if(this.mWidgetManager.mNativeModal&&this.modal)this.closeModal();
    if(this.current){this.mWidgetManager.RemoveWidget(this.current);if(this.current!==screen)this.mWidgetManager.ReleaseDetachedFonts(this.current);}
    this.mWidgetManager.EnableNativeModal(screen instanceof Board&&screen.model.nativeModalEnabled);
    this.mWidgetManager.EnableNativeCapture(screen instanceof Board&&screen.model.nativeCaptureEnabled);
    this.current=screen;this.syncClassicExtras();this.mWidgetManager.AddWidget(screen);
    if(this.mWidgetManager.mNativeModal)this.mWidgetManager.SetFocus(screen);
    this.syncAudio();
  }
  async Boot(onTitle?:()=>void):Promise<void>{
    this.checkOpen();
    if(this.booting||this.booted)throw new Error('ClassicGame already initialized');
    this.booting=true;
    try{
      const manifest=await this.LoadResourceManifest();this.checkOpen();
      if(!manifest)throw new Error(this.resources.GetErrorText());
      const init=await this.LoadInitResources();this.checkOpen();
      if(!init)throw new Error(this.resources.GetErrorText());
      const stinky=await this.resources.LoadImage('IMAGE_STINKY');this.checkOpen();
      if(!stinky)throw new Error(this.resources.GetErrorText());
      await prepareTitleMask(this.resources);this.checkOpen();
      this.title=new TitleScreen(this.resources,()=>this.showSelector(),this.click);
      this.setScreen(this.title);this.checkOpen();this.options.onScreen?.('title');this.checkOpen();onTitle?.();this.checkOpen();
      const groups=['Register','LoadingThread'];
      const total=groups.reduce((sum,group)=>sum+this.resources.GetNumResources(group),0);
      let done=0;
      for(const group of groups){
        const loaded=await this.resources.LoadResources(group,{onProgress:p=>{
          if(!this.closing&&!this.mShutdown)this.title?.SetLoadingProgress((done+p.loaded)/Math.max(1,total));
        }});this.checkOpen();
        if(!loaded)throw new Error(this.resources.GetErrorText());
        done+=this.resources.GetNumResources(group);
      }
      await prepareTankMasks(this.resources);this.checkOpen();
      this.booted=true;this.title.SetLoadingProgress(1,true);
      this.status('Classic resources loaded. Select Play.');
    }finally{this.booting=false;}
  }
  private showSelector():void{
    if(!this.booted)return;
    if(this.virtual){this.saveCheckpoint();this.virtual=null;}
    this.board=null;this.trialTank=null;this.challengeMode=false;this.sandboxSequence.reset();
    this.setScreen(new GameSelector(this.resources,this.profile,a=>this.select(a),this.click,this.options.random));
    this.options.onScreen?.('selector');this.status(`Classic mode selector. Adventure Tank ${this.profile.tank}-${this.profile.level}${this.profile.finishedGame?' — completed.':' is available.'}`);
  }
  private select(action:SelectorAction):void{
    if(action==='sandbox'){this.startSandbox();return;}
    if(action==='options'){this.OpenSettings();return;}
    if(action==='virtual-tank'){this.enterVirtual();return;}
    if(action==='adventure'){if(this.offerResume('adventure'))return;if(beginBonusAdventure(this.profile))this.saveCheckpoint();this.startTank();return;}
    if(action==='time-trial'&&this.profile.tank<2&&!this.profile.finishedGame){
      this.notice('Not Yet!',"You'll need to complete a tank in Adventure Mode before this option becomes available.");return;
    }
    if(action==='time-trial'){if(!this.offerResume('time-trial'))this.showTrialTanks();return;}
    if(action==='hall-of-fame'){this.setScreen(new HighScoreScreen(this.resources,this.profile,this.trialRecords,()=>this.showSelector(),this.click,this.challengeRecords,this.adventureRecords));this.options.onScreen?.('hall-of-fame');return;}
    if(action==='challenge'&&!this.profile.finishedGame){
      this.notice('Not Yet!',"You'll need to beat Adventure Mode before this option becomes available.");return;
    }
    if(action==='challenge'){if(this.profile.pendingChallengeStory!==undefined)this.showStory(this.profile.pendingChallengeStory as TrialTank);else if(!this.offerResume('challenge'))this.showTrialTanks(true);return;}
    if(action==='quit'){this.options.openProject?.();return;}
    if(action==='help'){this.setScreen(new HelpScreen(this.resources,this.helpPage,()=>this.showSelector(),this.click,p=>{this.helpPage=p;}));this.options.onScreen?.('help');return;}
    this.status(`Selected ${action}; original game logic is pending.`);
  }


  private activeRun(){return this.current instanceof Board?this.current.model:this.current instanceof BonusRoundScreen?this.current.model:null;}
  private runRandom(){return this.options.random??(this.options.persistRuns?makeRunRandom():undefined);}
  private clearRun(mode:RunMode){
    if(!this.profile.liveRuns?.[mode])return;
    delete this.profile.liveRuns[mode];if(!Object.keys(this.profile.liveRuns).length)delete this.profile.liveRuns;
  }
  /** Capture an unfinished run at an update boundary. Terminal events never
   * leave a resumable copy behind. The entire checkpoint is one storage write. */
  SaveCurrentCheckpoint():boolean{
    if(this.closing||this.mShutdown)return false;
    const model=this.activeRun();
    if(model instanceof SandboxModel)return true;
    if(!model||!this.options.persistRuns)return this.saveCheckpoint();
    if(model instanceof Tank1Model&&(model.won||(model as any).waiting==='gameover')||model instanceof BonusRound&&model.finished)return this.saveCheckpoint();
    const mode:RunMode=model instanceof Tank1Model?model.mode:'adventure',previous=this.profile.liveRuns;
    try{
      const live={...previous,[mode]:captureRun(model)};
      this.profile.liveRuns=validateLiveRuns(live,this.profile);
      if(!this.saveCheckpoint()){if(previous)this.profile.liveRuns=previous;else delete this.profile.liveRuns;return false;}
      this.lastRunSave=model.tickCount;return true;
    }catch(e){if(previous)this.profile.liveRuns=previous;else delete this.profile.liveRuns;this.status('Run checkpoint failed: '+String(e));return false;}
  }
  private offerResume(mode:RunMode):boolean{
    const snapshot=this.options.persistRuns&&this.profile.liveRuns?.[mode];
    if(!snapshot)return false;
    const state=snapshot.state,kind=snapshot.kind==='bonus'?'Bonus Round':`Tank ${state.tank}-${state.level}`;
    this.modal=new NoticeDialog(this.resources,'Continue Saved Game?',tr(this.resources,'{0} has a saved game. Continue it? Choose No to start over.',lt(this.resources,kind)),()=>{
      this.closeModal();this.resumeRun(snapshot);
    },'Continue',()=>{
      this.closeModal();
      const previous=this.profile.liveRuns;this.profile.liveRuns={...previous};this.clearRun(mode);
      if(!this.saveCheckpoint()){this.profile.liveRuns=previous;this.notice('Save Error','Could not discard the saved game. Please try again.');return;}
      if(mode==='adventure'){if(beginBonusAdventure(this.profile))this.saveCheckpoint();this.startTank();}
      else this.showTrialTanks(mode==='challenge');
    });
    this.modal.mZOrder=100;this.addModal();return true;
  }
  private resumeRun(snapshot:RunSnapshot){
    const model=restoreRun(snapshot,this.options.random??makeRunRandom(),(name,options)=>this.playSound(name,options));
    if(model instanceof BonusRound){this.startShellBonus(model);return;}
    this.virtual=null;this.trialTank=model.mode==='adventure'?null:model.tank as TrialTank;this.challengeMode=model.mode==='challenge';
    this.board=new Board(this.resources,event=>this.tankEvent(event),()=>this.showTankMenu(),undefined,model.level,model.selectedPets,model.tank,model.bossLosses,model.bonusAdventure,model.unlockedPets,petLimit(this.profile),()=>this.openPresto(),model.mode,model);
    this.setScreen(this.board);this.options.onScreen?.('board');this.status(tr(this.resources,'Restored {0} Tank {1}-{2} at update {3}.',localizer(this.resources).locale==='en'?model.mode:lt(this.resources,model.mode),model.tank,model.level,model.tickCount));
    const pending=pendingRunEvent(model);if(pending)this.tankEvent(pending);
  }

  /** Flush the live virtual aquarium before a local backup or session shutdown. */
  SaveVirtualCheckpoint(){if(this.virtual)this.saveCheckpoint();}
  GetFishBiographyCatalog(){return this.options.fishBios;}
  SetFishBiographyCatalog(catalog:FishBiographyCatalog){this.options.fishBios=catalog;}
  IsObserving(){return this.observing;}
  BeginObservation(options:VirtualObservationOptions={...defaultObservationOptions}){
    if(!this.virtual||this.observing||this.modal||!(this.current instanceof VirtualTankScreen))return false;
    this.SaveVirtualCheckpoint();const clone=JSON.parse(JSON.stringify(this.profile)) as ClassicProfile;
    const frozenTime=this.options.now?.()??Date.now();
    let seed=(clone.virtualTank?.tick??0)>>>0;
    const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
    const preview=new VirtualTankModel(clone,()=>{},random,()=>frozenTime,name=>{if(options.sound)this.playSound(name);},this.virtualSongAudio(options.sound));
    preview.data.attractorOn=false;preview.data.combat.alien=null;preview.data.combat.projectiles=[];delete preview.data.combat.stanleyBall;preview.data.food=preview.data.food.filter(f=>f.diet!=='snot');
    this.observationSound=options.sound;this.observing=true;this.setScreen(new VirtualTankScreen(this.resources,preview,()=>{},()=>{},options,()=>this.EndObservation()));
    this.options.onScreen?.('virtual-observe');this.status('Observation preview - save and wallet unchanged. Click or press Escape to return.');return true;
  }
  EndObservation(){if(!this.observing)return false;this.observing=false;this.showVirtualTank();return true;}
  private enterVirtual(){
    this.closeModal();this.board=null;
    const first=!this.profile.virtualTank;
    this.virtual=new VirtualTankModel(this.profile,()=>this.saveCheckpoint(),this.options.random,this.options.now,name=>this.playSound(name),this.virtualSongAudio());
    this.saveCheckpoint();this.showVirtualTank();
    if(first)this.notice('WELCOME TO VIRTUAL TANK!',"Customize your own aquarium! Buy fish in the Store. Your purchased fish never die. Earn shells in every game mode.");
  }
  private showVirtualTank(){
    this.closeModal();const m=this.virtual;if(!m)return;
    this.setScreen(new VirtualTankScreen(this.resources,m,this.click,a=>this.virtualAction(a)));
    this.options.onScreen?.('virtual-tank');this.status(`Virtual Tank — ${m.data.fish.length}/${m.capacity} fish. Shells: ${this.profile.shells}.`);
  }
  private virtualAction(action:VirtualAction){
    const m=this.virtual;if(!m)return;this.saveCheckpoint();
    if(action==='back'){this.showSelector();return;}
    if(action==='feed'){if(this.current instanceof VirtualTankScreen)this.current.requestFeed();return;}
    if(action==='store'){
      this.setScreen(new VirtualStoreScreen(this.resources,m,this.click,slot=>this.virtualBuy(slot),()=>this.showVirtualTank()));
      this.options.onScreen?.('virtual-store');return;
    }
    if(action==='fish'){
      this.setScreen(new VirtualFishScreen(this.resources,m,this.click,id=>{
        const fish=m.data.fish.find(f=>f.id===id);if(fish)this.askFishName(fish.name,name=>{if(name!==null)m.rename(id,name);});
      },id=>{
        const fish=m.data.fish.find(f=>f.id===id);if(fish)this.virtualConfirm('Sell Fish',`Sell ${fish.name} for ${m.sellPrice(id)} shells?`,()=>m.sell(id));
      },()=>this.showVirtualTank(),(this.options.fishBios?.language??'en')===this.GetLanguage()?this.options.fishBios:undefined));
      this.options.onScreen?.('virtual-fish');return;
    }
    if(action==='tank'){
      this.setScreen(new VirtualOptionsScreen(this.resources,m,this.click,()=>{
        this.virtualConfirm('Sell Backdrop','Sell this backdrop for 10000 shells?',()=>{m.sellBackground();this.virtualAction('tank');});
      },()=>this.showVirtualTank()));
      this.options.onScreen?.('virtual-options');return;
    }
    if(action==='pets'){
      const screen=new PetsScreen(this.resources,this.profile.unlockedPets,ids=>{m.setPets(ids);this.showVirtualTank();},
        ()=>this.showVirtualTank(),this.click,resume=>resume(),m.petLimit,[...m.data.pets]);
      this.setScreen(screen);this.options.onScreen?.('pets');
    }
  }
  private askFishName(initial:string,complete:(name:string|null)=>void){
    if(this.closing||this.mShutdown)return;
    const current=this.current,m=this.virtual;let consumed=false;
    const done=(name:string|null)=>{
      if(consumed)return;consumed=true;
      if(!this.closing&&!this.mShutdown&&this.current===current&&this.virtual===m)complete(name);
    };
    if(this.options.requestFishName)this.options.requestFishName(initial,done);else done(initial);
  }
  private virtualConfirm(title:string,text:string,yes:()=>void){
    if(this.modal)return;
    this.modal=new NoticeDialog(this.resources,title,text,()=>{this.closeModal();yes();},'Yes',()=>this.closeModal());
    this.modal.mZOrder=100;this.addModal();
  }
  private virtualBuy(slot:number){
    const m=this.virtual;if(!m||this.modal)return;const problem=m.purchaseProblem(slot);
    if(problem){this.notice('Fish Emporium',problem);return;}
    const offer:VirtualOffer={...m.data.offers[slot]},day=m.data.day;
    const buy=(name?:string)=>{m.refreshDay();if(day!==m.data.day){this.notice('Fish Emporium','The daily stock has changed. Please select the item again.');return;}if(!m.purchase(slot,name,offer))this.notice('Fish Emporium',m.purchaseProblem(slot,offer)??'Choose a valid fish name.');};
    if(offer.kind==='fish')this.askFishName(offer.name??VIRTUAL_NAMES[offer.species],name=>{if(name!==null)buy(name);});
    else this.virtualConfirm('Confirm Purchase',tr(this.resources,'Buy {0} for {1} shells?',lt(this.resources,m.offerName(offer)),offer.price),()=>buy());
  }
  private showTrialTanks(challenge=false){
    this.closeModal();this.board=null;this.trialTank=null;this.challengeMode=challenge;
    this.setScreen(new TankScreen(this.resources,this.profile,t=>this.startTimeTrial(t),()=>this.showSelector(),this.click,challenge?'challenge':'time-trial',()=>this.showStory()));
    this.options.onScreen?.('tank-select');this.status(`${challenge?'Challenge':'Time Trial'} — choose an unlocked tank.`);
  }
  private startTimeTrial(tank:TrialTank,pets?:readonly number[]){
    if(!(this.challengeMode?challengeTankUnlocked(this.profile,tank):trialTankUnlocked(this.profile,tank)))return;
    this.closeModal();this.trialTank=tank;
    if(this.profile.unlockedPets.length>3&&pets===undefined){
      this.board=null;
      this.setScreen(new PetsScreen(this.resources,this.profile.unlockedPets,chosen=>this.startTimeTrial(tank,chosen),
        ()=>this.showTrialTanks(this.challengeMode),this.click,resume=>{
          this.modal=new NoticeDialog(this.resources,'Select More Pets?',
            `Are you sure you want to continue without selecting ${petLimit(this.profile)} pets?`,
            ()=>{this.closeModal();resume();},'Yes',()=>this.closeModal());
          this.modal.mZOrder=100;this.addModal();
        },petLimit(this.profile)));
      this.options.onScreen?.('pets');return;
    }
    this.board=new Board(this.resources,event=>this.tankEvent(event),()=>this.showTankMenu(),this.runRandom(),5,pets??this.profile.unlockedPets,tank,0,false,this.profile.unlockedPets,petLimit(this.profile),()=>this.openPresto(),this.challengeMode?'challenge':'time-trial');
    this.setScreen(this.board);this.options.onScreen?.('board');this.status(this.challengeMode?`Challenge Tank ${tank} — buy three egg pieces.`:`Time Trial Tank ${tank} — ${this.board.model.trialDuration/60} minutes.`);
    this.playSound('BUBBLES');if(this.options.persistRuns)this.SaveCurrentCheckpoint();
  }
  private startSandbox():boolean{
    if(this.closing||this.mShutdown||!this.booted||!sandboxUnlocked(this.profile)||!(this.current instanceof GameSelector||this.current===this.board&&this.board?.model instanceof SandboxModel))return false;
    this.closeModal();this.virtual=null;this.trialTank=null;this.challengeMode=false;
    // Independent random stream: do not advance an injected adventure RNG.
    const model=new SandboxModel(makeRunRandom());
    this.board=new Board(this.resources,event=>this.tankEvent(event),()=>this.showTankMenu(),undefined,5,[],4,0,true,model.unlockedPets,7,()=>this.openPresto(),'adventure',model,()=>this.openSandboxControls());
    this.setScreen(this.board);this.options.onScreen?.('board');this.status('Sandbox changes are not saved.');this.playSound('BUBBLES');return true;
  }
  private openSandboxControls(){
    const board=this.board;
    if(!board||this.current!==board||!(board.model instanceof SandboxModel)||this.modal||board.model.paused)return;
    const model=board.model;model.setPaused(true);this.CancelInput();
    this.modal=new SandboxControls(this.resources,action=>{
      if(this.current!==board||!this.modal)return;
      // Apply only the requested explicit command while the palette owns pause.
      model.setPaused(false);try{model.act(action);}finally{model.setPaused(true);}
      for(const event of model.drainEvents())this.tankEvent(event);
    },()=>{this.closeModal();model.setPaused(false);this.syncAudio();});this.addModal();this.syncAudio();
  }
  /** Browser-only key routing; text fields/modifier keys are filtered by host. */
  HandleKey(key:string):boolean{
    if(this.closing||this.mShutdown||this.hostSettingsOpen||this.backgrounded||this.observing)return false;
    if(this.current instanceof GameSelector&&!this.modal){
      this.giveSequence=/^[a-z]$/i.test(key)?(this.giveSequence+key.toLowerCase()).slice(-4):'';
      if(this.giveSequence==='give'){
        this.resetSelectorCodes();
        if(!canTransferShells(this.profile))this.notice('Not Yet!','Complete the first tank before transferring shells.');
        else if(this.options.requestShellTransfer)this.options.requestShellTransfer();
        else this.notice('Transfer shells','Use the local player management screen to transfer shells.');
        return true;
      }
      if(!sandboxUnlocked(this.profile))return false;
      if(this.sandboxSequence.push(key))return this.startSandbox();
      return key.startsWith('Arrow');
    }
    const board=this.board;
    if(this.modal){
      if(key===' '&&board&&this.current===board&&this.modal instanceof TankMenu){this.closeModal();board.model.setPaused(false);this.syncAudio();return true;}
      return false;
    }
    const screen=this.current;
    if(board&&screen===board&&(board.model.paused||board.model.won)||screen instanceof VirtualTankScreen&&screen.paused)return false;
    if(board&&screen===board&&key===' '){this.classicCodeInput.reset();this.showTankMenu();return true;}
    if(board&&screen===board&&board.model instanceof SandboxModel){
      const action=sandboxKey(key);if(!action)return false;
      board.model.act(action);for(const event of board.model.drainEvents())this.tankEvent(event);return true;
    }
    if(screen instanceof Board||screen instanceof VirtualTankScreen||screen instanceof BonusRoundScreen){
      const code=this.classicCodeInput.push(key),model=screen.model;
      if(code){
        const flags=toggleClassicCode(classicExtras(model),code);
        // Cosmetic preferences are profile settings, never run fields.
        this.ApplySettings({classicExtras:flags});
        const labels=['Wavy Mode','Alternate Prego Sound','Void Mode','Space Mode','Zombie Mode','Alternate Breeder Sound','Ultra Prego Sound','Elapsed Time'];
        const i=CLASSIC_CODES.indexOf(code),message=labels[i]+(flags&(1<<i)?' Enabled':' Disabled');
        showClassicExtraNotice(model,screen instanceof VirtualTankScreen?screen.model.data.tick:screen.model.tickCount,message);
        this.status(message);return true;
      }
      if(key==='b'||key==='B'){
        if(screen instanceof VirtualTankScreen){
          const d=screen.model.data,pos=BUBBULATOR_POS[d.background-1];
          requestClassicBubbles(model,d.tick,screen.model.bubbulatorVisible?[pos[0]+5,pos[1]-15]:undefined);
        }else requestClassicBubbles(model,screen.model.tickCount);
        return true;
      }
    }
    return false;
  }
  private startTank(pets?:readonly number[]):void{
    this.closeModal();
    if(this.profile.level===6||this.profile.pendingBonus){this.startShellBonus();return;}
    if(this.profile.finishedGame&&this.profile.tank===5&&this.profile.level===2){this.showEnding();return;}
    if(this.profile.tank!==5&&this.profile.unlockedPets.length>3&&pets===undefined){
      this.board=null;
      this.setScreen(new PetsScreen(this.resources,this.profile.unlockedPets,chosen=>this.startTank(chosen),
        ()=>this.showSelector(),this.click,resume=>{
          this.modal=new NoticeDialog(this.resources,'Select More Pets?',
            `Are you sure you want to continue to the next level without selecting ${petLimit(this.profile)} pets?`,
            ()=>{this.closeModal();resume();},'Yes',()=>this.closeModal());
          this.modal.mZOrder=100;this.addModal();
        },petLimit(this.profile)));
      this.options.onScreen?.('pets');this.status('Choose your pets.');return;
    }
    const level=this.profile.level as AdventureLevel,tank=this.profile.tank as 1|2|3|4|5;
    this.board=new Board(this.resources,event=>this.tankEvent(event),()=>this.showTankMenu(),this.runRandom(),level,pets,tank,this.profile.bossLosses??0,this.profile.finishedGame,this.profile.unlockedPets,petLimit(this.profile),()=>this.openPresto());
    this.setScreen(this.board);
    this.options.onScreen?.('board');this.status(tank===5?'Final Boss — defend your pets!':`Tank ${tank}-${level} — feed your fish, collect coins, buy three egg pieces.`);
    this.playSound('BUBBLES');if(this.options.persistRuns)this.SaveCurrentCheckpoint();
  }
  private playSound(name:string,options?:SampleOptions):void{const id=this.resources.GetSound('SOUND_'+name);if(id>=0)this.options.playSample?.(id,options);}
  private tankEvent(event:TankEvent):void{
    if(this.closing||this.mShutdown)return;
    // Sandbox events cannot settle adventure, unlock pets, award shells
    // or clear another mode's persisted run, even on an unexpected event.
    if(this.board?.model instanceof SandboxModel){if(event.kind==='sound')this.playSound(event.name);return;}
    if(this.board&&(event.kind==='won'||event.kind==='gameover'||event.kind==='times-up'))this.clearRun(this.board.model.mode);
    if(event.kind==='sound'){this.playSound(event.name);return;}
    if(event.kind==='message')return;
    if(event.kind==='times-up'&&this.board?.model.timeTrial&&this.trialTank){
      const result=recordTrialResult(this.profile,this.trialTank,event.score,this.trialRecords);
      this.saveCheckpoint();
      try{saveTrialRecords(this.trialRecords,this.options.storage);}catch(e){this.status('High score storage failed: '+String(e));}
      this.closeModal();this.notice("TIME'S UP!",`Your ${this.board.model.trialDuration/60} minutes are up!`,()=>{
        this.board=null;this.showBonusResults(result.reward,false,undefined,result);
      },'Click for Results');return;
    }
    if(event.kind==='loan'){
      this.notice('OUT OF MONEY!',"You've run out of money! Because you're new, we'll float you a loan, but be careful next time!",
        ()=>this.board?.model.acceptLoan(),'Continue');return;
    }
    if(event.kind==='rescue'){
      this.notice('YOUR LAST FISH HAS DIED!',"Normally this would end your game, but this time we'll give you another fish to keep playing! Make sure you keep it well fed!",
        ()=>this.board?.model.acceptRescue(),'Continue');return;
    }
    if(event.kind==='warning'){
      this.notice(event.tip===2?'WARNING!':event.tip===0?'DANGER!':'BATTLE TIP',event.tip===2?"A new breed of alien is fast approaching! Lasers can't hurt this baddie, so find another way to defeat it!":event.tip===0?
        'A vicious alien is about to enter your tank! Defeat it with your laser weapon by clicking on it!':
        "Shoot the alien's head to push it downwards! Shoot its tail to deflect it upwards!",
        ()=>this.board?.model.acceptWarning(),'Continue');return;
    }
    if(event.kind==='gameover'){
      if(this.board?.model.tank===5&&this.board.model.boss){const b=this.board.model.boss;recordBossLoss(this.profile,b.maxHealth-b.health);try{saveProfile(this.profile,this.options.storage);}catch{}}
      if(this.options.persistRuns)this.saveCheckpoint();
      this.closeModal();this.notice('GAME OVER',this.board?.model.tank===5?'Oops! All of your pets have died!':'Oops! All of your fish have died!',()=>this.showSelector(),'Continue');return;
    }
    if(event.kind==='won'&&this.board){
      if(this.board.model.challenge&&this.trialTank){
        const result=recordChallengeResult(this.profile,this.trialTank,this.board.model.elapsedSeconds,this.challengeRecords);
        this.saveCheckpoint();try{saveChallengeRecords(this.challengeRecords,this.options.storage);}catch(e){this.status('Challenge records storage failed: '+String(e));}
        this.board=null;this.closeModal();this.showBonusResults(result.reward,false,undefined,undefined,result);return;
      }
      const m=this.board.model;
      recordAdventureResult(this.profile,m.tank,m.level,m.tank===5?m.survivingPets.length:(m.nativeEnd?.scoreSeconds??m.elapsedSeconds),this.adventureRecords);
      try{saveAdventureRecords(this.adventureRecords,this.options.storage);}catch(e){this.status('Adventure records storage failed: '+String(e));}
      if(this.profile.finishedGame){
        if(this.profile.tank===5){
          const m=this.board.model,reward=completeRepeatBoss(this.profile,m.lostPets);
          this.board=null;this.saveCheckpoint();this.showBonusResults(reward,true,m.survivingPets.length);
        }else{beginLevelBonus(this.profile,this.board.model.level);this.board=null;this.saveCheckpoint();this.startShellBonus();}
        return;
      }
      const pet=(this.profile.tank===5?completeBoss(this.profile,this.board.model.lostPets):completeLevel(this.profile,this.board.model.level)) as 0|1|2|3|4|5|6|7|8|9|10|11|12|13|14|15|16|17|18|19|999;
      let saved=false;
      try{saved=saveProfile(this.profile,this.options.storage);}
      catch(e){this.status('Profile storage failed: '+String(e));}
      this.board=null;
      this.setScreen(new HatchScreen(this.resources,pet,saved,()=>pet===19?this.showEnding():this.startTank(),()=>this.showSelector(),name=>this.playSound(name),this.options.random));
      this.options.onScreen?.('hatch');
      this.status(`${pet===999?lt(this.resources,'Evil Alien Mastermind revealed'):tr(this.resources,'Pet unlocked: {0}',lt(this.resources,['Stinky','Niko','Itchy','Prego','Zorf','Clyde','Vert','Rufus','Meryl','Wadsworth','Seymour','Shrapnel','Gumbo','Blip','Rhubarb','Nimbus','Amp','Gash','Angie','Presto'][pet]))}. ${lt(this.resources,saved?'Checkpoint saved locally.':'Session progress only.')}`);
    }
  }
  private saveCheckpoint():boolean{
    if(this.closing||this.mShutdown)return false;
    try{return saveProfile(this.profile,this.options.storage);}
    catch(e){this.status('Profile storage failed: '+String(e));return false;}
  }
  private startShellBonus(restored?:BonusRound){
    const tank=this.profile.tank as 1|2|3|4,level=this.profile.level;
    this.board=null;
    this.setScreen(new BonusRoundScreen(this.resources,reward=>{
      this.clearRun('adventure');completeBonus(this.profile,reward);this.saveCheckpoint();this.showBonusResults(reward);
    },(name,options)=>this.playSound(name,options),this.runRandom(),tank,level,restored));
    this.options.onScreen?.('bonus');this.status('Bonus Round — collect as many shells as you can!');if(this.options.persistRuns)this.SaveCurrentCheckpoint();
  }
  private showBonusResults(reward:number,final=false,survivors?:number,trial?:TrialResult,challenge?:ChallengeResult){
    const screen=new BonusResultsScreen(this.resources,this.profile,reward,
      ()=>challenge?this.showStory(challenge.tank):trial?this.showSelector():final?this.showEnding():this.startTank(),()=>this.showSelector(),id=>{
        const item=bonusItem(this.profile);
        if(!item||id!==(this.profile.bonusItemId??0))return;
        if(this.profile.shells<item.price){this.notice('Not Enough Shells',`Sorry, but you need more Shells to purchase this Bonus ${item.pet===null?'Upgrade':'Pet'}. Keep playing to earn more!`);return;}
        if(this.modal)return;
        this.modal=new NoticeDialog(this.resources,'Confirm Purchase',`Would you like to buy this Bonus ${item.pet===null?'Upgrade':'Pet'} for ${item.price.toLocaleString('en-US')} Shells?`,()=>{
          this.closeModal();if(purchaseBonus(this.profile,id)){this.saveCheckpoint();screen.confirmBought();}
        },'BUY',()=>this.closeModal());
        this.modal.mZOrder=100;this.addModal();
      },name=>this.playSound(name),final,survivors,trial,challenge);
    this.setScreen(screen);this.options.onScreen?.('bonus-results');this.status(`Bonus Reward: ${reward} Shells. Total: ${this.profile.shells} Shells.`);
  }
  private showStory(tank?:TrialTank){
    const id=tank===undefined?(this.profile.stories?.[0]??0):unlockChallengeStory(this.profile,tank,this.options.random);
    if(tank!==undefined)this.saveCheckpoint();
    this.setScreen(new StoryScreen(this.resources,this.profile.stories??[],id,()=>this.showSelector(),this.click,(this.options.storyTextLocale??'en')===this.GetLanguage()?this.options.storyText:undefined));
    this.options.onScreen?.('story');this.status(`Stories: ${this.profile.stories?.length??0} / 33`);
  }
  private openPresto(){
    if(!this.board||this.modal)return;
    this.modal=new PrestoDialog(this.resources,this.profile.unlockedPets,id=>{
      this.closeModal();if(id>=0)this.board?.model.morphPresto(id);
    },this.click);
    this.modal.mZOrder=100;this.addModal();
  }

  RightClick(x:number,y:number){
    if(this.closing||this.mShutdown)return;
    if(this.virtual&&!this.observing&&this.current instanceof VirtualTankScreen&&!this.modal&&this.current.isPrestoAt(x,y)){
      const screen=this.current,model=this.virtual;screen.paused=true;
      this.modal=new PrestoDialog(this.resources,this.profile.unlockedPets,id=>{
        this.closeModal();if(id>=0)model.morphPresto(id);screen.paused=false;
      },this.click);this.modal.mZOrder=100;this.addModal();return;
    }
    if(this.board&&!this.modal&&this.board.model.nativeCaptureEnabled){this.board.syntheticRightClick(x,y);return;}
    if(this.board&&!this.modal&&y>40){this.board.MouseDown(x,y,-1);return;}
  }
  private showEnding(){this.setScreen(new InterludeScreen(this.resources,this.profile.bossCasualties??[],()=>this.showSelector(),name=>this.playSound(name)));this.options.onScreen?.('ending');this.status('Adventure completed — Presto unlocked!');}
  private addModal():void{
    if(!this.modal)return;
    this.resetSelectorCodes();this.classicCodeInput.reset();
    const modal=this.modal,manager=this.mWidgetManager;
    manager.AddWidget(modal);
    if(manager.mNativeModal){
      manager.AddBaseModal(modal);
      if(this.current instanceof Board&&!this.current.model.paused){
        this.modalResumeBoard=this.current;this.current.model.setPaused(true);
      }
    }
  }
  private closeModal():void{
    if(!this.modal)return;
    const modal=this.modal,manager=this.mWidgetManager,resume=this.modalResumeBoard;
    this.modal=null;this.modalResumeBoard=null;
    manager.RemoveWidget(modal);manager.ReleaseDetachedFonts(modal);
    if(manager.mNativeModal){
      manager.RemoveBaseModal(modal);
      if(this.current instanceof Board&&!manager.mBaseModalWidget)manager.SetFocus(this.current);
      if(resume&&resume===this.current)resume.model.setPaused(false);
    }
  }
  private showTankMenu():void{
    if(!this.board||this.modal)return;
    this.board.model.setPaused(true);
    if(this.options.persistRuns)this.SaveCurrentCheckpoint();
    this.modal=new TankMenu(this.resources,action=>{
      this.closeModal();this.click();
      if(action==='resume')this.board?.model.setPaused(false);
      else if(action==='options'){this.OpenSettings(true);}
      else if(action==='restart'){if(this.board?.model instanceof SandboxModel){this.startSandbox();return;}const mode=this.board?.model.mode;if(mode)this.clearRun(mode);if(this.trialTank)this.startTimeTrial(this.trialTank,this.board?.model.selectedPets);else this.startTank(this.options.persistRuns?this.board?.model.selectedPets:undefined);}
      else {if(this.options.persistRuns&&!this.SaveCurrentCheckpoint()){this.showTankMenu();return;}this.showSelector();}
    });
    this.addModal();
  }
  private notice(title:string,message:string,after:()=>void=()=>{},label='OK'):void{
    if(this.modal)return;
    this.modal=new NoticeDialog(this.resources,title,message,()=>{
      this.closeModal();this.click();after();
    },label);
    this.modal.mZOrder=100;this.addModal();
  }
}
