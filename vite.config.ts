import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import {darkOverrides} from './src/darkTheme.ts';
import music from './api/music.js';
import {createReviewHandler,memoryStore} from './server/reviews.js';
const review=createReviewHandler(memoryStore(),{uploadToken:'local-preview',local:true});
// Appends generated dark-mode rules to every stylesheet in src.
const darkTheme={name:'dark-theme',enforce:'pre' as const,transform(code:string,id:string){const file=id.split('?')[0];if(!/\/src\/[^/]+\.css$/.test(file)||id.includes('?raw'))return;return code+'\n'+darkOverrides(code,['.sunset'])+(file.endsWith('/style.css')?':root[data-theme=dark]{color-scheme:dark}':'')}};
function api(server:any){server.middlewares.use((req:any,res:any,next:any)=>{const path=req.url?.split('?')[0];if(path==='/api/music')return music(req,res);if(path==='/api/reviews')return review(req,res);next()})}
export default defineConfig({plugins:[react(),darkTheme,{name:'local-api',configureServer:api,configurePreviewServer:api}],build:{target:'es2022'}});
