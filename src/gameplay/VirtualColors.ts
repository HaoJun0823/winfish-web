// SPDX-License-Identifier: AGPL-3.0-only
// RGB tables derived from WinFish Fish.cpp SetFishColors. Preserve its
// Oscar green-as-blue lookup as supplied, rather than silently correcting it.
import type {VirtualSpecies,VirtualColor} from './VirtualTank.js';
const GUPPY=[[8574975, 3634135], [16774465, 3302600], [9240570, 16713090], [11858060, 3635415], [13144415, 4619590], [16777050, 16752645], [16777215, 15435775], [4276545, 328965], [16729670, 5263440], [12796415, 16713090], [12829635, 16777215], [9868980, 2301670], [16094960, 7540710], [16777005, 14094085], [14146740, 7562455], [11859380, 2315650], [16759155, 14094085], [4606885, 16119285], [16119285, 330375], [16115330, 16059125], [16771845, 360965], [16723205, 16770565], [11852915, 1319700], [15119460, 4603075], [8891030, 8524820], [10873655, 9831895], [13776825, 16750305], [12816895, 16775860], [16121845, 5635990], [14155575, 7591685]];
const OSCAR=[[11196375, 5263440, 2982530], [2960685, 1657675, 3644315], [2302755, 2960685, 5263440], [16752800, 16729670, 16777215], [9885655, 1658960, 2661275], [2960685, 5262155, 16777215], [10191490, 10831430, 6245195], [13468290, 10179925, 11534335], [8897475, 16428975, 16448250], [14795715, 12169135, 9534845], [12478825, 7214100, 2960685], [2960685, 5263440, 16741235]];
export type FishPalette=[number,number]|[number,number,number];
export function nativeFishPalette(species:VirtualSpecies,index:number):FishPalette{
 const table=species==='oscar'?OSCAR:GUPPY;
 return [...table[((index%table.length)+table.length)%table.length]] as FishPalette;
}
function hueRGB(h:number){
 const hue=((h%255)+255)%255/255,s=200/255,l=128/255,c=(1-Math.abs(2*l-1))*s,x=c*(1-Math.abs(hue*6%2-1)),m=l-c/2;
 const [r,g,b]=hue<1/6?[c,x,0]:hue<2/6?[x,c,0]:hue<3/6?[0,c,x]:hue<4/6?[0,x,c]:hue<5/6?[x,0,c]:[c,0,x];
 return (Math.round((r+m)*255)<<16)|(Math.round((g+m)*255)<<8)|Math.round((b+m)*255);
}
// Fish::UpdateRainbow uses an advancing hue with two 60-step offsets.
export function renderedFishPalette(species:VirtualSpecies,color:VirtualColor,tint:number,phase:number,palette?:readonly number[]):[number,number,number]{
 if(color==='rainbow'){const h=Math.floor(phase)+(tint%255)+1;return [hueRGB(h),hueRGB(h+60),hueRGB(h+120)];}
 return [palette?.[0]??tint,palette?.[1]??0xffffff,palette?.[2]??(species==='oscar'?0xffffff:0)];
}
