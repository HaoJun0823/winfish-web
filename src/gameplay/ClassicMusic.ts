// SPDX-License-Identifier: AGPL-3.0-only
import type {MusicCue,OpenmptMusicCue} from 'poplib-web';
const entries={
 tank1:['insaniq2',0,2],tank2:['insaniq2',12,13],tank3:['insaniq2',25,26],tank4:['insaniq2',37,37],
 menu:['insaniq2',45,45],hatch:['insaniq2',49,45],story:['insaniq2',50,50],bonus:['insaniq2',58,63],
 warning:['alien',0,0],battle:['alien',1,6],'battle-resume':['alien',3,6],lullaby:['lullaby',0,1],
} as const;
export type ClassicMusicName=keyof typeof entries;
export const CLASSIC_MUSIC_NAMES=Object.keys(entries) as ClassicMusicName[];
export function classicMusicCue(name:ClassicMusicName):MusicCue{
 const [file,start,loop]=entries[name];
 return {intro:`music/web/${file}-${start}.wav`,loop:`music/web/${file}-${loop}.wav`};
}
/** Same cue table expressed for the browser-side MO3 decoder (no WAV files). */
export function openmptMusicCue(name:ClassicMusicName):OpenmptMusicCue{
 const [file,start,loop]=entries[name];
 return {file:`music/${file}.mo3`,start,loop};
}
export function boardMusic(tank:number,warning:boolean,battle:boolean,virtual=false):ClassicMusicName|null{
 if(battle)return 'battle';
 if(warning)return 'warning';
 if(virtual||tank===5)return null;
 return (`tank${tank}`) as ClassicMusicName;
}
