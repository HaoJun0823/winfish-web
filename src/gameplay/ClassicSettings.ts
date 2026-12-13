import {validClassicExtras} from './ClassicExtras.js';
import {validLocale,type Locale} from '../i18n/Localizer.js';
// SPDX-License-Identifier: AGPL-3.0-only
export interface ClassicSettings{musicVolume:number;sfxVolume:number;customCursors:boolean;pauseOnBlur:boolean;language?:Locale;classicExtras?:number;}
export const defaultClassicSettings=():ClassicSettings=>({musicVolume:1,sfxVolume:.85,customCursors:true,pauseOnBlur:true});
export function validateClassicSettings(value:unknown):ClassicSettings{
 const v=value as ClassicSettings;
 if(!v||![v.musicVolume,v.sfxVolume].every(n=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=1)||typeof v.customCursors!=='boolean'||typeof v.pauseOnBlur!=='boolean'||v.language!==undefined&&!validLocale(v.language)||v.classicExtras!==undefined&&!validClassicExtras(v.classicExtras))throw Error('Invalid classic settings');
 return {musicVolume:v.musicVolume,sfxVolume:v.sfxVolume,customCursors:v.customCursors,pauseOnBlur:v.pauseOnBlur,...(v.language!==undefined?{language:v.language}:{}),...(v.classicExtras?{classicExtras:v.classicExtras}:{})};
}
