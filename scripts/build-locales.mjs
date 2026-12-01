// SPDX-License-Identifier: AGPL-3.0-only
// The three flat JSON dictionaries are the authoring source. Bundle a generated
// module for synchronous browser/Node lookup and offline gameplay.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
const langs=['en','zh-CN','zh-TW'],catalogs=Object.fromEntries(langs.map(l=>[l,JSON.parse(readFileSync(new URL(`../locales/${l}.json`,import.meta.url),'utf8'))]));
const keys=Object.keys(catalogs.en).sort(),vars=s=>[...s.matchAll(/\{\d+\}/g)].map(m=>m[0]).sort().join(',');
for(const lang of langs){
 const table=catalogs[lang];if(JSON.stringify(Object.keys(table).sort())!==JSON.stringify(keys))throw Error('Locale key mismatch: '+lang);
 for(const k of keys)if(typeof table[k]!=='string'||!table[k]||vars(table[k])!==vars(catalogs.en[k]))throw Error(`Invalid locale value: ${lang}/${k}`);
}
mkdirSync(new URL('../src/i18n/',import.meta.url),{recursive:true});
writeFileSync(new URL('../src/i18n/catalogs.generated.ts',import.meta.url),'// Generated from locales/*.json; edit JSON, not this file.\nexport const catalogs: Record<string,Record<string,string>> = '+JSON.stringify(catalogs,null,2)+';\n');
console.log(`Locale catalogs: ${keys.length} keys x ${langs.length} languages`);

const pkg=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8'));
writeFileSync(new URL('../src/i18n/build-info.generated.ts',import.meta.url),`// Generated from package.json.\nexport const PROJECT_NAME='WinFish Web';\nexport const PROJECT_VERSION=${JSON.stringify(pkg.version)};\nexport const PROJECT_LICENSE='AGPL-3.0';\nexport const PROJECT_URL='https://github.com/HaoJun0823/winfish-web';\n`);
