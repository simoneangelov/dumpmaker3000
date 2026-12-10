import {test} from 'node:test';
import assert from 'node:assert/strict';
import {shuffleUnlocked,applyOrder,reorderSlides,similar,cleanReferences} from './model.ts';
const slides=Array.from({length:5},(_,i)=>({id:String(i),photoId:String(i),fit:'cover' as const,border:0,color:'#ffffff',x:50,y:50,locked:i===1||i===4}));
test('shuffle keeps arbitrary locked slots and every photo',()=>{const s=shuffleUnlocked(slides,()=>0);assert.equal(s[1].id,'1');assert.equal(s[4].id,'4');assert.deepEqual(new Set(s.map(x=>x.id)),new Set(slides.map(x=>x.id)));assert.notDeepEqual(s,slides)});
test('suggested order validates uniqueness, bounds and locks',()=>{assert.throws(()=>applyOrder(slides,'1 2 3 3 5'));assert.throws(()=>applyOrder(slides,'1 3 2 4 5'));assert.deepEqual(applyOrder(slides,'4,2,3,1,5').map(s=>s.id),['3','1','2','0','4'])});
test('manual reorder cannot shift a locked slot',()=>{assert.equal(reorderSlides(slides,'0',3),slides);assert.equal(reorderSlides(slides,'1',0),slides)});
test('stack heuristic rejects unlike colors despite same hash',()=>{const p={id:'1',name:'a',blob:new Blob(),thumb:new Blob(),width:1200,height:1600,added:0,hash:'0'.repeat(64),mean:[20,30,40]};assert.equal(similar(p,{...p,id:'2',mean:[23,35,45]}),true);assert.equal(similar(p,{...p,id:'2',mean:[150,150,150]}),false)});
test('delete removes dangling bench and version references',()=>{const lib={photos:[],dumps:[{id:'d',name:'d',caption:'',shape:'3:4' as const,created:0,slides,bench:['0','2'],versions:[{id:'v',name:'v',slides,shape:'3:4' as const}]}]};const result=cleanReferences(lib,['0']);assert.equal(result.dumps[0].slides.length,4);assert.deepEqual(result.dumps[0].bench,['2']);assert.equal(result.dumps[0].versions![0].slides.length,4)});
