// SPDX-License-Identifier: AGPL-3.0-only
// Independent C++ projection of public Fish::Init, FishTypePet ctor and
// the already scoped Board startup sequence. NOT original game code.
#include <algorithm>
#include <cstdint>
#include <iostream>
#include <random>
#include <vector>

struct Stream {
    std::mt19937 mt;
    unsigned count=0;
    explicit Stream(std::uint32_t s):mt(s?s:4357u){}
    std::uint32_t next(){++count;return mt()&0x7fffffffu;}
    int pick(int n){return static_cast<int>(next()%n);}
};
struct Init {int prev,vx10,speed10,state;};
Init fishPet(Stream& global,int id) {
    const bool left=global.pick(2)!=0;
    const int speeds[]={20,18,16};
    int speed=speeds[global.pick(3)];
    global.pick(200);global.pick(3);
    const int state=global.pick(10);global.pick(200);
    if(id==4)speed=30;
    if(id==16)speed=5;
    return {left?-1:1,left?-1:0,speed,state};
}
void pair(Stream& s,int xr,int xo,int yr,int yo,bool rtl,int& x,int& y){
    if(rtl){y=s.pick(yr)+yo;x=s.pick(xr)+xo;}
    else{x=s.pick(xr)+xo;y=s.pick(yr)+yo;}
}
void fields(const Init& p){std::cout<<" "<<p.prev<<" "<<p.vx10<<" "<<p.speed10<<" "<<p.state;}
int main(){
    int serial,rtl,n;
    std::uint32_t seed,global;
    while(std::cin>>serial>>seed>>global>>rtl>>n){
        if((rtl!=0&&rtl!=1)||n< -1||n>4)return 2;
        Stream s(seed),g(global);
        std::cout<<serial;
        if(n==-1){
            // Constructor-only Nostradamus, after its six base draws.
            fields(fishPet(g,21));std::cout<<" "<<s.pick(300)+300;
        }else{
            std::vector<int> pets(n);
            for(auto& id:pets)if(!(std::cin>>id))return 2;
            std::sort(pets.begin(),pets.end());
            if(std::adjacent_find(pets.begin(),pets.end())!=pets.end())return 2;
            for(int i=0;i<3;i++)std::cout<<" "<<s.pick(640);
            int bubbles=s.pick(4)+3;std::cout<<" "<<bubbles;
            for(int i=0;i<bubbles;i++){
                int x,y;pair(s,22,150,6,400,rtl,x,y);
                int type=g.pick(4);if(type==3)type=g.pick(4);
                // Bubble constructor consumes these global coordinates even
                // when the Board supplies its explicit seed-stream pair.
                g.pick(6);g.pick(22);int speed=g.pick(6);
                std::cout<<" "<<type<<" "<<x<<" "<<y<<" "<<speed;
            }
            std::cout<<" "<<n;
            for(int id:pets){
                if(id!=3&&id!=4&&id!=13&&id!=16&&id!=17&&id!=20)return 2;
                int x=s.pick(265)+105,y=s.pick(520)+20;
                auto p=fishPet(g,id);
                std::cout<<" "<<id<<" "<<x<<" "<<y;fields(p);
                std::cout<<" "<<s.pick(5)+410;
            }
            int x,y;pair(s,520,20,265,105,rtl,x,y);
            std::cout<<" "<<x<<" "<<y;
        }
        std::cout<<" "<<s.count<<" "<<g.count<<" "<<s.next()<<" "<<g.next()<<"\n";
    }
    return std::cin.eof()?0:2;
}
