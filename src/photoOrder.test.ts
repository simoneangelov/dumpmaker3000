import {test} from 'node:test';
import assert from 'node:assert/strict';
import {orderPhotos,photoTime} from './photoOrder.ts';
test('date order uses capture date ahead of file or import date without mutating picker order',()=>{
 const photos=[{id:'new',captured:'2025-05-02T12:00',modified:1,added:1},{id:'old',captured:'2024-01-01T12:00',modified:2,added:2}];
 assert.deepEqual(orderPhotos(photos,'oldest').map(p=>p.id),['old','new']);
 assert.deepEqual(orderPhotos(photos,'newest').map(p=>p.id),['new','old']);
 assert.deepEqual(orderPhotos(photos,'selection').map(p=>p.id),['new','old']);
 assert.deepEqual(photos.map(p=>p.id),['new','old']);
});
test('missing dates fall back to file date then import date and equal dates stay stable',()=>{
 assert.equal(photoTime({captured:'invalid',modified:10,added:100}),10);
 assert.equal(photoTime({added:100}),100);
 const photos=[{id:'a',added:10},{id:'b',added:10}];
 assert.deepEqual(orderPhotos(photos,'oldest').map(p=>p.id),['a','b']);
});
