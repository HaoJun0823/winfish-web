// SPDX-License-Identifier: AGPL-3.0-only
import {nativeOrderCases,runOrderCase,NativeFlatOrder,SnapshotFlatOrder} from './native-widget-order.mjs';
console.log(JSON.stringify({schema:1,scope:'equal-z flat sibling fixture, not native executable',cases:nativeOrderCases.map(spec=>({spec,native:runOrderCase(spec,NativeFlatOrder),snapshot:runOrderCase(spec,SnapshotFlatOrder)}))},null,2));
