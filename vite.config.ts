import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import music from './api/music.js';
import {createReviewHandler,memoryStore} from './server/reviews.js';
const review=createReviewHandler(memoryStore(),{uploadToken:'local-preview',local:true});
function api(server:any){server.middlewares.use((req:any,res:any,next:any)=>{const path=req.url?.split('?')[0];if(path==='/api/music')return music(req,res);if(path==='/api/reviews')return review(req,res);next()})}
export default defineConfig({plugins:[react(),{name:'local-api',configureServer:api,configurePreviewServer:api}],build:{target:'es2022'}});
