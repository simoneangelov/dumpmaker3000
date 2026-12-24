import {test} from 'node:test';
import assert from 'node:assert/strict';
import {exifForEdit,insertExif} from './exif.ts';
/** A little-endian EXIF block: IFD0 (orientation 6, Exif pointer) → Exif IFD (width, 20-byte date) → thumbnail IFD. */
function tiff(){const b=new Uint8Array(120),v=new DataView(b.buffer);b.set([0x49,0x49,0x2a,0]);v.setUint32(4,8,true);const entry=(at:number,tag:number,type:number,n:number,value:number)=>{v.setUint16(at,tag,true);v.setUint16(at+2,type,true);v.setUint32(at+4,n,true);v.setUint32(at+8,value,true)};
 v.setUint16(8,2,true);entry(10,0x112,3,1,6);entry(22,0x8769,4,1,38);v.setUint32(34,90,true);
 v.setUint16(38,2,true);entry(40,0xa002,4,1,4032);entry(52,0x9003,2,20,68);b.set(new TextEncoder().encode('2026:12:24 10:00:00'),68);return b}
const segment=(marker:number,body:number[]|Uint8Array)=>[0xff,marker,(body.length+2)>>8,(body.length+2)&255,...body];
const EXIF=[0x45,0x78,0x69,0x66,0,0],SCAN=[0xff,0xda,0,2,1,2,3,0xff,0xd9];
const photo=new Uint8Array([0xff,0xd8,...segment(0xe1,[...EXIF,...tiff()]),...SCAN]);
test('an edited copy keeps the date but is upright, resized and has no old thumbnail',()=>{const out=exifForEdit(photo,1080,1440)!;const v=new DataView(out.buffer);assert.equal(v.getUint16(18,true),1);assert.equal(v.getUint32(48,true),1080);assert.equal(v.getUint32(34,true),0);assert.equal(out.length,88);assert.equal(new TextDecoder().decode(out.slice(68,87)),'2026:12:24 10:00:00')});
test('EXIF is found inside formats other than JPEG',()=>{assert.ok(exifForEdit(new Uint8Array([0,0,0,24,...new TextEncoder().encode('ftypheic Exif '),...EXIF,...tiff()]),1,1))});
test('a photo without EXIF, or with damaged EXIF, gives none',()=>{assert.equal(exifForEdit(new Uint8Array([0xff,0xd8,...SCAN]),1,1),undefined);assert.equal(exifForEdit(photo.slice(0,50),1,1),undefined)});
test('inserting replaces existing EXIF and leaves the rest of the JPEG alone',()=>{const jfif=segment(0xe0,[1,2]),icc=segment(0xe2,[3,4]);const t=tiff();const out=insertExif(new Uint8Array([0xff,0xd8,...jfif,...segment(0xe1,[...EXIF,9,9]),...icc,...SCAN]),t);assert.deepEqual([...out],[0xff,0xd8,...segment(0xe1,[...EXIF,...t]),...jfif,...icc,...SCAN])});
