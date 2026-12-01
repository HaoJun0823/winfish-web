// SPDX-License-Identifier: AGPL-3.0-only
// WinFishApp.cpp: Init (title mask), LoadingThreadProc (six aquarium masks),
// LoadMaskImage (background RGB + loaded mask alpha).
import type {ResourceManager} from 'poplib-web';
export async function prepareTitleMask(res:ResourceManager):Promise<void>{
  await res.ReplaceImageWithBackgroundMask('IMAGE_TITLEPAGEMASK','IMAGE_TITLEPAGE',384,388);
}
export async function prepareTankMasks(res:ResourceManager):Promise<void>{
  for(let i=1;i<=6;i++){
    // Small test manifests can omit aquarium resources entirely.
    if(res.GetImage('IMAGE_TANKMASK'+i))
      await res.ReplaceImageWithBackgroundMask('IMAGE_TANKMASK'+i,'IMAGE_AQUARIUM'+i,0,365);
  }
}
