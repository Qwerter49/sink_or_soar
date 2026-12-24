// helpers for editor page tests
'use strict';
const path=require('path'),L=require('./world.cjs');
module.exports=(o={})=>{ const p=L(path.resolve(o.root||process.env.ED||'../ed'),Object.assign({before:w=>{ if(o.ls) for(const k in o.ls) w.localStorage.setItem(k,o.ls[k]); w.localStorage.setItem('groundhorny.gfx','low');}},o)); const w=p.w;
 p.R=c=>{try{return p.run(c)}catch(e){return 'ERR '+e.stack.split('\n').slice(0,5).join('|')}};
 const cv=()=>w.document.getElementById('c');
 p.ev=(t,x,y,o={},el)=>{const e=new w.PointerEvent(t,Object.assign({clientX:x,clientY:y,bubbles:true,cancelable:true,button:0,pointerId:1},o)); (el||cv()).dispatchEvent(e)};
 p.click=(x,y,o)=>{p.ev('pointermove',x,y,o);p.ev('pointerdown',x,y,o);p.step(1);p.ev('pointerup',x,y,o);p.step(1)};
 p.drag=(x0,y0,x1,y1,o,n=8)=>{p.ev('pointermove',x0,y0,o);p.ev('pointerdown',x0,y0,o);for(let i=1;i<=n;i++){p.ev('pointermove',x0+(x1-x0)*i/n,y0+(y1-y0)*i/n,o);p.step(1)}p.ev('pointerup',x1,y1,o);p.step(1)};
 p.key=(code,o={})=>{const d=w.document.body; d.dispatchEvent(new w.KeyboardEvent('keydown',Object.assign({code,key:code,bubbles:true,cancelable:true},o))); d.dispatchEvent(new w.KeyboardEvent('keyup',Object.assign({code,bubbles:true},o)));};
 p.btn=t=>{const b=[...w.document.querySelectorAll('#ed button')].find(b=>b.textContent===t||b.textContent.startsWith(t)); if(!b) throw new Error('no button '+t); b.click(); return b.textContent};
 p.sleep=ms=>new Promise(r=>setTimeout(r,ms)); p.boot=async()=>{for(let i=0;i<100&&!p.R('SOS_EDITOR.ready');i++){p.step(1);await p.sleep(40)}}; return p;};
