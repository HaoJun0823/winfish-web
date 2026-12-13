#!/usr/bin/env python3
"""Prepare an isolated original WinFish source copy for real engine tracing.
No build, no downloads, no asset copying from external sources.
Reject any mismatched source before creating the copy."""
import argparse,hashlib,json,pathlib,shutil
P=pathlib.Path
PINS={'source/SexyAppFramework/MTRand.h': '5ddd8f5fed7093ef024f8bfb0c1881aaf2518e0eced830071b3e420f5d4c4206', 'source/SexyAppFramework/MTRand.cpp': '697adb99d0c9dffb1043428075532af415fc300108473845b8c231a01ed08bf0', 'source/SexyAppFramework/Common.cpp': 'bc66e681830c8fb9e8db6330f801a5c4063c98bb8328d321225add56cf15408e', 'source/SexyAppFramework/WidgetManager.cpp': 'b289748110548875bf9562d1a743c216d886e0f0655052bdf960692fec4131b4', 'source/SexyAppFramework/WidgetContainer.cpp': 'e8fb85b5bc3c9fa87a74f94809ff113c6b71f647f719d228574c073ec1b297d5', 'source/WinFish/WinFishApp.cpp': '82021d1712dede5199b3724ce487157380361f5de47223c99a3c1d89114781b0', 'source/WinFish/Board.cpp': '0db028deccf44f4f8b8c43265375cf0c7a10394d3915c06cc628a258397aef9c', 'source/WinFish/Breeder.cpp': '0efe1b7dfd276286dc88c283fd79938351f4b003639810eecef8cab3e8f737be', 'source/WinFish/Food.cpp': '713caeb88e24d70bfec5a0a342a204093f717578ea6c2e1aa9507d0b917ec11e', 'source/WinFish/Fish.cpp': 'dc445c662a7c8b8b42dbf37735e392764f9c441c51789a54b48db1e1e964f6fa', 'source/WinFish/FishTypePet.cpp': 'febd8b4a18f909cfff3917e2676884a282acec3af50228fa1ef0fcf13635471f', 'source/WinFish/BubbleMgr.cpp': '991e9ab30716908204591f5b8dc2353479a2ebcc42c642c43a269b86f2994366', 'source/WinFish/GameObject.cpp': '22cacd4f745354409842312e135d28e99cbab029fb1e1b74bc25e84fff1aeeff', 'source/WinFish/Board.h': '77ab537aebe5e0a20d4fe1a82b1bee80deb2659fca438a28de46a83a9553c683', 'source/WinFish/Fish.h': 'e7d1bc75385491425fb5bfe0659f16e767aaa5b247fe26eb337379e2e10df557', 'source/WinFish/Breeder.h': 'b62fb9516a7a218ec49e7ce65c54fb532088f576174413d1cd7171fe8480c444', 'source/WinFish/Food.h': 'e043fc4b2ef51b27317324aa234884c1efafccd1b34edb2ed8d12a9bfb851632', 'source/WinFish/FishTypePet.h': '1301446cd179b1d87ea8404124f08b4ed270266b331349790edc2e3fe25ae637', 'source/WinFish/GameObject.h': 'b2ae871229fb77a0f6880c07f14a09465cdab68c92634da368b7ab089bdce0de', 'source/WinFish/BubbleMgr.h': '9562c778d85fb73917d79ee0362743c6b787e3878b71dd319a3a45a666c2c2d0', 'source/WinFish/ProfileMgr.h': '475a0fd3fb0753dcd9808926cbb59318438e9c48bf6b68d116e40b86c19ca1e8', 'source/WinFish/WinFishApp.h': '6c2035749441a7077e225d44e7b87b39ebd8dc0b13dc7d17beda9b38c79d8440', 'source/SexyAppFramework/WidgetManager.h': '3704711d9e33d507cbe3334aebab9fd8571a7dee1536c5168d706e71cdf12f25', 'source/SexyAppFramework/WidgetContainer.h': 'bb039e04887dff79eda2962ed8ca8d7b63d236c9fc147d3f6bf27fdb94e5144a', 'source/SexyAppFramework/Widget.cpp': 'a40b95112ecc5cb7a39ec911628cb86e8066e61c63b7a30e9866bd004157bae8'}
HERE=P(__file__).resolve().parent
def norm(b):return b.replace(b'\r\n',b'\n')
def sha(b):return hashlib.sha256(b).hexdigest()

def patch_food_observations(replace,board,breeder,food):
 replace(board,'\tWFTrace::Event("add",theObject,nullptr,theObject->mType);','\tWFTrace::Event("add",theObject,nullptr,theObject->mType);\n\tif (theObject->mType == TYPE_FOOD) WFTrace::FoodState("attached",static_cast<Food*>(theObject));')
 replace(breeder,'\tWFTrace::Event("breeder-meal",this,theFood);','\tWFTrace::BreederMeal(this,theFood);\n\tWFTrace::Event("breeder-meal",this,theFood);')
 replace(food,'\tWFTrace::Event("food-remove",this);','\tWFTrace::FoodState("remove",this);\n\tWFTrace::Event("food-remove",this);')
 # These anchors deliberately avoid reading m0x18c at construction,
 # configuration, publication or removal. Observe the existing reads.
 replace(food,'\tmCantEatTimer = 20;\n}', '\tmCantEatTimer = 20;\n\tWFTrace::FoodState("constructed",this);\n}')
 replace(food,'\tUpdateCounters();\n\tif (mCantEatTimer != 0)', '\tWFTrace::FoodState("before-update",this);\n\tUpdateCounters();\n\tif (mCantEatTimer != 0)')
 replace(food,'\t\tif(m0x180 != 0)\n\t\t\treturn;', '\t\tif(m0x180 != 0)\n\t\t{\n\t\t\tWFTrace::FoodState("fade-return",this);\n\t\t\treturn;\n\t\t}')
 replace(food,'\tif (m0x18c != 0)', '\tif (WFTrace::FoodMode("food-update",this,m0x18c) != 0)')
 replace(food,'\t\tif (m0x18c == 2)', '\t\tif (WFTrace::FoodMode("food-update-two",this,m0x18c) == 2)')
 replace(food,'\t\telse if (m0x18c == 1 && mVX < 0.0)', '\t\telse if (WFTrace::FoodMode("food-update-one",this,m0x18c) == 1 && mVX < 0.0)')
 replace(food,'\tMove(mXD, mYD);\n}\n\nvoid Sexy::Food::Draw', '\tMove(mXD, mYD);\n\tWFTrace::FoodState("published",this);\n}\n\nvoid Sexy::Food::Draw')
 replace(board,'\t\t\tif (mFoodList->at(i)->m0x18c == 0 && mFoodList->at(i)->mExoticFoodType != 0)', '\t\t\tFood* wfTraceFood = mFoodList->at(i);\n\t\t\tif (WFTrace::FoodMode("board-limit",wfTraceFood,wfTraceFood->m0x18c) == 0 && wfTraceFood->mExoticFoodType != 0)')
 replace(board,'\t\taFood->mCantEatTimer = theFoodCantEatTimer;\n\n\tAddGameObject(aFood);', '\t\taFood->mCantEatTimer = theFoodCantEatTimer;\n\n\tWFTrace::FoodState("configured",aFood);\n\tAddGameObject(aFood);')


def preflight(source):
 source=source.resolve();files={}
 for rel,pin in PINS.items():
  try:
   b=(source/rel).read_bytes();actual=sha(norm(b))
   files[rel]={'status':'matched' if actual==pin else 'mismatch','expected':pin,'normalizedSha256':actual,'rawSha256':sha(b)}
  except OSError as e:
   files[rel]={'status':'missing' if isinstance(e,FileNotFoundError) else 'unreadable','expected':pin,'error':str(e)}
 matched=sum(v['status']=='matched' for v in files.values())
 return {'status':'passed' if matched==len(PINS) else 'blocked','required':len(PINS),'matched':matched,'files':files}

def prepare(source,dest):
 source=source.resolve();dest=dest.resolve()
 if dest.exists() or source==dest or source in dest.parents:raise ValueError('Output must be a new directory outside input')
 report=preflight(source)
 if report['status']!='passed':raise ValueError('Pinned native source preflight failed: '+json.dumps(report,ensure_ascii=False))
 hashes={rel:{k:v[k] for k in ('normalizedSha256','rawSha256')} for rel,v in report['files'].items()}
 originals={rel:(source/rel).read_bytes() for rel in PINS}
 if any(sha(b)!=hashes[rel]['rawSha256'] for rel,b in originals.items()):raise ValueError('Pinned source changed after preflight')
 # Read and validate every replacement before writing any files.
 pending={}
 def replace(rel,old,new):
  s=pending.get(rel,norm(originals[rel]).decode('utf-8-sig'))
  if s.count(old)!=1:raise ValueError('Expected unique anchor: '+rel+' '+old[:100])
  pending[rel]=s.replace(old,new,1)
 def include(rel,header):
  s=pending.get(rel,norm(originals[rel]).decode('utf-8-sig'))
  pending[rel]=header+'\n'+s
 mt='source/SexyAppFramework/MTRand.h'
 replace(mt,'\tstd::string Serialize();','\tstd::string Serialize();\n\t// Diagnostic read-only MT state, including cursor (Serialize omits it).\n\tint TraceCursor() const { return mti; }\n\tunsigned long TraceHash() const;')
 replace(mt,'struct MTAutoDisallowRand','MTRand& TraceGlobalRandom();\n\nstruct MTAutoDisallowRand')
 mtc='source/SexyAppFramework/MTRand.cpp'
 include(mtc,'#include "NativeBoardTrace.h"')
 replace(mtc,'unsigned long MTRand::NextNoAssert()\n{','unsigned long MTRand::NextNoAssert()\n{\n    const int wfTraceBefore = mti;')
 replace(mtc,'    return y; \n}', '    WFTrace::Draw(this, wfTraceBefore, mti, y);\n    return y; \n}')
 pending[mtc]+='\nunsigned long MTRand::TraceHash() const { return WFTrace::WordHash(mt, MTRAND_N); }\n'
 common='source/SexyAppFramework/Common.cpp'
 replace(common,'static Sexy::MTRand gMTRand;','static Sexy::MTRand gMTRand;\nSexy::MTRand& Sexy::TraceGlobalRandom() { return gMTRand; }')
 wm='source/SexyAppFramework/WidgetManager.cpp'
 include(wm,'#include "NativeBoardTrace.h"')
 replace(wm,'bool WidgetManager::UpdateFrame()\n{','bool WidgetManager::UpdateFrame()\n{\n\tWFTrace::BeforeFrame();')
 replace(wm,'\tUpdateAll(&aModalFlags);\n\n\treturn mDirty;', '\tUpdateAll(&aModalFlags);\n\tWFTrace::AfterFrame();\n\n\treturn mDirty;')
 replace(wm,'\t\taWidget->mIsDown = true;\n\t\taWidget->MouseDown(aWidgetX, aWidgetY, theClickCount);','\t\taWidget->mIsDown = true;\n\t\tWFTrace::Hit(aWidget,aWidgetX,aWidgetY);\n\t\tWFTrace::OwnerScope wfTraceOwner(aWidget,false);\n\t\taWidget->MouseDown(aWidgetX, aWidgetY, theClickCount);')
 replace(wm,'bool WidgetManager::MouseDown(int x, int y, int theClickCount) \n{','bool WidgetManager::MouseDown(int x, int y, int theClickCount) \n{\n\tWFTrace::InputCall("WidgetManager::MouseDown",this,x,y,theClickCount);')
 wc='source/SexyAppFramework/WidgetContainer.cpp'
 include(wc,'#include "NativeBoardTrace.h"')
 replace(wc,'\t\t\tmLastWMUpdateCount = mWidgetManager->mUpdateCnt;\n\t\t\tUpdate();','\t\t\tmLastWMUpdateCount = mWidgetManager->mUpdateCnt;\n\t\t\tWFTrace::OwnerScope wfTraceOwner(this,true);\n\t\t\tUpdate();')
 app='source/WinFish/WinFishApp.cpp'
 replace(app,'#include <ctime>','#include <ctime>\n#include "NativeBoardReplay.inc"')
 replace(app,'void Sexy::WinFishApp::RemoveBoard()\n{','void Sexy::WinFishApp::RemoveBoard()\n{\n\tTraceRemoving(this);')
 replace(app,'\tCreateBoard();\n\tmBoard->InitLevel();','\tTraceRequest();\n\tCreateBoard();\n\tmBoard->InitLevel();\n\tTraceInit();')
 replace(app,'\tmBoard->StartGame();\n\tStartGameMusic();','\tmBoard->StartGame();\n\tTraceStarted();\n\tStartGameMusic();\n\tTraceReady();')
 replace(app,'\tmBoard = new Board(this);','\tTracePrepare(this);\n\tmBoard = new Board(this);')
 replace(app,'\tmCurrentProfile->m0x4c++;\n}', '\tmCurrentProfile->m0x4c++;\n\tTraceCreated(this);\n}')
 board='source/WinFish/Board.cpp'
 include(board,'#include <SexyAppFramework/NativeBoardTrace.h>')
 replace(board,'void Board::AddGameObject(GameObject* theObject)\n{','void Board::AddGameObject(GameObject* theObject)\n{\n\tWFTrace::Event("add",theObject,nullptr,theObject->mType);')
 replace(board,'bool Board::RemoveGameObjectFromLists(GameObject* theObject, bool aFlag)\n{','bool Board::RemoveGameObjectFromLists(GameObject* theObject, bool aFlag)\n{\n\tWFTrace::Event("remove-list-call",theObject,nullptr,theObject->mType);')
 replace(board,'void Board::SortGameObjects()\n{','void Board::SortGameObjects()\n{\n\tWFTrace::Event("sort",this);')
 breeder='source/WinFish/Breeder.cpp'
 include(breeder,'#include <SexyAppFramework/NativeBoardTrace.h>')
 replace(breeder,'void Sexy::Breeder::OnFoodAte(Food* theFood)\n{','void Sexy::Breeder::OnFoodAte(Food* theFood)\n{\n\tWFTrace::Event("breeder-meal",this,theFood);')
 food='source/WinFish/Food.cpp'
 include(food,'#include <SexyAppFramework/NativeBoardTrace.h>')
 replace(food,'void Sexy::Food::Remove()\n{','void Sexy::Food::Remove()\n{\n\tWFTrace::Event("food-remove",this);')
 patch_food_observations(replace,board,breeder,food)

 # Exact input routing, before original callbacks execute.
 for rel,signature,name in [
  (board,'void Board::MouseDown(int x, int y, int theClickCount)','Board::MouseDown'),
  (breeder,'void Sexy::Breeder::MouseDown(int x, int y, int theClickCount)','Breeder::MouseDown'),
  ('source/WinFish/Fish.cpp','void Sexy::Fish::MouseDown(int x, int y, int theClickCount)','Fish::MouseDown'),
  ('source/WinFish/FishTypePet.cpp','void Sexy::FishTypePet::MouseDown(int x, int y, int theClickCount)','FishTypePet::MouseDown')]:
  if rel not in pending:include(rel,'#include <SexyAppFramework/NativeBoardTrace.h>')
  replace(rel,signature+'\n{',signature+'\n{\n\tWFTrace::InputCall("'+name+'",this,x,y,theClickCount);')
 signature='void Sexy::Board::DropFood(int theX, int theY, int unk1, bool unk2, int theFoodCantEatTimer, int theFoodTypeOverride)'
 replace(board,signature+'\n{',signature+'\n{\n\tWFTrace::FoodRequest(theX,theY,unk1,unk2,theFoodCantEatTimer,theFoodTypeOverride);')
 # Only copy the original source tree, project and legal/readme files.
 # No user profiles, saves, assets, build outputs, or .git are copied.
 dest.mkdir(parents=True)
 shutil.copytree(source/'source',dest/'source',ignore=shutil.ignore_patterns('.git','.vs','Debug','Release','*.obj','*.pdb','*.exe','*.dll'))
 for f in source.iterdir():
  if f.is_file() and (f.suffix.lower() in ['.sln','.md','.txt'] or f.name in ['.gitignore','.gitattributes']):shutil.copy2(f,dest/f.name)
 for rel,b in originals.items():
  if (dest/rel).read_bytes()!=b:raise ValueError('Pinned source changed during copy: '+rel)
 for rel,s in pending.items():
  original=originals[rel];newline='\r\n' if b'\r\n' in original else '\n'
  encoding='utf-8-sig' if original.startswith(b'\xef\xbb\xbf') else 'utf-8'
  data=s.replace('\n',newline).encode(encoding)
  (dest/rel).write_bytes(data);hashes[rel]['patchedRawSha256']=sha(data)
 for a,b in [('NativeBoardTrace.h','source/SexyAppFramework/NativeBoardTrace.h'),('NativeBoardReplay.inc','source/WinFish/NativeBoardReplay.inc')]:
  shutil.copyfile(HERE/a,dest/b);hashes[b]={'addedRawSha256':sha((dest/b).read_bytes())}
 (dest/'native-trace-source-manifest.json').write_text(json.dumps(hashes,indent=2),encoding='utf-8')
 print('Prepared source-only copy:',dest)
 return hashes
if __name__=='__main__':
 ap=argparse.ArgumentParser();ap.add_argument('--source',required=True,type=P)
 ap.add_argument('--out',type=P);ap.add_argument('--check-only',action='store_true');args=ap.parse_args()
 if args.check_only:
  if args.out:ap.error('--check-only does not create an output tree; redirect stdout for a report')
  report=preflight(args.source);print(json.dumps(report,indent=2));raise SystemExit(0 if report['status']=='passed' else 2)
 if not args.out:ap.error('--out is required for preparation')
 prepare(args.source,args.out)
