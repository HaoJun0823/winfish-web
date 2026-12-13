// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {DirectoryAssetSource,ImageLoader,Image} from 'poplib-web';
const dir=process.argv[2],cases=JSON.parse(readFileSync(join(dir,'cases.json'),'utf8'));
const files=readdirSync(join(dir,'assets'),{recursive:true,withFileTypes:true}).filter(f=>f.isFile()).map(f=>{
 const path=join(f.parentPath,f.name),relative=path.slice(join(dir,'assets').length+1);
 return [new File([readFileSync(path)],f.name),'root/'+relative];
});
const source=new DirectoryAssetSource(files.map(f=>f[0]),new Map(files),'native-straight');
const loader=new ImageLoader(source,p=>new Image(p.width,p.height,p),undefined,true);
let offset=0;const payload=[];
for(const [id,c] of cases.entries()){
 let p;
 p=await loader.resolvePixels(c.path,c).catch(e=>{if(/^(Image not found:|Missing image or |AlphaImage size mismatch|GridAlphaImage size mismatch)/.test(e.message))return null;throw e;});
 const row={case:id,found:!!p};
 if(p){Object.assign(row,{width:p.width,height:p.height,offset,end:offset+p.data.length});payload.push(Buffer.from(p.data));offset+=p.data.length;}
 console.log(JSON.stringify(row));
}
writeFileSync(process.argv[3],Buffer.concat(payload));
