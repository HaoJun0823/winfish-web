import {drawClassicBackdrop,drawZombieFish,drawClassicManualBubbles,drawClassicExtraNotice} from '../screens/ClassicExtrasDrawing.js';
import {hasExtra,EXTRA} from './ClassicExtras.js';
import {SandboxModel} from './Sandbox.js';
import {NativeTooltip,nativeSlotTooltip} from './NativeTooltip.js';
import {drawNativeOrdinaryFish,drawNativeOrdinaryPet,drawNativeOrdinaryAlien,type NativeFishArt,type NativeOrdinaryAlienArt} from './NativeTank4Draw.js';
import {drawNativeProjectile} from './NativeProjectileDraw.js';
import {nativeCorpseDraw,nativeShadowDraw} from './NativeDeadFish.js';
import {drawNativeShotQueue} from './NativeShot.js';
import {drawNativeMoneyLabel,drawNativeMoneyFlash} from './NativeSettlement.js';
import {drawNativeMenuSlot,nativeMenuMaxed,drawNativeMessage} from './NativeBoardUI.js';
import {nativeLightingDraw,drawNativeBubbleOverlay} from './NativeBoardClock.js';
import {drawNativeWarpQueue} from './NativeWarp.js';
import {nativeBilHeadPose,nativeBilParts} from './NativeBilaterus.js';
import {classicFoodPose} from './FoodMotion.js';
import {classicZorfPose} from './NativeFishTypePet.js';
import {stanleyFrame,interceptBallPosition,interceptionDuration} from './StanleyMotion.js';
import {drawTargetMarker,drawBlipHunger,drawAlienHealthBar} from '../screens/CombatIndicatorDrawing.js';
import {drawAlienSprite} from '../screens/AlienSpriteDrawing.js';
import {bilaterusBoneFrame} from './CombatGeometry.js';
import {drawFloorLighting,drawShadow,petShadow,drawTankBubbles,drawDeadAliens,drawDeathBursts} from '../screens/TankAtmosphere.js';
import {drawWarps,drawChomps,drawClassicGekko,drawClassicSwimmer,drawClassicBreeder,drawClassicUltra,drawClassicGroundFish} from '../screens/ClassicEffectDrawing.js';
import {tr,lt,localizer,localizeParts} from '../i18n/Localizer.js';
// SPDX-License-Identifier: AGPL-3.0-only
// Tank 1-1 through Tank 5-1 classic board: original resource IDs, sprite rectangles and HUD coordinates.
import {Widget,ButtonWidget,DialogButton,Graphics,ResourceManager,Color,Rect,type Image,type Font,type ButtonListener} from 'poplib-web';
import {Cyrax,MiniSylv} from './Cyrax.js';
import {Bilaterus} from './Bilaterus.js';
import {Destructor,Ulysees,EnergyBall} from './Destructor.js';
import {Gus,Psychosquid} from './Level2Entities.js';
import {Tank1Model,RULES,Grubber,Penta,Breeder,Ultra,Oscar,Gekko,PET_ART,type TankEvent,type Random,type AdventureLevel} from './Tank1Model.js';
class ShopButton extends ButtonWidget{
  private unlockTicks=8;
  private readonly nativeTooltip?:NativeTooltip;
  constructor(private readonly resources:ResourceManager,private readonly board:Tank1Model,private readonly slot:0|1|2|3|4|5|6|7|8|9|10|11,listener:ButtonListener){
    super(slot,listener);this.Resize(board.config.slotX[slot],3,58,60);this.mClip=false;this.mDoFinger=true;
    this.mButtonImage=resources.GetImageThrow('IMAGE_MENUBTNU');
    this.mOverImage=resources.GetImageThrow('IMAGE_MENUBTNO');
    this.mDownImage=resources.GetImageThrow('IMAGE_MENUBTND2');
    if(board.nativeCaptureEnabled)this.nativeTooltip=new NativeTooltip(lt(resources,nativeSlotTooltip[slot]??''),resources.GetFontThrow('FONT_TINYBOLD'));
  }
  finishReveal(){this.unlockTicks=0;}
  syncNativeVisibility(){if(this.board.nativeMenu){this.mMouseVisible=!nativeMenuMaxed(this.slot,this.board);this.mDoFinger=this.mMouseVisible;}}
  override Update(){if(this.board.nativeMenu){super.Update();this.syncNativeVisibility();return;}if(!this.board.paused){super.Update();if(this.unlockTicks>0)this.unlockTicks--;}}
  override Draw(g:Graphics){
    const im=(name:string)=>this.resources.GetImageThrow('IMAGE_'+name);
    if(this.board.nativeMenu){
      const state=this.board.nativeMenu.find(s=>s.id===this.slot);
      if(!state)return;
      drawNativeMenuSlot<Image,Font,Color>(g,state,this.board,im,name=>this.resources.GetFontThrow('FONT_'+name),rgb=>new Color(rgb),()=>super.Draw(g),text=>lt(this.resources,text));return;
    }
    if(this.unlockTicks<7){
      super.Draw(g);
      if(this.slot===11)g.DrawImageCel(im('EGGPIECES'),7,3,this.board.timeTrial?2:Math.min(2,this.board.eggPieces));
      else if(this.slot===0)g.DrawImageCel(im('SMALLSWIM'),-12,-18,Math.floor(this.board.tickCount/2)%10,0);
      else if(this.slot===1)g.DrawImageCel(im('SCL_BREEDER'),8,3,Math.floor(this.board.tickCount/2)%10);
      else if(this.slot===9)g.DrawImageCel(im('SCL_ULTRA'),8,3,Math.floor(this.board.tickCount/2)%10);
      else if(this.slot===4)g.DrawImageCel(im('SCL_OSCAR'),8,3,Math.floor(this.board.tickCount/2)%10);
      else if(this.slot===5)g.DrawImageCel(im('FOOD'),9,3,Math.floor(this.board.tickCount/3)%10,3);
      else if(this.slot===6)g.DrawImageCel(im('SCL_STARCATCHER'),8,3,Math.floor(this.board.tickCount/2)%10);
      else if(this.slot===7)g.DrawImageCel(im('SCL_GRUBBER'),8,3,Math.floor(this.board.tickCount/2)%10);
      else if(this.slot===8)g.DrawImageCel(im('SCL_GEKKO'),8,3,Math.floor(this.board.tickCount/2)%10);
      else if(this.slot===10)g.DrawImageCel(im('LASERUPGRADES'),7,3,Math.min(9,this.board.weaponLevel-2));
      else if(this.slot===2)g.DrawImageCel(im('FOOD'),9,3,0,Math.min(2,this.board.foodType+1));
      else {
        const f=this.resources.GetFontThrow('FONT_CONTINUUMBOLD12OUTLINE'),label=String(Math.min(9,this.board.foodLimit+1));
        g.SetFont(f);g.SetColor(new Color(0x6efa6e));g.DrawString(label,Math.trunc((58-f.StringWidth(label))/2),f.GetAscent()+9);
      }
    }
    const f=this.resources.GetFontThrow('FONT_TINY'),rawLabel=this.board.challenge?this.challengeLabel():this.slot===11?(this.board.timeTrial&&!this.board.availableTrialPets.length?'MAX':'$'+this.board.eggPrice):this.slot===0?'$100':this.slot===1?'$200':this.slot===9?'$10000':this.slot===2?(this.board.foodType>=2?'MAX':'$200'):this.slot===4?'$1000':this.slot===5?(this.board.potionArmed?'READY':'$250'):this.slot===6||this.slot===7?'$750':this.slot===8?'$2000':this.slot===10?(this.board.weaponLevel>=12?'MAX':'$'+this.board.weaponPrice):(this.board.foodLimit>=9?'MAX':'$300');
    const label=lt(this.resources,rawLabel);g.SetFont(f);g.SetColor(new Color(this.board.challenge&&!this.board.challengePriceGrace?0xfa9b6e:0x6efa6e));
    g.DrawString(label,Math.trunc((58-f.StringWidth(label))/2),f.GetAscent()+45);
    if(this.slot===11&&this.board.timeTrial){g.SetFont(this.resources.GetFontThrow('FONT_JUNGLEFEVER12OUTLINE'));g.SetColor(Color.White);g.DrawString(lt(this.resources,'?'),24,32);}
    if(this.unlockTicks>0&&this.unlockTicks<7)g.DrawImageCel(im('HATCHANIMATION'),0,0,Math.floor((6-this.unlockTicks)/2));
    g.DrawImage(im('MENUBUTTONREFLECTION'),0,0);
  }
  private challengeLabel(){const b=this.board,id=this.slot;if(id===2&&b.foodType>=2||id===3&&b.foodLimit>=9||id===10&&b.weaponLevel>=12)return 'MAX';if(id===5&&b.potionArmed)return 'READY';return '$'+b.slotPrice(id);}
  override MouseEnter(){super.MouseEnter();this.nativeTooltip?.show(this);}
  override MouseLeave(){super.MouseLeave();this.nativeTooltip?.hide();}
  override RemovedFromManager(manager:import('poplib-web').WidgetManager){super.RemovedFromManager(manager);this.nativeTooltip?.hide();}
  override MouseDown(x:number,y:number,count:number){
    if(!this.board.paused&&(!this.board.nativeMenu||this.mMouseVisible))super.MouseDown(x,y,count);
    this.nativeTooltip?.hide();
  }
}
export class Board extends Widget implements ButtonListener{
  readonly model:Tank1Model;
  private slots=new Map<number,ShopButton>();
  // Source SortGameObjects moves live objects above previously attached
  // menu slots. Newly unlocked slots can temporarily be in front until
  // the next source sort. Keep this conservative host projection local.
  private nativeSortedSlots=new Set<number>();
  private nativeSlotIsSorted(id:number):boolean{return this.model.nativeDynamicDrawEnabled?this.model.nativeSlotSettled(id):this.nativeSortedSlots.has(id);}
  private markNativeSortedSlots(){
    if(this.model.nativeModalEnabled&&!this.model.nativeDynamicDrawEnabled)for(const id of this.slots.keys())this.nativeSortedSlots.add(id);
  }
  override NativeChildHitOverride(child:Widget,x:number,y:number):boolean{
    return this.model.nativeModalEnabled&&child instanceof ShopButton&&
      this.nativeSlotIsSorted(child.mId)&&this.model.nativeHasForegroundReceiver(x,y);
  }
  constructor(private readonly resources:ResourceManager,
    private readonly event:(event:TankEvent)=>void,
    private readonly openMenu:()=>void,random?:Random,level:AdventureLevel=1,pets?:readonly number[],tank:1|2|3|4|5=1,bossLosses=0,bonusAdventure=false,unlocked?:readonly number[],petLimit=3,private readonly openPresto?:()=>void,mode:'adventure'|'time-trial'|'challenge'='adventure',restored?:Tank1Model,private readonly openSandbox?:()=>void){
    super();this.Resize(0,0,640,480);this.model=restored??new Tank1Model(random,level,pets,tank,bossLosses,bonusAdventure,unlocked,petLimit,mode);
    const res=this.resources;
    const b=new class extends ButtonWidget{
      override Draw(g:Graphics){super.Draw(g);if(localizer(res).locale==='en')return;
        const f=res.GetFontThrow('FONT_JUNGLEFEVER10OUTLINE'),label=tr(res,'Menu');
        g.SetColor(new Color(this.mIsOver||this.mIsDown?0x086f9d:0xa36a35));g.FillRect(14,6,72,17);
        g.SetFont(f);g.SetColor(new Color(0xffeda1));g.DrawString(label,50-Math.floor(f.StringWidth(label)/2),19);
      }
    }(123,this);b.mDoFinger=true;b.Resize(525,3,101,29);
    b.mButtonImage=this.im('BLANK');b.mOverImage=this.im('OPTIONSBUTTON');b.mDownImage=this.im('OPTIONSBUTTOND');this.AddWidget(b);
    if(this.model.isSandbox&&openSandbox){
      const image=this.im('DIALOGBUTTON'),cw=Math.trunc(image.mWidth/3),button=new DialogButton(image,124,this);
      button.mNormalRect=new Rect(0,0,cw,image.mHeight);button.mOverRect=new Rect(cw,0,cw,image.mHeight);button.mDownRect=new Rect(2*cw,0,cw,image.mHeight);
      button.mLabel=lt(res,'Sandbox controls');button.mDoFinger=true;button.SetFont(res.GetFontThrow('FONT_JUNGLEFEVER10OUTLINE'));
      button.SetColor(0,new Color(0xffff64));button.SetColor(1,Color.White);button.Resize(298,3,216,image.mHeight);this.AddWidget(button);
    }
    if(restored)this.syncSlots(true);
  }
  private im(name:string){return this.resources.GetImageThrow('IMAGE_'+name);}
  private flush(){for(const event of this.model.drainEvents())this.event(event);}
  override Update(){
    this.model.bindNativeDrawHost(!!this.GetManager());
    const hadCapture=this.model.nativeHasCapturedReceiver;
    if(this.model.nativeCaptureEnabled){
      const p=this.GetManager()?.mNativeCapture,at=this.GetAbsPos();if(p)this.model.syncPhysicalPointer(p.actual,p.x-at.mX,p.y-at.mY);
    }else if(!this.mIsDown)this.model.pointerUp();
    if(!this.model.paused&&!this.model.won)this.markNativeSortedSlots();
    this.model.tick();
    if(hadCapture&&!this.model.nativeHasCapturedReceiver)this.GetManager()?.ReleaseProjectedCapture(this);
    this.syncSlots();this.flush();this.MarkDirty();
  }
  private syncSlots(restored=false){
    if(this.model.nativeMenu){
      for(const s of this.model.nativeMenu){
        let b=this.slots.get(s.id);
        if(!b){b=new ShopButton(this.resources,this.model,s.id,this);this.slots.set(s.id,b);this.AddWidget(b);}
        b.syncNativeVisibility();
        // A restored slot with at least two delivered Widget updates is
        // treated as settled by the existing sorted-model checkpoint
        // projection; exact native mid-frame sibling order is not saved.
        if(restored&&this.model.nativeModalEnabled&&!this.model.nativeDynamicDrawEnabled&&s.widgetUpdates>=2)this.nativeSortedSlots.add(s.id);
      }
      return;
    }
    for(const [id,unlocked] of [[0,this.model.guppyUnlocked],[1,this.model.breederUnlocked],[2,this.model.foodQualityUnlocked],[3,this.model.foodQuantityUnlocked],[4,this.model.oscarUnlocked],[5,this.model.potionUnlocked],[6,this.model.pentaUnlocked],[7,this.model.grubberUnlocked],[8,this.model.gekkoUnlocked],[9,this.model.ultraUnlocked],[10,this.model.weaponUnlocked],[11,this.model.eggUnlocked]] as const){
      if(this.model.isSandbox&&![2,3,5,10].includes(id))continue;
      if(unlocked&&!this.slots.has(id)){const b=new ShopButton(this.resources,this.model,id,this);this.slots.set(id,b);this.AddWidget(b);if(restored)b.finishReveal();}
    }
  }
  private physicalPoint(x:number,y:number):[number,number]{
    const p=this.GetManager()?.mNativeCapture;
    if(!p)return [x,y];const at=this.GetAbsPos();return [p.x-at.mX,p.y-at.mY];
  }
  override MouseDown(x:number,y:number,count=1){if(this.model.nativeCaptureEnabled){
    const p=this.GetManager()?.mNativeCapture;
    // The outer manager knows menu/dialog hits absent from the ordinary
    // tank projection. Preserve native second-down local coordinates.
    const local=this.model.nativeHasCapturedReceiver&&p?.over&&p.over!==this?[x,y] as const:undefined;
    this.model.pointerDown(...this.physicalPoint(x,y),count,local);this.flush();return;}if(count<0){if(this.model.rightClick(x,y))this.openPresto?.();}else this.model.pointerDown(x,y);this.flush();}
  syntheticRightClick(x:number,y:number){this.model.rightClick(x,y);this.flush();}
  override MouseDrag(x:number,y:number){this.model.pointerMove(x,y);}
  override MouseUp(x:number,y:number,count=1){
    this.model.pointerUp(x,y,count);
    if(this.model.nativeModalEnabled){
      const p=this.GetManager()?.mNativeCapture;
      if(p)this.model.syncPhysicalPointer(p.actual,x,y);
    }
  }
  override RemovedFromManager(manager:import('poplib-web').WidgetManager){super.RemovedFromManager(manager);this.model.bindNativeDrawHost(false);if(this.model.nativeCaptureEnabled)this.model.cancelPointer();}
  ButtonPress(id:number):void{
    this.model.sound('BUTTONCLICK');
    if(id===0)this.model.buyGuppy();
    else if(id===1){if(this.model.buyBreeder())this.markNativeSortedSlots();}
    else if(id===9){if(this.model.buyUltra())this.markNativeSortedSlots();}
    else if(id===11)this.model.buyEgg();
    else if(id===2)this.model.buyFoodQuality();
    else if(id===3)this.model.buyFoodQuantity();
    else if(id===4){if(this.model.buyOscar())this.markNativeSortedSlots();}
    else if(id===5)this.model.buyPotion();
    else if(id===6)this.model.buyPenta();
    else if(id===7)this.model.buyGrubber();
    else if(id===8)this.model.buyGekko();
    else if(id===10)this.model.buyWeapon();
    if(this.model.nativeMenu)this.syncSlots();this.flush();
  }
  ButtonDepress(id:number){if(id===123&&!this.model.won)this.openMenu();else if(id===124&&!this.model.paused)this.openSandbox?.();}
  protected override DrawModalSelf(g:Graphics,drawChild:(w:Widget)=>void):void{
    if(this.model.nativeHeldDrawEnabled)this.drawScene(g,drawChild);else super.DrawModalSelf(g,drawChild);
  }
  override Draw(g:Graphics){this.drawScene(g);}
  private drawScene(g:Graphics,drawChild?:(w:Widget)=>void){
    const m=this.model,im=(name:string)=>this.im(name);
    const nativeDraw=m.nativeHeldDrawEnabled;
    const levelLabel=()=>{g.SetFont(this.resources.GetFontThrow('FONT_CONTINUUMBOLD12'));g.SetColor(new Color(0xa58c50));g.DrawString(lt(this.resources,m.isSandbox?'Sandbox':m.timeTrial?'Time Trial':m.challenge?'Challenge':'Tank '+m.tank+'-'+m.level),15,470);};
    m.bindNativeDrawHost(!!this.GetManager());
    const bg=m instanceof SandboxModel?m.background:[1,2,4,5,6][m.tank-1];
    const water=drawClassicBackdrop(g,m,im('AQUARIUM'+bg),m.tickCount);
    if(water){g.PushState();g.SetDrawMode(Graphics.DRAWMODE_ADDITIVE);
    const wave=im('WAVE'),side=im('WAVESIDE'),cel=wave.GetAnimCel(m.tickCount);
    if(cel>=0){
      g.DrawImageMirror(side,0,88,m.nativeBoardClock?wave.GetCelRect(cel):side.GetCelRect(cel),false);
      g.DrawImageCel(wave,160,88,cel);g.DrawImageCel(wave,320,88,cel);
      g.DrawImageMirror(side,480,88,m.nativeBoardClock?wave.GetCelRect(cel):side.GetCelRect(cel),true);
    }
    g.PopState();}
    // Board::SortGameObjects: real Niko behind livestock; effects and coins in front.
    // Shadows restored below; exact intra-list ordering still needs fidelity tests.
    if(m.nativeBoardClock){
      if(water){const light=im('TANKLIGHTING');g.PushState();g.SetDrawMode(Graphics.DRAWMODE_ADDITIVE);g.SetColorizeImages(true);
      for(const q of nativeLightingDraw(m.nativeBoardClock)){g.SetColor(new Color(255,255,255,q.alpha));g.DrawImageMirror(light,q.x,q.y,new Rect(0,0,light.mWidth,light.mHeight),q.mirror);}
      g.PopState();g.DrawImage(im('TANKMASK'+bg),0,365);}
      // Native Board::Draw renders menu and warning marks before overlays.
      g.DrawImage(im('MENUBAR'),0,0);
      if(m.nativeEconomy)drawNativeMoneyFlash(g,m.nativeEconomy,()=>im('MONEYFLASH'));
      if(nativeDraw)levelLabel();
      g.PushState();g.SetDrawMode(Graphics.DRAWMODE_ADDITIVE);
      for(const q of m.nativeCrosshairDraw!)g.DrawImageCel(im('CROSSHAIR'),q.x,q.y,q.frame);
      g.PopState();
      if(m.nativeHostDraw){m.deliverNativeBoardDraw();this.flush();}
    }else if(water)drawFloorLighting(g,this.resources,bg,m.tickCount);
    if(drawChild)for(const child of this.mWidgets)if(child instanceof ButtonWidget&&child.mId===123)drawChild(child);
    if(m.nativeEconomy)drawNativeMoneyLabel(g,m.nativeEconomy,this.resources.GetFontThrow('FONT_CONTINUUMBOLD12'),rgb=>new Color(rgb));
    if(drawChild)for(const child of this.mWidgets)if(child instanceof ShopButton&&this.nativeSlotIsSorted(child.mId))drawChild(child);
    // Newly attached unsorted slots remain in the normal late-child pass.
    const drawFish=(kind:NativeFishArt,f:typeof m.fish[number])=>{
      drawNativeOrdinaryFish(g,this.resources,kind,f,m.hasBlip,m.nativeTargetPhase(f),m);
    };
    if(m.niko){const p=m.niko;g.DrawImageCel(im('NIKO'),p.x,p.y,p.frame,p.row);if(bg===3)g.DrawImage(im('NIKOTOWER'),p.x+4,p.y+67);}
    if(water&&m.nativeShadows){
      for(const s of m.nativeShadows){
        const owner=m.nativeShadowOwner(s);if(!owner)continue;
        const image=im('SHADOW'),pose=nativeShadowDraw(s,owner,image.mWidth,image.mHeight);
        g.PushState();g.SetColorizeImages(true);g.SetColor(new Color(110,83,72,pose.alpha));
        g.SetFastStretch(false);g.DrawImageMirror(image,new Rect(pose.x,pose.y,pose.width,pose.height),new Rect(0,0,image.mWidth,image.mHeight),false);g.PopState();
      }
    }else if(water){
    for(const f of m.livestock)if(!f.dead&&!m.protectedGuppy(f))drawShadow(g,this.resources,bg,f.x,f.y,f instanceof Ultra?2:f instanceof Grubber||f instanceof Penta?1:0);
    for(const d of m.deadFish)drawShadow(g,this.resources,bg,d.x,d.y,d.species==='ultra'?2:0,Math.max(0,255-Math.max(0,d.age-20)*5));
    for(let id=0;id<PET_ART.length;id++){
      const key=PET_ART[id].toLowerCase() as Parameters<Tank1Model['petCopies']>[0],size=petShadow(id);if(size===null)continue;
      for(const p of m.petCopies(key))drawShadow(g,this.resources,bg,p.x,p.y,size);
    }
    for(const a of [...m.aliens,...m.miniAliens,...(m.boss?[m.boss]:[])])if(!(a instanceof Bilaterus))drawShadow(g,this.resources,bg,a.x,a.y,a instanceof MiniSylv?0:2,a.spawn?Math.max(0,Math.round((15-a.spawn)*255/15)):255);
    }
    for(const d of m.deadFish){
      if(d.nativeCorpse){
        const pose=nativeCorpseDraw(d);
        g.PushState();if(m.nativeCrownOrderEnabled)g.ClipRect(Math.trunc(d.x),Math.trunc(d.y),pose.size,pose.size);
        g.SetColorizeImages(true);g.SetColor(new Color(...pose.rgba));
        g.DrawImageMirror(im(pose.art),pose.x,pose.y,new Rect(pose.frame*pose.size,pose.row*pose.size,pose.size,pose.size),pose.mirror);g.PopState();continue;
      }
      g.PushState();g.SetColorizeImages(true);g.SetColor(new Color(255,255,255,Math.round(255*Math.max(0,1-Math.max(0,d.age-20)/50))));
      const size=d.species==='ultra'?160:80;
      const frame=d.reviveTicks!==undefined?Math.max(0,Math.min(9,d.reviveTicks)):Math.min(9,Math.floor(d.age/2));
      const art=d.species==='ultra'?'ULTRA':d.species==='breeder'?'HUNGRYBREEDER':d.species==='gekko'?'GEKKO':d.species==='grubber'?'GRUBBER':d.species==='penta'?'STARCATCHER':'SMALLDIE';
      const row=d.species==='ultra'?3:d.species==='breeder'?(d.size??0)*3+2:d.species==='gekko'?5:d.species==='grubber'?3:d.species==='penta'?2:d.row;
      g.DrawImageMirror(im(art),Math.trunc(d.x),Math.trunc(d.y),new Rect(frame*size,row*size,size,size),d.mirror);
      g.PopState();
    }
    drawDeadAliens(g,this.resources,m,m.tickCount);
    for(const d of m.nativeDeadSwimmers??[]){
      g.PushState();if(m.nativeCrownOrderEnabled)g.ClipRect(d.ix,d.iy,160,160);
      g.SetColorizeImages(true);g.SetColor(new Color(255,255,255,Math.trunc(d.opacity*255)));
      const image=im(d.kind==='balrog'?'BALROG':d.kind==='destructor'?'DESTRUCTOR':d.kind==='ulysees'?'ULYSSES':'PSYCHOSQUID'),src=new Rect(d.frame*160,0,160,160);
      g.DrawImageMirror(image,d.ix,d.iy,src,d.right);
      if(d.timer>115){g.SetDrawMode(Graphics.DRAWMODE_ADDITIVE);g.SetColor(new Color(255,255,255,(d.timer-115)*20));
        for(let i=0;i<5;i++)g.DrawImageMirror(image,d.ix,d.iy,src,d.right);}
      g.PopState();
    }
    if(m.nativeWarps)drawNativeWarpQueue(g,m.nativeWarps,im,Graphics.DRAWMODE_NORMAL,Graphics.DRAWMODE_ADDITIVE,m.nativeCrownOrderEnabled);
    else drawWarps(g,this.resources,m,m.tickCount);
    for(const f of m.pentas)if(!drawZombieFish(g,this.resources,m,'penta',f))drawClassicGroundFish(g,this.resources,f,false);
    for(const f of m.grubbers)if(!drawZombieFish(g,this.resources,m,'grubber',f))drawClassicGroundFish(g,this.resources,f,true);
    for(const food of m.food){
      const pose=classicFoodPose(food);
      g.PushState();if(pose.alpha!==255){g.SetColorizeImages(true);g.SetColor(new Color(255,255,255,pose.alpha));}
      g.DrawImageCel(im('FOOD'),pose.x,pose.y,food.frame,pose.row);g.PopState();
    }
    const drawSwimmer=(f:typeof m.fish[number])=>{
      const whale=m.activeWadsworth;
      if(whale&&m.protectedGuppy(f)&&Math.abs(f.x-whale.x)<8&&Math.abs(f.y-whale.y)<8)return;
      if(nativeDraw)drawFish(f instanceof Oscar?'oscar':'guppy',f);else if(!drawZombieFish(g,this.resources,m,f instanceof Oscar?'oscar':'guppy',f))drawClassicSwimmer(g,this.resources,f);
    }
    for(const f of m.fish)if(!m.nativeCrownInFront(f))drawSwimmer(f);
    for(const f of m.oscars)drawSwimmer(f);
    const drawCoin=(coin:typeof m.coins[number])=>{
      g.PushState();if(coin.fade){g.SetColorizeImages(true);g.SetColor(new Color(255,255,255,Math.trunc(coin.fade*255/5)));}
      if(coin.kind==='pearl'){if(coin.collected)g.DrawImage(im('PEARL'),coin.displayX,coin.displayY);}
      else if(coin.kind==='gekko-pearl')g.DrawImage(im('PEARL'),coin.displayX,coin.displayY);
      else if(coin.shellTier){if(coin.shellTier===3)g.DrawImage(im('PEARL'),coin.displayX,coin.displayY);else g.DrawImageCel(im('MONEY'),coin.displayX,coin.displayY,coin.frame,coin.shellTier===1?2:coin.shellTier===2?3:4);}
      else if(coin.kind==='bomb'){
        g.DrawImageCel(im('MISCITEMS'),coin.displayX,coin.displayY,0);
        g.SetDrawMode(Graphics.DRAWMODE_ADDITIVE);g.DrawImageCel(im('SPARKS'),coin.displayX+10,coin.displayY-10,coin.frame%5);
      }else g.DrawImageCel(im('MONEY'),coin.displayX,coin.displayY,coin.frame,coin.row);g.PopState();
    }
    for(const coin of m.coins)if(coin.kind==='larva')drawCoin(coin);
    for(const f of m.gekkos)if(!drawZombieFish(g,this.resources,m,'gekko',f))drawClassicGekko(g,this.resources,f);
    for(const f of m.ultras)if(nativeDraw)drawFish('ultra',f);else if(!drawZombieFish(g,this.resources,m,'ultra',f))drawClassicUltra(g,this.resources,f);
    for(const f of m.breeders)if(nativeDraw)drawFish('breeder',f);else if(!drawZombieFish(g,this.resources,m,'breeder',f))drawClassicBreeder(g,this.resources,f);
    for(const f of m.fish)if(m.nativeCrownInFront(f))drawSwimmer(f);
    if(m.hasBlip&&!nativeDraw)for(const f of m.livestock){
      const whale=m.activeWadsworth;
      if(f.dead||whale&&m.protectedGuppy(f)&&Math.abs(f.x-whale.x)<8&&Math.abs(f.y-whale.y)<8)continue;
      const species=f instanceof Ultra?'ultra':f instanceof Grubber?'grubber':f instanceof Penta?'penta':f instanceof Breeder?'breeder':f instanceof Gekko?'gekko':f instanceof Oscar?'oscar':'guppy';
      drawBlipHunger(g,this.resources,species,f.x,f.y,f.hunger,f.timesFed,true,false,f.halfSize*2);
    }
    const drawAliens=()=>{for(const a of [...(m.boss?[m.boss]:[]),...(m.nativeWarps?[...m.aliens.filter(a=>!(a instanceof Bilaterus)),...m.aliens.filter(a=>a instanceof Bilaterus)]:m.aliens),...m.miniAliens]){
      if(a instanceof Bilaterus){
        if(a.nativeBilaterus){
          const head=(h:typeof a.active)=>{
            // Source DrawHead updates passive facing even when the
            // spawn animation's DrawHeadHelper emits no image.
            if(h!==a.active)m.deliverNativeBilHeadDraw(a);
            if(a.spawn>=7)return;
            const pose=nativeBilHeadPose(a,h),n=h.native!,src=new Rect(pose.frame*80,pose.row*80,80,80);
            g.PushState();
            if(a.spawn>0){
              let ratio=Math.fround(a.spawn/7);
              if(h===a.active){ratio=Math.fround(ratio*Math.fround(.8));ratio=Math.fround(ratio*ratio);}
              const inset=Math.trunc(Math.fround(80*ratio));
              g.DrawImageMirror(im('BILATERUS'),new Rect(n.ix+Math.trunc(inset/2),n.iy+Math.trunc(inset/2),80-inset,80-inset),src,pose.mirror);
            }else{
              g.DrawImageMirror(im('BILATERUS'),n.ix,n.iy,src,pose.mirror);
              if(h.hitFlash){g.SetDrawMode(Graphics.DRAWMODE_ADDITIVE);g.SetColorizeImages(true);g.SetColor(new Color(255,255,255,h.hitFlash*25));g.DrawImageMirror(im('BILATERUS'),n.ix,n.iy,src,pose.mirror);}
            }
            g.PopState();
          };
           const bone=(i:number)=>{
             if(a.spawn)return;
             const b=a.bones[i],n=b.native!,prev=i===0?a.active:a.bones[i-1],frame=bilaterusBoneFrame(b.x,prev.x);
             // DrawBoneHelper blits the entire atlas at a negative
             // offset inside an 80x80 clipped Widget. An explicit
             // source rectangle is the equivalent visible subimage.
             if(m.nativeCrownOrderEnabled){
               g.PushState();try{
                 g.ClipRect(n.ix,n.iy,80,80);
                 const src=new Rect(frame*80,(6+i%2)*80,80,80),image=im('BILATERUS');
                 g.DrawImage(image,n.ix,n.iy,src);
                 if(n.flash>0){g.SetDrawMode(Graphics.DRAWMODE_ADDITIVE);g.SetColorizeImages(true);g.SetColor(new Color(255,255,255,n.flash*25));g.DrawImage(image,n.ix,n.iy,src);}
               }finally{g.PopState();}
             }else{
               g.DrawImageCel(im('BILATERUS'),n.ix,n.iy,frame,6+i%2);
               if(m.nativeWarps&&n.flash>0){g.PushState();g.SetDrawMode(Graphics.DRAWMODE_ADDITIVE);g.SetColorizeImages(true);g.SetColor(new Color(255,255,255,n.flash*25));g.DrawImageCel(im('BILATERUS'),n.ix,n.iy,frame,6+i%2);g.PopState();}
             }
           };
           if(a.nativeBilOrder){
             for(const part of nativeBilParts(a)){
               if('kind' in part){head(part);if(part===a.active&&m.hasBlip)drawAlienHealthBar(g,this.resources,part.native!.ix,part.native!.iy,80,a.health,100,true);}
               else bone(a.bones.indexOf(part));
             }
           }else{
             if(a.passive)head(a.passive);for(let i=5;i>=0;i--)bone(i);head(a.active);
             if(m.hasBlip&&!a.spawn)drawAlienHealthBar(g,this.resources,a.active.native!.ix,a.active.native!.iy,80,a.health,100,true);
           }
          continue;
        }
        const drawHead=(h:typeof a.active)=>{
          g.PushState();if(h.hitFlash){g.SetColorizeImages(true);g.SetColor(new Color(255,130,130));}
          g.DrawImageMirror(im('BILATERUS'),Math.trunc(h.x),Math.trunc(h.y),new Rect(h.frame*80,(h.kind===1?2:5)*80,80,80),h.vx>0);g.PopState();
        };
        if(a.passive)drawHead(a.passive);
        if(!a.spawn)for(let i=a.bones.length-1;i>=0;i--){
          const b=a.bones[i],prev=i===0?a.active:a.bones[i-1];
          const frame=bilaterusBoneFrame(b.x,prev.x);
          g.DrawImageCel(im('BILATERUS'),Math.trunc(b.x),Math.trunc(b.y),frame,6+i%2);
        }
        drawHead(a.active);
        if(m.hasBlip&&m.tank!==5&&!a.spawn)drawAlienHealthBar(g,this.resources,a.x,a.y,80,a.health,100,true);
        continue;
      }
      const cell=a instanceof MiniSylv?80:160,psycho=a instanceof Psychosquid,gus=a instanceof Gus,uly=a instanceof Ulysees;
      const art=a instanceof Cyrax?'BOSS':a instanceof MiniSylv?'MINISYLV':gus?'GUS':uly?'ULYSSES':a instanceof Destructor?'DESTRUCTOR':psycho?'PSYCHOSQUID':a.balrog?'BALROG':'SYLV';
      const gusFoodHit=gus&&m.tank!==5&&a.hitFlash>0;
      const row=gusFoodHit?2:psycho?(a.transition?4:(a.healing?2:0)+(a.turn?1:0)):uly&&a.launchFlash?2:(a.turn?1:0);
      const mirror=gusFoodHit||psycho&&a.transition||uly&&a.launchFlash?a.vx>=0:a.mirror;
      const mapped=a.nativeSwimmer||gus&&a.nativeGus||a instanceof Destructor&&a.nativeGround;
      const x=mapped?a.worldX??Math.trunc(a.x):a.x,y=mapped?a.worldY??Math.trunc(a.y):a.y;
      if(nativeDraw&&mapped){
        drawNativeOrdinaryAlien(g,this.resources,art as NativeOrdinaryAlienArt,{x,y,vx:a.vx,turn:a.turn,frame:a.frame,spawn:a.spawn,hitFlash:a.hitFlash,health:a.health,
          special:a instanceof Destructor?a.launchFlash:psycho?a.transition:0,healing:psycho&&a.healing},m.hasBlip);
        continue;
      }
      const visible=drawAlienSprite(g,this.resources,{art,x,y,size:cell,row,frame:gusFoodHit?Math.min(9,a.hitFlash):a.frame,mirror,spawn:a.spawn,hit:a.hitFlash,
        healing:psycho&&a.healing,gusFoodHit,mini:a instanceof MiniSylv,launchFlash:a instanceof Destructor?a.launchFlash:undefined});
      if(visible&&(a instanceof Cyrax||m.hasBlip&&m.tank!==5)){
        const max=a instanceof Cyrax?a.maxHealth:uly?220:a instanceof Destructor?150:psycho?260:gus?100:a.balrog?130:a.strong?60:50;
        drawAlienHealthBar(g,this.resources,x,y,cell,a.health,max);
      }
    }};
    if(m.tank!==5)drawAliens();
    for(const s of m.petCopies('stinky')){g.DrawImageMirror(im('STINKY'),Math.trunc(s.x),s.y,new Rect(s.frame*80,s.row*80,80,80),s.mirror);}
    for(const p of m.petCopies('clyde')){g.DrawImageCel(im('CLYDE'),Math.trunc(p.x),Math.trunc(p.y),p.frame,0);}
    for(const p of m.petCopies('rufus')){g.DrawImageCel(im('RUFUS'),Math.trunc(p.x),p.y,p.frame,p.row);}
    for(const p of m.petCopies('rhubarb')){g.DrawImageCel(im('RHUBARB'),Math.trunc(p.x),p.y,p.frame,p.row);}
    for(const p of m.petCopies('niko').filter(p=>p!==m.niko)){g.DrawImageCel(im('NIKO'),p.x,p.y,p.frame,p.row);}
    for(const p of m.petCopies('itchy')){g.DrawImageMirror(im('ITCHY'),Math.trunc(p.x),Math.trunc(p.y),new Rect(p.frame*80,p.row*80,80,80),p.mirror);}
    for(const p of m.petCopies('prego')){if(nativeDraw)drawNativeOrdinaryPet(g,this.resources,'PREGO',p,!!m.alien);else g.DrawImageMirror(im('PREGO'),Math.trunc(p.x),Math.trunc(p.y),new Rect(p.birthFrame*80,p.row*80,80,80),p.mirror);}
    for(const p of m.petCopies('zorf')){
      const pose=m.tank===5?{frame:p.frame,row:p.row}:classicZorfPose(p);
      g.DrawImageMirror(im('ZORF'),Math.trunc(p.x),Math.trunc(p.y),new Rect(pose.frame*80,pose.row*80,80,80),p.mirror);
    }
    for(const p of m.petCopies('vert')){g.DrawImageCel(im('VERT'),Math.trunc(p.x),Math.trunc(p.y),p.frame,0);}
    for(const p of m.petCopies('meryl')){g.DrawImageMirror(im('MERYL'),Math.trunc(p.x),Math.trunc(p.y),new Rect(p.frame*80,p.row*80,80,80),p.mirror);}
    for(const p of m.petCopies('wadsworth')){g.DrawImageMirror(im('WADSWORTH'),Math.trunc(p.x),Math.trunc(p.y),new Rect(p.mouthFrame*80,p.row*80,80,80),p.mirror);}
    for(const p of m.petCopies('seymour')){g.DrawImageMirror(im('SEYMOUR'),Math.trunc(p.x),Math.trunc(p.y),new Rect(p.frame*80,p.row*80,80,80),p.mirror);}
    for(const p of m.petCopies('shrapnel')){g.DrawImageMirror(im('SHRAPNEL'),Math.trunc(p.x),Math.trunc(p.y),new Rect(p.frame*80,p.row*80,80,80),p.mirror);}
    for(const p of m.petCopies('gumbo')){
      const x=Math.trunc(p.x),y=Math.trunc(p.y),src=new Rect(p.frame*80,p.row*80,80,80);
      g.DrawImageMirror(im('GUMBO'),x,y,src,p.mirror);
      if(p.battle){g.PushState();g.SetColorizeImages(true);g.SetDrawMode(Graphics.DRAWMODE_ADDITIVE);
        g.SetColor(new Color(255,255,0,Math.trunc(Math.abs(p.light)*255)));g.DrawImageMirror(im('GUMBOLIGHT'),x,y,src,p.mirror);g.PopState();}
    }
    for(const p of m.petCopies('blip')){if(nativeDraw)drawNativeOrdinaryPet(g,this.resources,'BLIP',p,!!m.alien);else g.DrawImageMirror(im('BLIP'),Math.trunc(p.x),Math.trunc(p.y),new Rect(p.frame*80,p.row*80,80,80),p.mirror);}
    for(const p of m.petCopies('nimbus')){g.DrawImageMirror(im('NIMBUS'),Math.trunc(p.x),p.y,new Rect(p.frame*80,p.row*80,80,80),p.mirror);}
    for(const p of m.petCopies('amp')){
      if(nativeDraw){drawNativeOrdinaryPet(g,this.resources,'AMP',p,!!m.alien);continue;}
      const x=Math.trunc(p.x),y=Math.trunc(p.y),src=new Rect(p.frame*160,p.row*60,160,60);
      g.DrawImageMirror(im('AMP'),x,y,src,p.mirror);
      if(p.ready||p.chargeTicks<0&&!m.alien){
        g.PushState();g.SetDrawMode(Graphics.DRAWMODE_ADDITIVE);g.SetColorizeImages(true);
        g.SetColor(new Color(255,p.clicks===2?100:p.clicks===1?200:255,p.clicks?100:200,Math.min(255,Math.trunc(Math.abs(p.pulse)*510))));
        g.DrawImageMirror(im('AMPCHARGE'),x,y,src,p.mirror);g.PopState();
      }
    }
    for(const p of m.petCopies('gash')){if(nativeDraw)drawNativeOrdinaryPet(g,this.resources,'GASH',p,!!m.alien);else g.DrawImageMirror(im('GASH'),Math.trunc(p.x),Math.trunc(p.y),new Rect(p.frame*80,p.row*80,80,80),p.mirror);}
    for(const p of m.petCopies('angie')){
      const x=Math.trunc(p.x),y=Math.trunc(p.y),src=new Rect(p.frame*80,p.row*80,80,80);
      g.DrawImageMirror(im('ANGIE'),x,y,src,p.mirror);
      g.PushState();g.SetDrawMode(Graphics.DRAWMODE_ADDITIVE);g.SetColorizeImages(true);g.SetColor(new Color(255,255,255,Math.trunc(Math.abs(p.pulse)*255)));
      g.DrawImageMirror(im('HALO'),x,y,src,p.mirror);g.PopState();
    }

    for(const key of ['presto','brinkley','nostradamus','stanley','walter'] as const)for(const p of m.petCopies(key)){
      const image=im(key.toUpperCase());g.DrawImageMirror(image,Math.trunc(p.x),Math.trunc(p.y),new Rect(p.frame*80,p.row*80,80,80),p.mirror);
    }
    for(const ball of m.stanleyBalls){
      if(ball.intercept){
        if(ball.intercept.removed)continue;
        const x=ball.x+25,y=ball.y+25,tx=ball.intercept.x+40,ty=ball.intercept.y+40;
        const q=interceptBallPosition({x,y,age:ball.duration===undefined?0:ball.age,duration:ball.duration??interceptionDuration(x,y,tx,ty),variant:ball.variant},tx,ty);
        g.DrawImageCel(im('BALLS'),Math.trunc(q.x)-25,Math.trunc(q.y)-25,ball.age%10,ball.variant);
      }else g.DrawImageCel(im('BALLS'),Math.trunc(ball.x),Math.trunc(ball.y),stanleyFrame(ball),ball.variant);
    }
    if(m.prestoPet){
      const p=m.prestoPet,f=this.resources.GetFontThrow('FONT_JUNGLEFEVER10OUTLINE'),w=f.StringWidth(lt(this.resources,'Presto')),x=Math.trunc(p.x+(m.prestoId===16?80:40)-w/2),y=Math.trunc(p.y+(m.prestoId===16?58:78));
      g.SetFont(f);g.SetColor(new Color(0xaaffaa));g.DrawString(lt(this.resources,'Presto'),x,y);
      if(m.prestoCooldown){g.PushState();g.ClipRect(x+Math.floor(w*(360-m.prestoCooldown)/360),y-f.GetAscent(),w,f.GetHeight());g.SetColor(new Color(0xff3333));g.DrawString(lt(this.resources,'Presto'),x,y);g.PopState();}
    }
    if(m.tank===5)drawAliens();
    const drawMappedMissile=(missile:typeof m.missiles[number])=>{
      if(!missile.removed&&missile.nativeMissile)drawNativeProjectile(g,this.resources,missile instanceof EnergyBall?'energy':'missile',
        missile.nativeMissile.ix,missile.nativeMissile.iy,missile.frame,missile instanceof EnergyBall&&missile.reflected);
    };
    const drawMappedFragment=(f:NonNullable<typeof m.nativeBilFragments>[number])=>{
      if(!f.removed)drawNativeProjectile(g,this.resources,f.kind===3?'bone':f.kind===4?'head1':'head2',
        f.nativeMissile.ix,f.nativeMissile.iy,f.frame,true,f.cycle);
    };
    for(const missile of m.missiles){
      if(m.nativeDynamicDrawEnabled&&missile.nativeMissile?.drawRank!==undefined)continue;
      const f=missile.target,whale=m.activeWadsworth;
      if(!nativeDraw&&!missile.removed&&!f.dead&&!(whale&&m.protectedGuppy(f)&&Math.abs(f.x-whale.x)<8&&Math.abs(f.y-whale.y)<8))
        drawTargetMarker(g,this.resources,f.x,f.y,f.halfSize*2,missile.age);
      if(nativeDraw&&missile.nativeMissile){
        drawMappedMissile(missile);
        continue;
      }
      if(missile instanceof EnergyBall){
        g.PushState();g.SetDrawMode(Graphics.DRAWMODE_ADDITIVE);g.SetColorizeImages(true);
        g.SetColor(missile.reflected?new Color(175,175,50):new Color(100,100,255,55));
        g.DrawImageCel(im('ENERGYBALL'),Math.trunc(missile.x),Math.trunc(missile.y),missile.frame%5);
        g.SetColor(new Color(100,100,255));g.DrawImageCel(im('ENERGYBALL'),Math.trunc(missile.x),Math.trunc(missile.y),5);g.PopState();
      }else g.DrawImageCel(im('MISSILE'),Math.trunc(missile.x),Math.trunc(missile.y),missile.frame);
    }
    for(const f of m.nativeBilFragments??[]){
      if(nativeDraw){
        if(!m.nativeDynamicDrawEnabled||f.nativeMissile.drawRank===undefined)drawMappedFragment(f);
        continue;
      }
      const n=f.nativeMissile,src=new Rect(f.frame*80,(f.kind===3?6:f.kind===5?1:4)*80,80,80);
      g.DrawImageMirror(im('BILATERUS'),n.ix,n.iy,src,f.kind!==3&&f.cycle%2===0);
    }
    if(m.nativeShotList)drawNativeShotQueue(g,m.nativeShotList,m.weaponLevel,im,rgba=>new Color(...rgba),Graphics.DRAWMODE_NORMAL,Graphics.DRAWMODE_ADDITIVE,m.nativeCrownOrderEnabled);
    for(const shot of m.shots){
      g.PushState();g.SetColorizeImages(true);
      const frame=Math.max(0,shot.age-1),x=Math.trunc(shot.x),y=Math.trunc(shot.y);
      const level=m.weaponLevel,row=level>=10?4:level>6?2:0;
      const rgb=[0x32b4c8,0xff0000,0xff3700,0xffc800,0x7dff5a,0x0ac823,0x0596fa,0xa000ff,0xff0000,0x32b4c8,0xeb00d7][level-2];
      g.SetColor(new Color(rgb,100));g.DrawImageCel(im('LASERS'),x,y,frame,row);
      g.SetDrawMode(Graphics.DRAWMODE_ADDITIVE);g.SetColor(new Color(rgb));
      g.DrawImageCel(im('LASERS'),x,y,frame,row);g.SetColor(Color.White);
      g.DrawImageCel(im('LASERS'),x,y,frame,row+1);g.PopState();
    }
    drawDeathBursts(g,this.resources,m,m.tickCount);
    drawChomps(g,this.resources,m,m.tickCount);
    for(const s of m.nativeOscarShots??[]){
      const frame=Math.floor(s.age/2)-1;if(frame<0)continue;
      g.PushState();g.SetColorizeImages(true);g.SetColor(new Color(255,255,255,s.alpha));
      g.DrawImageCel(this.resources.GetImageThrow('IMAGE_CHOMP'),s.x,s.y,frame);g.PopState();
    }
    for(const s of m.nativeGusShots??[]){
      const frame=Math.floor(s.age/2)-1;if(frame<0)continue;
      const name=['','CHOMP','','EXPLOSION','EXPLOSIONSMALL','EXPLOSIONTINY','SMOKETINY','SMOKESMALL','SMOKEMISSILE'][s.type];
      if(!name)continue;
      g.PushState();g.SetColorizeImages(true);g.SetColor(new Color(255,255,255,s.alpha));
      if(s.type===3||s.type===4)g.SetDrawMode(Graphics.DRAWMODE_ADDITIVE);
      g.DrawImageCel(im(name),s.x,s.y,frame);g.PopState();
    }
    // Board::SortGameObjects: Niko pearls are above ordinary coins.
    for(const coin of m.coins)if(coin.kind!=='larva'&&coin.kind!=='pearl')drawCoin(coin);
    for(const coin of m.coins)if(coin.kind==='pearl')drawCoin(coin);
    if(!m.nativeBoardClock){drawTankBubbles(g,this.resources,m,m.tickCount,bg);g.DrawImage(im('MENUBAR'),0,0);}
    const f=this.resources.GetFontThrow('FONT_CONTINUUMBOLD12'),money=String(m.money);
    g.SetFont(f);if(!m.nativeEconomy){g.SetColor(new Color(0x6efa6e));g.DrawString(money,615-f.StringWidth(money),40+f.GetAscent());}
    if(!nativeDraw)levelLabel();
    if(!m.timeTrial&&hasExtra(m,EXTRA.time)){const t=m.elapsedSeconds;g.SetColor(new Color(0xa58c50));g.DrawString(tr(this.resources,'Time: {0}',`${Math.floor(t/60)}:${String(t%60).padStart(2,'0')}`),540,470);}
    if(m.timeTrial){const t=m.secondsRemaining;g.DrawString(tr(this.resources,'Time Remaining: {0}',`${Math.floor(t/60)}:${String(t%60).padStart(2,'0')}`),465,470);}
    if(m.nativeMessage){
      drawNativeMessage<Image,Font,Color>(g,{nativeMessage:m.nativeMessage,message:m.message,messageTicks:m.messageTicks},name=>this.resources.GetFontThrow('FONT_'+name),rgb=>new Color(rgb),text=>lt(this.resources,text));
    }else if(m.messageTicks>0){
      const outline=this.resources.GetFontThrow('FONT_CONTINUUMBOLD14OUTLINE'),body=this.resources.GetFontThrow('FONT_CONTINUUMBOLD14');
      const message=lt(this.resources,m.message),x=92+Math.trunc((460-outline.StringWidth(message))/2),y=448+outline.GetAscent();
      g.SetFont(outline);g.SetColor(new Color((m.message==='ENEMY APPROACHING'||m.message==='MULTIPLE ALIEN SIGNATURES DETECTED'||m.message==='ALIEN SIGNATURE TYPE-G DETECTED'||m.message==='ALIEN SIGNATURE TYPE-D DETECTED'||m.message==='ALIEN SIGNATURE TYPE-P DETECTED'||m.message==='ALIEN SIGNATURE TYPE-U DETECTED'||m.message==='ALIEN SIGNATURE TYPE-B DETECTED')?0x641414:0x004b00));g.DrawString(message,x,y);
      g.SetFont(body);g.SetColor(new Color((m.message==='ENEMY APPROACHING'||m.message==='MULTIPLE ALIEN SIGNATURES DETECTED'||m.message==='ALIEN SIGNATURE TYPE-G DETECTED'||m.message==='ALIEN SIGNATURE TYPE-D DETECTED'||m.message==='ALIEN SIGNATURE TYPE-P DETECTED'||m.message==='ALIEN SIGNATURE TYPE-U DETECTED'||m.message==='ALIEN SIGNATURE TYPE-B DETECTED')?0xff3232:0xb4fa5a));g.DrawString(message,x,y);
    }
    if(m.nativeDynamicDrawEnabled){
      for(const e of m.nativeDrawTail){
        if(e.kind==='overlay')drawNativeBubbleOverlay(g,m.nativeBubbleOverlay!,im('BUBBLES'),Graphics.DRAWMODE_ADDITIVE);
        else if(e.kind==='missile')drawMappedMissile(e.ref);
        else if(e.kind==='fragment')drawMappedFragment(e.ref);
        else{const b=this.slots.get(e.ref.id);if(b&&drawChild)drawChild(b);}
      }
    }else if(m.nativeBoardClock)drawNativeBubbleOverlay(g,m.nativeBubbleOverlay!,im('BUBBLES'),Graphics.DRAWMODE_ADDITIVE);
    else for(const p of m.blipInvasionPreviews)
      drawTargetMarker(g,this.resources,p.x,p.y,p.kind==='bilaterus'?80:160,m.tickCount,p.phase);
    drawClassicManualBubbles(g,this.resources,m,m.tickCount);drawClassicExtraNotice(g,this.resources,m,m.tickCount);
    if(m.beginner&&m.guppyUnlocked&&!m.eggUnlocked&&m.fish.length===2){
      g.DrawImage(im('HELPARROW'),40,70);g.SetFont(this.resources.GetFontThrow('FONT_JUNGLEFEVER10OUTLINE'));
      g.SetColor(new Color(0x6efa6e));g.DrawString(lt(this.resources,'Click here to'),65,95);g.DrawString(lt(this.resources,'buy fish!'),83,107);
    }
    if(m.tank===5&&m.bossDefeated){
      g.DrawImage(im('HELPARROW'),460,70);g.SetFont(this.resources.GetFontThrow('FONT_JUNGLEFEVER10OUTLINE'));g.SetColor(new Color(0x6efa6e));g.DrawString(lt(this.resources,'Click here to'),485,95);g.DrawString(lt(this.resources,'end the level!'),480,107);
    }
    if(m.beginner&&m.eggUnlocked&&m.eggPieces===0){
      g.DrawImage(im('HELPARROW'),460,70);g.SetFont(this.resources.GetFontThrow('FONT_JUNGLEFEVER10OUTLINE'));
      g.SetColor(new Color(0x6efa6e));g.DrawString(lt(this.resources,'Click here to'),485,95);g.DrawString(lt(this.resources,'buy egg piece!'),480,107);
    }
  }
}
