// SPDX-License-Identifier: AGPL-3.0-only
// Breeder.cpp::Init / Update / HungryLogic / HungryBehavior / FindNearestFood
// / CollideWithFood / UpdateAnimations. See docs/breeder-integration-candidate.zh-CN.md.
// A typed version of the pinned preview02 kernel. Game effects are supplied
// by the Board adapter; test tapes and fixture objects are only in tools/qa.
export interface BreederState {
mXD:number;mYD:number;mVX:number;mVY:number;mPrevVX:number;mSpeedMod:number;mX:number;mY:number;mWidth:number;mHeight:number;mXDirection:number;m0x17c:number;mYMax:number;mYMin:number;mXMin:number;mXMax:number;m0x1a4:number;mHunger:number;m0x1a8:number;mSpecialMovementStateChangeTimer:number;m0x1b8:number;mSwimAnimationTimer:number;mVXAbs:number;mAnimationIndex:number;mTurnAnimationTimer:number;mEatingAnimationTimer:number;m0x1d0:number;m0x1d4:number;mMovementState:number;mGrowthAnimationTimer:number;mBoughtTimer:number;mSize:number;mSpeedySpeedState:number;mVoraciousScreamCounter:number;mExoticDietFoodType:number;m0x1dc:number;mClip:number;mMouseVisible:number;mSpeedy:number;mInvisible:number;
}
export interface BreederWorld {
mode:number;board:number;pause:number;alien:number;bilaterus:number;gumbo:number;gumboX:number;gumboY:number;special:number;attractX:number;attractY:number;shouldDie:number;initSize:number;initRight:number;initX:number;initY:number;
}
export interface BreederPellet {id:number;x:number;y:number;exoticType:number;cantEatTimer:number;}
export interface BreederContext {
    world:BreederWorld;
    food:BreederPellet[];
    seed:(bound:number)=>number;
    rand:(bound:number)=>number;
    emit:(name:string,...args:number[])=>void;
    shouldDie:()=>boolean;
    meal:(food:BreederPellet,state:BreederState)=>void;
    remove:(food:BreederPellet)=>void;
    missile?:boolean;
}
export function createBreederState():BreederState {
    return {"mXD":0,"mYD":0,"mVX":0,"mVY":0,"mPrevVX":0,"mSpeedMod":0,"mX":0,"mY":0,"mWidth":0,"mHeight":0,"mXDirection":0,"m0x17c":0,"mYMax":0,"mYMin":0,"mXMin":0,"mXMax":0,"m0x1a4":0,"mHunger":0,"m0x1a8":0,"mSpecialMovementStateChangeTimer":0,"m0x1b8":0,"mSwimAnimationTimer":0,"mVXAbs":0,"mAnimationIndex":0,"mTurnAnimationTimer":0,"mEatingAnimationTimer":0,"m0x1d0":0,"m0x1d4":0,"mMovementState":0,"mGrowthAnimationTimer":0,"mBoughtTimer":0,"mSize":0,"mSpeedySpeedState":0,"mVoraciousScreamCounter":0,"mExoticDietFoodType":0,"m0x1dc":0,"mClip":0,"mMouseVisible":0,"mSpeedy":0,"mInvisible":0};
}
const trunc = Math.trunc;
const approach = (v:number, target:number, delta:number) => v < target ? v + delta : v > target ? v - delta : v;
const capNudge = (v:number, delta:number, lower:number, upper:number) =>
    delta < 0 ? (v > lower ? v + delta : v)
              : (v < upper ? v + delta : v);

// The cap in this rule is a condition on the PREVIOUS velocity, not a clamp
// on the resulting velocity. Do not replace with Math.min/Math.max.
function horizontalChase(v:number, dx:number, fast:boolean) {
    const limit = fast ? 4 : 3;
    const magnitude = Math.abs(dx);
    if (magnitude === 0) return v;
    const force = magnitude > 8 ? (fast ? 1.3 : 1)
                : magnitude > 4 ? (fast ? .2 : .1) : .05;
    return capNudge(v, -Math.sign(dx) * force, -limit, limit);
}
function verticalChase(v:number, dy:number, fast:boolean) {
    const lower = fast ? -3 : -2;
    const upper = fast ? 4 : 3;
    if (dy > 6) return capNudge(v, fast ? -1 : -.6, lower, upper);
    if (dy < -6) return capNudge(v, fast ? 1.3 : 1, lower, upper);
    if (dy > 0) return capNudge(v, fast ? -.5 : -.3, lower, upper);
    if (dy < 0) return capNudge(v, fast ? .7 : .5, lower, upper);
    return v;
}
export function findNearestFood(s:BreederState,c:BreederContext) {
    if (s.mExoticDietFoodType !== 0) throw new Error("exotic diet outside candidate scope");
    const cx=trunc(s.mXD+40), cy=trunc(s.mYD+40);
    let best:BreederPellet|null=null, bestDist=100000000;
    for (const f of c.food) {
        if (f.exoticType === 2 || f.cantEatTimer !== 0) continue;
        const dx=cx-(f.x+20),dy=cy-(f.y+20);
        const d=dx*dx+dy*dy;
        if (d<bestDist) {bestDist=d;best=f;}
    }
    if (bestDist<10000) {
        c.emit("scream",150);
        s.mSpeedySpeedState=100;
    }
    return best;
}
export function collideWithFood(s:BreederState,c:BreederContext) {
    if (s.mExoticDietFoodType !== 0) throw new Error("exotic diet outside candidate scope");
    const cx=trunc(s.mXD+40),cy=trunc(s.mYD+35);
    // Native loop increments the index even after list removal. Do not
    // substitute a copied list, backwards traversal or filter().
    for (let i=0;i<c.food.length;i++) {
        const f=c.food[i];
        const dx=cx-f.x,dy=cy-f.y;
        if (dx>0 && dx<40 && dy>0 && dy<35 &&
            f.exoticType!==2 && f.cantEatTimer===0) {
            c.meal(f,s);
            c.remove(f);
            if (s.mEatingAnimationTimer===0) {
                s.mEatingAnimationTimer=8;
                c.emit("showInvisibility");
            }
        }
        // The approach animation is deliberately NOT gated by exoticType.
        if (s.mEatingAnimationTimer===0 && f.cantEatTimer===0 &&
            dx>-15 && dx<55 && dy>-5 && dy<40) {
            s.mEatingAnimationTimer=20;
            c.emit("showInvisibility");
        }
    }
}
export function hunt(s:BreederState,c:BreederContext) {
    const food=findNearestFood(s,c);
    if (s.mSpecialMovementStateChangeTimer>2) {
        if (!food) return false;
        s.mSpecialMovementStateChangeTimer=0;
        const dx=trunc(s.mXD+40)-(food.x+20);
        const dy=trunc(s.mYD+45)-(food.y+20);
        const fast=s.mHunger<=300;
        s.mVX=horizontalChase(s.mVX,dx,fast);
        s.mVY=verticalChase(s.mVY,dy,fast);
        if(s.mVXAbs<5) s.mVXAbs++;
    }
    if(food) collideWithFood(s,c);
    return food!==null;
}
const invasion = (w:BreederWorld) => Boolean(w.alien || w.bilaterus);
export function hungerLogic(s:BreederState,c:BreederContext) {
    c.emit("hungerAnimCounter");
    if (!invasion(c.world)) c.emit("hungerCounter");
    if(c.shouldDie()) {
        c.emit("die",1);
        return false;
    }
    return s.mHunger<500 &&
        (!invasion(c.world) || (c.world.alien!==0 && c.world.alien!==1)) &&
        hunt(s,c);
}
export function animate(s:BreederState,c:BreederContext) {
    if(s.mInvisible) c.emit("updateInvisible");
    if (s.mPrevVX<0 && s.mVX>0) s.mTurnAnimationTimer=-20;
    else if (s.mPrevVX>0 && s.mVX<0) s.mTurnAnimationTimer=20;
    s.mTurnAnimationTimer-=Math.sign(s.mTurnAnimationTimer);
    if(s.mEatingAnimationTimer!==0) s.mEatingAnimationTimer--;
    if (s.mTurnAnimationTimer!==0) {
        s.mAnimationIndex=9-trunc(Math.abs(s.mTurnAnimationTimer)/2);
    } else if (s.mEatingAnimationTimer>0) {
        s.mAnimationIndex=9-trunc(s.mEatingAnimationTimer/2);
    } else {
        s.mSwimAnimationTimer+=s.mVXAbs<2 ? 1 : 2;
        if (s.mSwimAnimationTimer>=20) s.mSwimAnimationTimer=0;
        s.mAnimationIndex=trunc(s.mSwimAnimationTimer/2);
    }
    if(s.mPrevVX!==s.mVX && s.mPrevVX!==0 && s.mVX!==0) s.mPrevVX=s.mVX;
    // Missile pointer is null in preview01 input protocol.
    if(c.missile) c.emit("crosshair");
    if(s.mVoraciousScreamCounter>100 && s.mTurnAnimationTimer===0) s.mAnimationIndex=4;
    if(s.mGrowthAnimationTimer>0) s.mGrowthAnimationTimer--;
}

function moveTowardGumbo(s:BreederState,w:BreederWorld) {
    const dx=s.mXD-w.gumboX,dy=s.mYD-w.gumboY+20;
    const ax=Math.abs(dx);
    if(ax!==0) {
        const mag=ax>10 ? 1.3 : ax>5 ? .2 : .05;
        s.mVX=capNudge(s.mVX,-Math.sign(dx)*mag,-4,4);
    }
    // Two successive vertical adjustments may occur in the same update.
    if (dy>5) s.mVY=capNudge(s.mVY,-1,-3,4);
    else if(dy<-5) s.mVY=capNudge(s.mVY,1.3,-3,4);
    if(dy>0) s.mVY=capNudge(s.mVY,-.5,-3,4);
    else if(dy<0) s.mVY=capNudge(s.mVY,.7,-3,4);
    if(s.mY<=s.mYMin && s.mVY<0) s.mVY=0;
    if(s.mVXAbs<5) s.mVXAbs++;
}
function ordinaryMotion(s:BreederState) {
    const state=s.mMovementState;
    const ready=s.mSpecialMovementStateChangeTimer>39;
    const bought=s.mBoughtTimer!==0;
    if(state>=0 && state<=2) {
        if(!bought) s.mVY=state===0?.5:-.5;
        if(ready) {
            s.mSpecialMovementStateChangeTimer=0;
            if(state===0) {
                if(s.mVX<-.5) s.mVX+=.5;
                else if(s.mVX>.5) s.mVX-=.5;
            } else s.mVX=approach(s.mVX,state===1?1:-1,1);
            s.mVXAbs=trunc(Math.abs(s.mVX));
        }
        s.mYD-=(state===0?.25:.5)/s.mSpeedMod;
    } else if(state===3 || state===4) {
        if(ready) {
            s.mSpecialMovementStateChangeTimer=0;
            s.mVX=approach(s.mVX,state===3?-1:1,1);
            s.mVY=approach(s.mVY,3,1);
            if(s.mVXAbs<5) {
                if(s.mVY>=4) {
                    if(s.mYD>240) s.mMovementState=0;
                } else s.mVXAbs++;
            } else s.mVXAbs--;
        }
        if(s.mYD>240) s.mMovementState=0;
    } else if(state>4) {
        if(!bought) s.mVY=s.mYD>=115?-.5:-.1;
        if(ready) {
            s.mSpecialMovementStateChangeTimer=0;
            const dir=s.mXDirection;
            if(dir===1 || dir===-1) {
                s.mVX+=dir*(s.mVX*dir<0?2:1);
                s.mVXAbs=trunc(Math.abs(s.mVX));
                if((dir===1 && s.mXD>250) || (dir===-1 && s.mXD<175)) {
                    s.mXDirection=-dir;
                    s.mVX-=dir*2;
                }
            }
        }
    }
}
function attractorMotion(s:BreederState,w:BreederWorld) {
    s.mVX=s.mVX<0?-.5:.5;
    if(s.mBoughtTimer===0) s.mVY=0;
    const x=s.mXD-w.attractX,y=s.mYD-w.attractY;
    if(Math.abs(x)>5) s.mXD-=Math.sign(x)*(Math.abs(x)>50?5:3);
    if(Math.abs(y)>5) s.mYD-=Math.sign(y)*(Math.abs(y)>50?4:3);
}
export function tick(s:BreederState,c:BreederContext) {
    const w=c.world;
    if(!w.board || w.pause) return;
    c.emit("counters");
    if(w.mode===1 || !w.special || s.mSize>1) {
        if(!hungerLogic(s,c)) {
            if(invasion(w) && w.gumbo) moveTowardGumbo(s,w);
            else ordinaryMotion(s);
        }
    } else attractorMotion(s,w);
    s.mSpecialMovementStateChangeTimer++;
    if(++s.m0x1b8>20) {
        s.m0x1b8=0;
        // Native evaluates the RNG first, including state -1.
        const roll=c.seed(10);
        if(roll===0 || s.mMovementState===-1) s.mMovementState=c.seed(9)+1;
    }
    if(!invasion(w)) c.emit("dropCoin");
    if(s.mBoughtTimer!==0) {
        s.mBoughtTimer--;
        s.mVY*=.9;
    }
    // This correction is intentionally asymmetric for negative velocity.
    if(s.mVX===0 || s.mVX===1 || s.mVX===2 || s.mVX===3)
        s.mYD+=(1-s.mVX*.25)/s.mSpeedMod;
    if(s.mYMax<321) s.mYD-=.25;
    s.mXD=Math.max(s.mXMin,Math.min(s.mXMax,s.mXD));
    s.mYD=Math.min(s.mYMax,s.mYD);
    if(s.mBoughtTimer<1 || s.mVY<=0) s.mYD=Math.max(s.mYMin,s.mYD);
    else if(s.mBoughtTimer>30) {
        if(c.seed(s.mBoughtTimer>40?1:2)===0) {
            const x=s.mX+40-c.seed(30);
            const y=s.mY+40-c.seed(30);
            c.emit("bubble",x,y);
        }
    }
    if(s.mYD<=s.mYMin && s.mMovementState===-1)
        s.mMovementState=c.seed(9)+1;
    if(s.mXD>s.mXMax-5 && s.mVX>.1) s.mVX-=.1;
    if(s.mXD<15 && s.mVX<-.1) s.mVX+=.1;
    animate(s,c);
    const speed=s.mSpeedy?(s.mSpeedySpeedState===0?.3:.8):s.mSpeedMod;
    s.mXD+=s.mVX/speed;
    s.mYD+=s.mVY/speed;
    s.mX=trunc(s.mXD);s.mY=trunc(s.mYD);
    c.emit("move",s.mX,s.mY);
}

export function initialize(s:BreederState,c:BreederContext,sized:boolean) {
    const w=c.world;
    Object.assign(s,{
        mXD:w.initX,mYD:w.initY,mX:w.initX,mY:w.initY,
        mClip:0,m0x1dc:0,mVX:0,mVY:-.5,mPrevVX:1,
        mWidth:80,mHeight:80,mXDirection:1,m0x17c:0,
        mYMax:370,mYMin:95,mXMin:10,mXMax:540,
    });
    if(c.seed(2)===0) {s.mVX=-.1;s.mPrevVX=-1;}
    s.mSpeedMod=[2,1.8,1.6][c.seed(3)];
    s.m0x1a4=0;s.mHunger=c.seed(200)+400;
    s.m0x1a8=w.mode===1?c.rand(9)+12:c.seed(2)+4;
    Object.assign(s,{
        mSpecialMovementStateChangeTimer:40,m0x1b8:0,
        mSwimAnimationTimer:0,mVXAbs:0,mAnimationIndex:0,
        mTurnAnimationTimer:0,mEatingAnimationTimer:0,m0x1d0:0,
        mMouseVisible:w.board&&invasion(w)?0:1,
        mGrowthAnimationTimer:0,mBoughtTimer:0,
    });
    s.mMovementState=c.seed(10);
    if(sized) {
        s.mVX=s.mPrevVX=w.initRight?1:-1;
        s.mSize=w.initSize;
    } else s.mSize=0;
    s.m0x1d4=(s.mSize===0||s.mSize===1)?1000+c.seed(400):800+c.seed(200);
}
