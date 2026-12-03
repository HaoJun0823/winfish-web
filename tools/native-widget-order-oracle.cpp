// SPDX-License-Identifier: AGPL-3.0-only
// Locally authored equal-z std::list cursor oracle, not original game source.

#include <iostream>
#include <list>
#include <string>
#include <vector>
#include <set>
#include <functional>
#include <algorithm>
using S=std::string;using V=std::vector<S>;
struct Model{
 std::list<S> nodes;std::list<S>::iterator cursor;
 bool active=false,modified=false;
 Model(V v):nodes(v.begin(),v.end()){}
 void add(S id){if(std::find(nodes.begin(),nodes.end(),id)==nodes.end())nodes.push_back(id);}
 bool remove(S id){auto i=std::find(nodes.begin(),nodes.end(),id);if(i==nodes.end())return false;
 if(active&&i==cursor){cursor=std::next(i);modified=true;}nodes.erase(i);return true;}
 void front(S id){if(remove(id))add(id);}
 void behind(S id,S ref){if(id==ref||!remove(id))return;nodes.insert(std::find(nodes.begin(),nodes.end(),ref),id);}
 void frame(std::function<void(S)> act){
  std::set<S> stamped;V visited,updated;active=true;cursor=nodes.begin();
  while(cursor!=nodes.end()){modified=false;S id=*cursor;visited.push_back(id);
   if(stamped.insert(id).second){updated.push_back(id);act(id);}
   if(!modified)++cursor;
  }active=false;
  for(auto &v: {visited,updated,V(nodes.begin(),nodes.end())}){
   for(auto &id:v)std::cout<<id<<",";std::cout<<"\n";}
 }
};
int main(){
{Model m({"a","b","c"});bool fired=false;
m.frame([&](S id){if(!fired&&id=="a"){fired=true;m.add("d");}});m.frame([](S){});}
{Model m({"a","b","c"});bool fired=false;
m.frame([&](S id){if(!fired&&id=="b"){fired=true;m.add("d");m.behind("d","a");}});m.frame([](S){});}
{Model m({"a","b","c"});bool fired=false;
m.frame([&](S id){if(!fired&&id=="a"){fired=true;m.remove("a");m.add("d");}});m.frame([](S){});}
{Model m({"a","b","c"});bool fired=false;
m.frame([&](S id){if(!fired&&id=="a"){fired=true;m.front("a");}});m.frame([](S){});}
{Model m({"a","b","c"});bool fired=false;
m.frame([&](S id){if(!fired&&id=="b"){fired=true;m.behind("c","a");}});m.frame([](S){});}
{Model m({"a","b"});bool fired=false;
m.frame([&](S id){if(!fired&&id=="b"){fired=true;m.remove("b");m.add("d");}});m.frame([](S){});}
{Model m({"board","overlay1","guppy","oscar","ultra","breederA","breederB","pet","coin","overlay2"});bool fired=false;
m.frame([&](S id){if(!fired&&id=="breederA"){fired=true;m.add("baby");m.front("overlay1");m.front("guppy");m.front("baby");m.front("oscar");m.front("ultra");m.front("breederA");m.front("breederB");m.front("pet");m.front("coin");m.front("overlay2");}});m.frame([](S){});}
{Model m({"board","overlay1","guppy","oscar","ultra","breederA","unmoved","breederB","pet","coin","overlay2"});bool fired=false;
m.frame([&](S id){if(!fired&&id=="breederA"){fired=true;m.add("baby");m.front("overlay1");m.front("guppy");m.front("baby");m.front("oscar");m.front("ultra");m.front("breederA");m.front("breederB");m.front("pet");m.front("coin");m.front("overlay2");}});m.frame([](S){});}
}
