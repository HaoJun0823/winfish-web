// SPDX-License-Identifier: AGPL-3.0-only
// Preserve original length limit, permit Unicode letters and visible
// punctuation. Reject controls, bidi formatting, unpaired surrogate units
// and noncharacters. No silent truncation or normalization of stored names.
export const NAME_LIMIT=15;
export function validDisplayName(value:unknown):value is string{
 return typeof value==='string'&&!!value.trim()&&Array.from(value).length<=NAME_LIMIT&&/^[\p{L}\p{M}\p{N}\p{P}\p{S}\p{Zs}]+$/u.test(value);
}
export function cleanDisplayName(value:string):string{
 const name=value.trim();return validDisplayName(name)?name:'';
}
