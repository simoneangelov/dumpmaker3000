import type {Photo} from './db';
export type PhotoOrder='oldest'|'newest'|'selection';
export function photoTime(photo:Pick<Photo,'captured'|'modified'|'added'> & {blob?:Blob}){const captured=photo.captured?Date.parse(photo.captured):NaN;return Number.isFinite(captured)?captured:photo.modified||(photo.blob as File|undefined)?.lastModified||photo.added;}
export function orderPhotos<T extends Pick<Photo,'captured'|'modified'|'added'> & {blob?:Blob}>(photos:T[],order:PhotoOrder):T[]{return order==='selection'?[...photos]:[...photos].sort((a,b)=>(photoTime(a)-photoTime(b))*(order==='newest'?-1:1));}
