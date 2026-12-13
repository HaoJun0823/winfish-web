// SharedImageRef and original app-level map lifecycle, ASCII keys.
#include <map>
#include <string>
#include <vector>
#include <iostream>
#include <cassert>
#include <cctype>
using namespace std;
#define NULL_REF 0
namespace Sexy {
class Image{public:virtual ~Image()=default;};
class MemoryImage:public Image{};
int nextId=0;vector<int>destroyed;
class DDImage:public MemoryImage{public:int id;explicit DDImage(void*):id(++nextId){}~DDImage(){destroyed.push_back(id);}};
}
#include "SharedImage.h"
namespace Sexy{
struct AutoCrit{explicit AutoCrit(int&){}};
struct Display{int mCritSect=0;};
class SexyAppBase{
 public:
 Display display,*mDDInterface=&display;
 SharedImageMap mSharedImageMap;
 bool mCleanupSharedImages=false;
 int loads=0;
 DDImage*GetImage(const string&file,bool commit);
 SharedImageRef GetSharedImage(const string&,const string&,bool*);
 void CleanSharedImages();
};
SexyAppBase*gSexyAppBase=nullptr;
string StringToUpper(const string&);
}
using namespace Sexy;
#include "shared-original.inc"
DDImage* SexyAppBase::GetImage(const string&file,bool commit){assert(!commit);loads++;if(StringToUpper(file).find("MISSING")!=string::npos)return nullptr;return new DDImage(mDDInterface);}
int main(){
 int id,count;
 while(cin>>id>>count){
  SexyAppBase app;gSexyAppBase=&app;nextId=0;destroyed.clear();SharedImageRef slots[4];
  cout<<"{\"case\":"<<id<<",\"steps\":[";
  for(int j=0;j<count;j++){
   int op,slot,arg;string file,variant;cin>>op>>slot>>arg>>file>>variant;if(variant=="~")variant="";
   int isNew=-1;
   if(op==0){bool n=false;slots[slot]=app.GetSharedImage(file,variant,&n);isNew=int(n);}
   if(op==1){assert(slot!=arg);slots[slot]=slots[arg];}
   if(op==2)slots[slot].Release();
   if(op==3)app.CleanSharedImages();
   if(j)cout<<",";
   cout<<"{\"isNew\":"<<isNew<<",\"loads\":"<<app.loads<<",\"cleanup\":"<<int(app.mCleanupSharedImages)<<",\"slots\":[";
   for(int k=0;k<4;k++){if(k)cout<<",";auto p=slots[k].mSharedImage;cout<<(p&&p->mImage?p->mImage->id:0);}
   cout<<"],\"refs\":[";
   for(int k=0;k<4;k++){if(k)cout<<",";auto p=slots[k].mSharedImage;cout<<(p?p->mRefCount:0);}
   cout<<"],\"map\":[";
   bool comma=false;for(auto&[key,value]:app.mSharedImageMap){if(comma)cout<<",";comma=true;cout<<"[\""<<key.first<<"\",\""<<key.second<<"\","<<value.mRefCount<<","<<(value.mImage?value.mImage->id:0)<<"]";}
   cout<<"],\"destroyed\":[";
   for(size_t k=0;k<destroyed.size();k++){if(k)cout<<",";cout<<destroyed[k];}cout<<"]}";
  }
  cout<<"]}\n";
  for(auto&s:slots)s.Release();app.CleanSharedImages();assert(app.mSharedImageMap.empty());
 }
}
