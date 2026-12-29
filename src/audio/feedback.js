/* Card Rack button sounds, launch steps and sound controls. Uses util/store, the shared audio engine and music.js.
   Called by audio.js each frame, workshop/rack.js, scoreboard-ui.js and menu controls in index.html. */
'use strict';
SW.feedback = (() => {
 const labels={music:'Music',menu:'Buttons',wind:'Wind',gear:'Gear',vario:'Vario'};
 const mix={music:42,menu:75,wind:85,gear:78,vario:100,kit:0,muted:false};
 try {
   const saved=JSON.parse(store.get('soundMix')||'{}');
   for (const key of Object.keys(labels)) if(Number.isFinite(saved[key])) mix[key]=clamp(saved[key],0,100);
   if([0,1,2].includes(saved.kit)) mix.kit=saved.kit;
   mix.muted=saved.muted===true;
 }catch { /* keep defaults for a damaged save */ }
 let master, noiseBuffer, last=-1, previous='', nextStep=0, step=0;
 // Keep incidental sound variation independent of the simulation's random numbers.
 let seed=3137;
 function random(){ seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296; }
 function prepare(){
   if(!ac || mix.muted) return false;
   if(!master){
    master=ac.createGain();
    master.gain.value=1.4;
    master.connect(SW.audio.out());
    noiseBuffer=ac.createBuffer(1,ac.sampleRate*3,ac.sampleRate);
    const data=noiseBuffer.getChannelData(0);
    for(let i=0;i<data.length;i++) data[i]=random()*2-1;
   }
   return true;
 }
 function strike(bus,t,hz,end,life,vol,type='sine',rise=.001){
 const osc=ac.createOscillator(),g=ac.createGain()
 osc.type=type;osc.frequency.setValueAtTime(hz,t);osc.frequency.exponentialRampToValueAtTime(end,t+life)
 g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+rise)
 g.gain.exponentialRampToValueAtTime(.00001,t+life)
 osc.connect(g).connect(bus);osc.start(t);osc.stop(t+life+.002)
}
function brush(bus,t,f,end,dur,level,rise=.001,q=1){
 const src=ac.createBufferSource(),g=ac.createGain(),bp=ac.createBiquadFilter()
 src.buffer=noiseBuffer;src.loop=true;bp.type='bandpass';bp.Q.value=q
 bp.frequency.setValueAtTime(f,t);bp.frequency.exponentialRampToValueAtTime(end,t+dur)
 g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(level,t+rise);g.gain.exponentialRampToValueAtTime(.00001,t+dur)
 src.connect(bp).connect(g).connect(bus);src.start(t,random()*2);src.stop(t+dur+.004)
}
function click(kit,kind='pick',delay=0){
 if(!mix.menu || !prepare()) return
 const b=master,t=ac.currentTime+.006+delay
 const back=kind==='back',go=kind==='go',soft=kind==='pick'
 const v=(soft?.76:1)*mix.menu/100,p=(back?.76:go?.92:1)*(.97+random()*.06)
 const hit=(offset,hz,end,dur,amp,type)=>strike(b,t+offset,hz*p,end*p,dur,v*amp,type)
 const tap=(offset,hz,end,dur,amp,rise,q)=>brush(b,t+offset,hz*p,end*p,dur,v*amp,rise,q)
 if(kit===0){
  tap(0,4800,1200,.042,.43,.001,1.45)
  hit(.001,980,520,.038,.19,'triangle')
  hit(.002,342,146,.093,.46)
  hit(.003,161,86,.132,.23)
  tap(.023,2100,730,.052,.37,.001,1.15)
  hit(.024,650,410,.062,.14)
  hit(.025,2160,2110,.056,.036)
 }else if(kit===1){
  tap(0,1150,5600,.155,.34,.018,.88)
  tap(.031,5600,1050,.181,.31,.034,1.45)
  for(let i=0;i<8;i++)tap(.01+i*.010,3200,1560,.014,.11,.001,.7)
  hit(.002,520,180,.067,.135)
  hit(.061,246,113,.131,.39)
  tap(.061,980,430,.137,.39,.001,.84)
 }else{
  hit(0,390,257,.094,.23)
  tap(0,4200,2400,.032,.34,.001,1)
  for(let [f,amp,d] of [[1285,.135,.24],[1770,.077,.141],[3090,.064,.23],[4480,.036,.11]])hit(.002,f,f*.997,d,amp)
  tap(.053,3900,1450,.052,.45,.001,.87)
  hit(.054,540,328,.094,.28,'triangle')
  hit(.055,192,125,.149,.30)
  hit(.057,2170,2150,.26,.071);hit(.065,1230,1220,.186,.063)
 }
 if(kind==='open'){
  tap(.013,950,3950,.14,.14,.042,.94)
  tap(.044,3100,850,.145,.115,.018,1.9)
 }
 if(kind==='fit'){
  for(let i=0;i<6;i++)tap(.023+i*.014,2850-140*i,1400,.02,.22,.001,1.5)
  hit(.12,420,160,.16,.39)
  hit(.12,1785,1760,.23,.064)
  tap(.122,4600,800,.07,.34,.001,.85)
 }
 if(back)tap(.012,3200,340,.19,.18,.019,.82)
 if(go){
  tap(.03,440,2100,.26,.24,.034,.75)
  hit(.074,170,64,.25,.44)
  tap(.076,1500,500,.12,.36,.002,1)
 }
}

 function play(kind='pick',kit=mix.kit){
   if(!ac || ac.currentTime-last<.032)return;
   last=ac.currentTime;
   click(kit,kind);
 }
 function frame(s){
   const t=ac.currentTime, bus=SW.audio.gear();
   if(s!==previous){
    if(s==='launch'){nextStep=t;step=0}
    if(s==='flying' && previous==='launch' && prepare()){
      for(let i=0;i<7;i++)brush(bus,t+i*.072,680+i*58,430,.26,.32,.016,1.25);
      for(const x of [.17,.2,.27]){
       strike(bus,t+x,640,480,.085,.08,'triangle');
       strike(bus,t+x,2190,2120,.12,.025);
      }
    }
    if(s==='landed' && prepare()){
      strike(bus,t,130,54,.22,.28);
      brush(bus,t,1720,320,.4,.39,.021,.8);
    }
    previous=s;
   }
   if(s==='launch' && t>=nextStep && prepare()){
    const x=step++;
    strike(bus,t,116,56,.19,.29+.06*Math.sin(11*x));
    brush(bus,t,870+250*Math.cos(19*x),240,.19,.42,.006,.8);
    brush(bus,t+.03,2800,760,.23,.18,.019,1.1);
    nextStep=t+Math.max(.18,.30-x*.025);
   }
 }
 const panel=$('soundMix'), more=$('rackMore'), mute=$('mixMute');
 let opener;
 function refresh(){
   mute.textContent=mix.muted?'Unmute':'Mute all';
   mute.setAttribute('aria-pressed',String(mix.muted));
   $('clickKits').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.kit===mix.kit)));
 }
 function save(){
   store.set('soundMix',JSON.stringify(mix));
   SW.audio.mix(mix);
   SW.music.sync();
 }
 for(const [key,name] of Object.entries(labels)){
  const row=document.createElement('label');
  row.innerHTML='<span>'+name+'</span><input type="range" min="0" max="100" step="1" value="'+mix[key]+'"><output>'+mix[key]+'%</output>';
  $('mixLevels').append(row);
  row.addEventListener('input',e=>{
   mix[key]=Number(e.target.value);
   row.querySelector('output').textContent=mix[key]+'%';
   save();
  });
  if(key==='menu') row.addEventListener('change',()=>play());
 }
 $('clickKits').addEventListener('click',e=>{
   if(e.target.dataset.kit===undefined)return;
   mix.kit=Number(e.target.dataset.kit);
   refresh();save();play('open');
 });
 mute.addEventListener('click',()=>{mix.muted=!mix.muted;refresh();save();play()});
 for(const id of ['btnSound','btnSoundSettings','btnSoundPause']) $(id).addEventListener('click',()=>{
   opener=$(id); refresh(); panel.hidden=false;
   opener.closest('.overlay').inert=true;
   $('mixDone').focus();
 });
 $('mixDone').addEventListener('click',()=>{
    panel.hidden=true;
    opener.closest('.overlay').inert=false;
    opener.focus();
 });
 function unlock(){
   if(!ac || ac.state==='suspended')initAudio();
 }
 window.addEventListener('pointerdown',unlock,true);
 window.addEventListener('keydown',unlock,true);
 document.addEventListener('click',e=>{
   const b=e.target.closest?.('button,summary,a,[role=radio],input[type=checkbox]');
   if(more.open && !more.contains(e.target))more.open=false;
   if(!b || b.disabled || b.closest('#workshop,#clickKits') || b===mute)return;
   unlock();
   const kind=/back|close|done|resume/i.test(b.id)?'back':/btnFly|btnCompGo|btnAgain/.test(b.id)?'go':b.classList.contains('rackTile')?'open':'pick';
   play(kind);
 },true);
 return {mix,frame,play};
})();
