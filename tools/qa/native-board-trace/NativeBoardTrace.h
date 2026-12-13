// SPDX-License-Identifier: MIT
// Opt-in diagnostic instrumentation for the original WinFish engine.
// No dependency on WinFish classes. Enabled by a validated one-shot config.
// All writes on the engine thread; non-engine-thread RNG is counted, not used.
#ifndef WINFISH_NATIVE_BOARD_TRACE_H
#define WINFISH_NATIVE_BOARD_TRACE_H
#include <atomic>
#include <cmath>
#include <cstdint>
#include <cstdlib>
#include <fstream>
#include <iomanip>
#include <locale>
#include <sstream>
#include <string>
#include <thread>
#include <vector>
namespace WFTrace {
struct Action {int tick,x,y;};
struct Config {
 std::string id;
 uint32_t seed=0,global=0,mask=0;
 int level=0,limit=0;
 std::vector<Action> actions;
};
inline bool ReadConfig(std::istream& in,Config& c){
 std::string magic;uint64_t seed,global,mask;int count;
 if(!(in>>magic>>c.id>>seed>>global>>c.level>>c.limit>>mask>>count)||magic!="WFBTRACE1")return false;
 if(c.id.empty()||c.id.size()>80||c.id.find_first_not_of("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_")!=std::string::npos)return false;
 const uint64_t allowed=(1u<<3)|(1u<<13)|(1u<<16)|(1u<<17);
 if(seed>0xffffffffULL||global>0xffffffffULL||(mask&~allowed)||c.level<3||c.level>4||c.limit<1||c.limit>1200||count<0||count>10000)return false;
 if(mask!=((1u<<3)|(1u<<13)|(1u<<(c.level==3?16:17))))return false;
 c.seed=static_cast<uint32_t>(seed);c.global=static_cast<uint32_t>(global);c.mask=static_cast<uint32_t>(mask);c.actions.clear();
 int last=-1;
 for(int i=0;i<count;++i){Action a;if(!(in>>a.tick>>a.x>>a.y)||a.tick<last||a.tick<0||a.tick>=c.limit||a.x<0||a.x>639||a.y<0||a.y>479)return false;c.actions.push_back(a);last=a.tick;}
 std::string extra;return !(in>>extra);
}
template<class Word> inline uint32_t WordHash(const Word* words,int n){
 uint32_t h=2166136261u;
 for(int i=0;i<n;++i){uint32_t v=static_cast<uint32_t>(words[i]);for(int j=0;j<4;++j){h^=(v>>(8*j))&255u;h*=16777619u;}}
 return h;
}
struct State{
 std::atomic<bool> active{false};std::atomic<unsigned> offThread{0};
 bool requested=false,attempted=false;
 Config config;std::ofstream out;
 std::thread::id thread;
 const void* seed=nullptr;const void* global=nullptr;const void* owner=nullptr;
 const char* phase="startup";
 int step=0,ordinal=-1,nextAction=0;
 unsigned long long sequence=0;
 void (*beforeFrame)()=nullptr;void (*afterFrame)()=nullptr;
};
inline State& S(){static State s;return s;}
inline bool On(){return S().active.load(std::memory_order_acquire)&&std::this_thread::get_id()==S().thread;}
struct Number{double value;};
inline std::ostream& operator<<(std::ostream& o,Number n){if(std::isfinite(n.value))o<<n.value;else o<<"null";return o;}
inline void Id(std::ostream& o,const void* p){o<<'"'<<static_cast<unsigned long long>(reinterpret_cast<uintptr_t>(p))<<'"';}
inline std::ostream& Row(const char* type){
 State& s=S();return s.out<<"{\"type\":\""<<type<<"\",\"seq\":"<<s.sequence++<<",\"phase\":\""<<s.phase<<"\",\"step\":"<<s.step<<",\"ordinal\":"<<s.ordinal;
}
inline void CloseRow(){S().out<<"}\n";}
inline void Draw(const void* generator,int before,int after,unsigned long raw){
 State& s=S();if(!s.active.load(std::memory_order_acquire))return;
 if(std::this_thread::get_id()!=s.thread){++s.offThread;return;}
 auto& o=Row("draw");
 o<<",\"stream\":\""<<(generator==s.seed?"seed":generator==s.global?"global":"other")<<"\",\"before\":"<<before<<",\"after\":"<<after<<",\"raw\":"<<raw<<",\"owner\":";Id(o,s.owner);CloseRow();
}
inline void Event(const char* name,const void* obj,const void* related=nullptr,int kind=-1){
 if(!On())return;
 auto& o=Row("event");o<<",\"name\":\""<<name<<"\",\"id\":";Id(o,obj);o<<",\"related\":";Id(o,related);o<<",\"kind\":"<<kind;CloseRow();
}
struct OwnerScope{
 const void* previous=nullptr;bool enabled=false;
 OwnerScope(const void* p,bool update):enabled(On()){
  if(enabled){previous=S().owner;S().owner=p;if(update)Event("update",p);}
 }
 ~OwnerScope(){if(enabled)S().owner=previous;}
};
inline void Hit(const void* p,int x,int y){
 if(!On())return;
 auto& o=Row("hit");o<<",\"id\":";Id(o,p);o<<",\"localX\":"<<x<<",\"localY\":"<<y;CloseRow();
}
inline void InputCall(const char* name,const void* p,int x,int y,int click){
 if(!On())return;
 auto& o=Row("input-call");o<<",\"name\":\""<<name<<"\",\"id\":";Id(o,p);o<<",\"x\":"<<x<<",\"y\":"<<y<<",\"click\":"<<click;CloseRow();
}
inline void FoodRequest(int x,int y,int flags,bool rising,int delay,int quality){
 if(!On())return;
 auto& o=Row("food-request");o<<",\"x\":"<<x<<",\"y\":"<<y<<",\"flags\":"<<flags<<",\"rising\":"<<int(rising)<<",\"delay\":"<<delay<<",\"qualityOverride\":"<<quality;CloseRow();
}
// Observe only fields assigned by the parameterized Food constructor.
// The unknown m0x18c is deliberately NOT read by this snapshot.
template<class Food> inline void FoodState(const char* site,const Food* f){
 if(!On())return;
 auto& o=Row("food-state");o<<",\"site\":\""<<site<<"\",\"id\":";Id(o,f);
 o<<",\"x\":"<<Number{f->mXD}<<",\"y\":"<<Number{f->mYD}
  <<",\"ix\":"<<f->mX<<",\"iy\":"<<f->mY
  <<",\"vx\":"<<Number{f->mVX}<<",\"vy\":"<<Number{f->mVY}
  <<",\"delay\":"<<f->mCantEatTimer<<",\"frameDelay\":"<<f->m0x17c
  <<",\"animation\":"<<f->m0x178<<",\"fade\":"<<f->m0x180
  <<",\"foodType\":"<<f->mFoodType<<",\"exotic\":"<<f->mExoticFoodType
  <<",\"rising\":"<<int(f->m0x190)<<",\"riseFinished\":"<<int(f->m0x184)
  <<",\"pickedUp\":"<<int(f->mPickedUp)<<",\"mouseVisible\":"<<int(f->mMouseVisible);
 CloseRow();
}
// Replace an EXISTING evaluation with a transparent observer. No new
// m0x18c access, initialization, clamp, or cached value. The source
// itself does not establish that this int was initialized. A captured
// value is an observation of this instrumented build, not proof of UB-free
// source semantics or of a particular retail binary's initialization.
inline int FoodMode(const char* site,const void* f,int mode){
 if(On()){
  auto& o=Row("food-mode");o<<",\"site\":\""<<site<<"\",\"id\":";Id(o,f);
  o<<",\"mode\":"<<mode;CloseRow();
 }
 return mode;
}
template<class Breeder,class Food> inline void BreederMeal(const Breeder* b,const Food* f){
 if(!On())return;
 auto& o=Row("breeder-meal-state");o<<",\"id\":";Id(o,b);o<<",\"foodId\":";Id(o,f);
 o<<",\"x\":"<<Number{b->mXD}<<",\"y\":"<<Number{b->mYD}
  <<",\"ix\":"<<b->mX<<",\"iy\":"<<b->mY<<",\"hunger\":"<<b->mHunger
  <<",\"foodX\":"<<Number{f->mXD}<<",\"foodY\":"<<Number{f->mYD}
  <<",\"foodIX\":"<<f->mX<<",\"foodIY\":"<<f->mY
  <<",\"delay\":"<<f->mCantEatTimer<<",\"fade\":"<<f->m0x180
  <<",\"exotic\":"<<f->mExoticFoodType;
 CloseRow();
}
inline void BeforeFrame(){if(On()&&S().beforeFrame)S().beforeFrame();}
inline void AfterFrame(){if(On()&&S().afterFrame)S().afterFrame();}
inline void Stop(const char* reason){
 if(!On())return;
 auto& o=Row("end");o<<",\"reason\":\""<<reason<<"\",\"actionsApplied\":"<<S().nextAction<<",\"offThreadDraws\":"<<S().offThread.load();CloseRow();
 S().out.flush();S().active.store(false,std::memory_order_release);S().out.close();S().beforeFrame=nullptr;S().afterFrame=nullptr;
}
inline void Status(const char* path,const char* text){
 if(path&&*path){std::ofstream f((std::string(path)+".status.txt").c_str());f<<text<<"\n";}
}
inline bool Arm(const Config& c,const char* path,const void* seed,const void* global,const char* order,const char* compiler){
 State& s=S();if(!path||!*path||s.active.load()||s.out.is_open())return false;
 std::ifstream existing(path);if(existing.good()){Status(path,"Output exists: choose a fresh output path");return false;}existing.close();
 s.out.open(path,std::ios::out|std::ios::trunc);if(!s.out){Status(path,"Could not open output");return false;}
 s.out.imbue(std::locale::classic());s.out<<std::setprecision(17);
 s.config=c;s.seed=seed;s.global=global;s.thread=std::this_thread::get_id();s.phase="startup";s.step=0;s.ordinal=-1;s.nextAction=0;s.owner=nullptr;s.sequence=0;s.offThread=0;
 s.active.store(true,std::memory_order_release);
 #ifdef WF_TRACE_TEST_FIXTURE
 const char* source="fixture";
#else
 const char* source="native";
#endif
 auto& o=Row("meta");o<<",\"schema\":1,\"foodTrace\":2,\"source\":\""<<source<<"\",\"case\":\""<<c.id<<"\",\"seed\":"<<c.seed<<",\"globalSeed\":"<<c.global<<",\"level\":"<<c.level<<",\"limit\":"<<c.limit<<",\"petsMask\":"<<c.mask<<",\"inputCount\":"<<c.actions.size()<<",\"probeOrder\":\""<<order<<"\",\"compiler\":\""<<compiler<<"\"";CloseRow();s.out.flush();
 Status(path,"Armed: original engine trace in progress");return true;
}
}
#endif
