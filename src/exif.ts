// Carries the original photo's EXIF block (capture date, location, camera) over to an edited JPEG.
// Canvas exports have none, so without this an edited photo loses when and where it was taken.
const TYPE_BYTES=[0,1,1,2,4,8,1,1,2,4,8,4,8];
const MAX_TIFF=65535-8; // A JPEG segment holds 65,535 bytes, including its length field and "Exif\0\0".
const EXIF_IFD=0x8769,GPS_IFD=0x8825,INTEROP_IFD=0xa005;
const ascii=(b:Uint8Array,at:number,s:string)=>{for(let i=0;i<s.length;i++)if(b[at+i]!==s.charCodeAt(i))return false;return true};
const isTiff=(b:Uint8Array,at:number)=>ascii(b,at,'MM\0*')||ascii(b,at,'II*\0');

/** Visits every JPEG segment before the image data. Return true from `visit` to stop. */
function jpegSegments(b:Uint8Array,visit:(marker:number,start:number,end:number)=>boolean|void){
 let at=2;while(at+4<=b.length&&b[at]===0xff){const marker=b[at+1];if(marker===0xff){at++;continue}if(marker===0xda||marker===0xd9)break;const end=at+2+(b[at+2]<<8|b[at+3]);if(end>b.length||visit(marker,at,end))break;at=end}
 return at;
}
const isJpeg=(b:Uint8Array)=>b[0]===0xff&&b[1]===0xd8;
const isExifSegment=(b:Uint8Array,marker:number,start:number)=>marker===0xe1&&ascii(b,start+4,'Exif\0\0');

/** The raw TIFF data inside a photo's EXIF block. JPEG is read by segment; HEIC, WebP and others are searched. */
function findTiff(b:Uint8Array):Uint8Array|undefined{
 let found:Uint8Array|undefined;
 if(isJpeg(b)){jpegSegments(b,(m,start,end)=>{if(isExifSegment(b,m,start)&&isTiff(b,start+10)){found=b.subarray(start+10,end);return true}});return found}
 for(let i=b.indexOf(0x45);i>=0&&i<b.length-14;i=b.indexOf(0x45,i+1)){
  if(ascii(b,i,'Exif\0\0')&&isTiff(b,i+6))return b.subarray(i+6);
  if(ascii(b,i,'EXIF')&&isTiff(b,i+8))return b.subarray(i+8);
 }
 return undefined;
}

/** EXIF for an edited copy: upright, the new pixel size, and no embedded thumbnail of the unedited photo. */
export function exifForEdit(source:Uint8Array,width:number,height:number):Uint8Array|undefined{
 const tiff=findTiff(source);if(!tiff)return undefined;
 try{
  const view=new DataView(tiff.buffer,tiff.byteOffset,tiff.byteLength),le=tiff[0]===0x49;
  let end=8;const orientation:number[]=[],sizes:[number,number,number][]=[],seen=new Set<number>();
  const walk=(ifd:number)=>{
   if(seen.has(ifd))return;seen.add(ifd);
   const count=view.getUint16(ifd,le);end=Math.max(end,ifd+2+count*12+4);
   for(let i=0;i<count;i++){
    const at=ifd+2+i*12,tag=view.getUint16(at,le),type=view.getUint16(at+2,le),n=view.getUint32(at+4,le),bytes=(TYPE_BYTES[type]||1)*n;
    if(bytes>4)end=Math.max(end,view.getUint32(at+8,le)+bytes);
    if(tag===0x112)orientation.push(at+8);
    if(tag===0xa002)sizes.push([at+8,type,width]);
    if(tag===0xa003)sizes.push([at+8,type,height]);
    if(tag===EXIF_IFD||tag===GPS_IFD||tag===INTEROP_IFD)walk(view.getUint32(at+8,le));
   }
  };
  const first=view.getUint32(4,le);walk(first);
  if(end>tiff.length||end>MAX_TIFF)return undefined;
  const copy=tiff.slice(0,end),out=new DataView(copy.buffer);
  for(const at of orientation)out.setUint16(at,1,le);
  for(const [at,type,value] of sizes)if(type===3)out.setUint16(at,value,le);else out.setUint32(at,value,le);
  out.setUint32(first+2+view.getUint16(first,le)*12,0,le); // unlink the thumbnail
  return copy;
 }catch{return undefined} // damaged EXIF: export without it rather than fail
}

/** Puts an EXIF block at the start of a JPEG, replacing any it already has. */
export function insertExif(jpeg:Uint8Array,tiff:Uint8Array):Uint8Array<ArrayBuffer>{
 const keep:Uint8Array[]=[];const rest=jpegSegments(jpeg,(m,start,end)=>{if(!isExifSegment(jpeg,m,start))keep.push(jpeg.subarray(start,end))});
 const size=tiff.length+8,head=new Uint8Array([0xff,0xd8,0xff,0xe1,size>>8,size&255,0x45,0x78,0x69,0x66,0,0]);
 const parts=[head,tiff,...keep,jpeg.subarray(rest)],out=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));
 let at=0;for(const p of parts){out.set(p,at);at+=p.length}return out;
}
