// SPDX-License-Identifier: AGPL-3.0-only
// Independent transcription of the conditional launch arithmetic in
// public WinFish Food.cpp. Not compiled original WinFish code.
// Input explicitly specifies mode and starting numeric state.
#include <cstdint>
#include <cstring>
#include <iomanip>
#include <iostream>
static std::uint64_t bits(double value){
    std::uint64_t b; std::memcpy(&b,&value,sizeof b);return b;
}
int main(){
    int id,count;std::int32_t mode;double x,y,vx,vy;
    while(std::cin>>id>>mode>>count>>x>>y>>vx>>vy){
        if(count<1||count>120)return 2;
        for(int t=1;t<=count;++t){
            if(mode){
                if(vy<0.){vy=vy+.5;y=y+vy;}
                if(mode==2){
                    if(vx>0.){vx=vx-.05;x=x+vx;}
                }else if(mode==1&&vx<0.){vx=vx+.05;x=x+vx;}
                if(x>550.)x=550.;
                if(x<20.)x=20.;
            }
            std::cout<<std::dec<<id<<" "<<t<<" "<<std::hex
                     <<bits(x)<<" "<<bits(y)<<" "<<bits(vx)<<" "<<bits(vy)<<"\n";
        }
    }
    return std::cin.eof()?0:1;
}
