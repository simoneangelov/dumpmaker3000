import {test} from 'node:test';
import assert from 'node:assert/strict';
import {placement,wholePixels,ratios,nativeOutputWidth,canvasWidth,MAX_PIXELS,cropNote} from './geometry.ts';
test('portrait cover crops width to square',()=>{assert.deepEqual(placement(1600,1200,1080,1080,'cover',0),{x:-180,y:0,w:1440,h:1080,clipY:0,clipH:1080})});
test('contain preserves a whole landscape photo',()=>{const p=placement(1600,900,1080,1440,'contain',0);assert.equal(p.w,1080);assert.equal(p.h,607.5);assert.equal(p.y,416.25)});
test('white bars clip only the inner frame',()=>{const p=placement(1200,1600,1080,1440,'cover',.125);assert.equal(p.clipY,180);assert.equal(p.clipH,1080);assert.equal(p.w,1080);assert.equal(p.h,1440)});
test('positioning moves crop to either edge',()=>{assert.ok(placement(1600,1200,1080,1080,'cover',0,0).x===0);assert.equal(placement(1600,1200,1080,1080,'cover',0,100).x,-360)});

test('maximum export avoids upscaling a landscape crop',()=>{assert.equal(nativeOutputWidth(1600,900,.75,'cover',0),675);assert.equal(nativeOutputWidth(1600,900,.75,'contain',0),1600);assert.equal(nativeOutputWidth(1200,1600,.75,'cover',0),1200)});
test('crop note explains which edges a post shape trims',()=>{assert.match(cropNote(4/3,'1.91:1','cover'),/4:3 landscape\. Wide posts are 1\.91:1, so Fill & crop trims the top and bottom/);assert.match(cropNote(4/3,'1:1','contain'),/bars above and below/);assert.match(cropNote(1,'1:1','cover'),/nothing is cropped/)});
test('a 4:3 landscape photo fits the Landscape shape exactly',()=>{assert.match(cropNote(4/3,'4:3','cover'),/Landscape posts are 4:3, so it fits exactly/)});
test('an edited 48MP phone photo exports at full size, and anything bigger is narrowed to fit',()=>{assert.equal(canvasWidth(6048,.75),6048);const w=canvasWidth(8064,.75);assert.ok(w<8064&&w*Math.round(w/.75)<=MAX_PIXELS)});
test('at full size, any border and crop keeps photo pixels whole and leaves no gap',()=>{
 for(const [w,h] of [[3024,4032],[4032,3024],[4284,5712],[3000,2001],[2999,4001]])for(const ratio of Object.values(ratios))for(const fit of ['cover','contain'] as const)for(const border of [0,.01,.07,.12,.25])for(const pos of [0,30,33,50,100]){
  const W=nativeOutputWidth(w,h,ratio,fit,border),H=Math.round(W/ratio),p=wholePixels(placement(w,h,W,H,fit,border,pos,pos),w,h),label=JSON.stringify({w,h,ratio,fit,border,pos,W,H,p});
  assert.ok(p.w===w&&p.h===h&&[p.x,p.y,p.clipY,p.clipH].every(Number.isInteger),label);
  if(fit==='contain')assert.ok(p.x>=0&&p.x+w<=W&&p.y>=p.clipY&&p.y+h<=p.clipY+p.clipH&&p.clipY>=0&&p.clipY+p.clipH<=H,label);
  else assert.ok(p.x<=0&&p.x+w>=W&&(border>0||p.y<=0&&p.y+h>=H),label);
 }
});
test('a scaled preview is left where it is',()=>{const p=placement(600,450,480,640,'cover',.12,37,50);assert.equal(wholePixels(p,600,450),p)});
