import {test} from 'node:test';
import assert from 'node:assert/strict';
import {darkOverrides,darkColor} from './darkTheme.ts';
test('light surfaces turn dark and dark text turns light',()=>{assert.ok(parseInt(darkColor('#f8f9fb').slice(1,3),16)<60);assert.ok(parseInt(darkColor('#282932').slice(1,3),16)>200)});
test('overrides are scoped, keep shadows dark and skip kept selectors',()=>{const out=darkOverrides("@import url('x?a;b');.a{color:#222;box-shadow:0 2px 4px #0003;padding:3px}.sunset{background:#fff}@media(max-width:5px){.b,.c:not(.d,.e){background:white}}",['.sunset']);
 assert.match(out,/^:root\[data-theme=dark\] \.a\{color:#[0-9a-f]{6};box-shadow:0 2px 4px #0003\}/);assert.ok(!out.includes('padding')&&!out.includes('sunset')&&!out.includes('import'));
 assert.ok(out.includes('@media(max-width:5px){:root[data-theme=dark] .b,:root[data-theme=dark] .c:not(.d,.e){background:#'))});
test('keyword values are repeated so they still win',()=>{assert.equal(darkOverrides('.x{background:none;border:0}'),':root[data-theme=dark] .x{background:none;border:0}')});
