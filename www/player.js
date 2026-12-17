(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const videoExt = /\.(mp4|webm|mov|mkv|avi|m4v)$/i;
  const audioExt = /\.(mp3|wav|ogg|oga|m4a|aac|flac|opus|wma|mka|ac3|eac3|dts|thd|truehd)$/i;
  const fixedMode = new URLSearchParams(location.search).get('mode') === 'audio' ? 'audio' : 'video';
  const data = { videos: [], audio: [], mode: 'video', current: { video: -1, audio: -1 }, volume: 80, speed: 1, repeat: 'off', shuffle: false };
  let idleTimer = null, scrubbing = false, draggedIndex = -1, isFullscreen = false, autoAdvance = false;
  const video = $('video'), audio = $('audio'), app = $('app'), stageWrap = $('stageWrap');
  const tracks = () => data.mode === 'video' ? data.videos : data.audio;
  const player = () => data.mode === 'video' ? video : audio;
  const nameOf = (p) => String(p || '').split(/[\\/]/).pop() || 'Media file';
  const mediaUrl = (p) => 'app://ncs/localvideo?path=' + encodeURIComponent(p);
  const persist = () => { try { localStorage.setItem('ncs_media_player_v1', JSON.stringify(data)); } catch (_) {} };
  function loadSaved() {
    try { const old=JSON.parse(localStorage.getItem('ncs_media_player_v1')||'{}');if(!old||typeof old!=='object')return;
      data.videos=Array.isArray(old.videos)?old.videos.filter(x=>typeof x==='string'&&x):[];data.audio=Array.isArray(old.audio)?old.audio.filter(x=>typeof x==='string'&&x):[];
      data.current={video:Number.isInteger(old.current&&old.current.video)?old.current.video:-1,audio:Number.isInteger(old.current&&old.current.audio)?old.current.audio:-1};
      data.mode=fixedMode;data.volume=Math.max(0,Math.min(100,Number(old.volume)||80));data.speed=Number(old.speed)||1;data.repeat=['off','all','one'].includes(old.repeat)?old.repeat:'off';data.shuffle=!!old.shuffle;
    } catch (_) {}
  }
  function timeText(n) { if(!Number.isFinite(n)||n<0)return '00:00';const s=Math.floor(n);return (s>=3600?String(Math.floor(s/3600)).padStart(2,'0')+':':'')+String(Math.floor(s/60)%60).padStart(2,'0')+':'+String(s%60).padStart(2,'0'); }
  function currentIndex() { return data.current[data.mode]; }
  function renderQueue() {
    const q=$('queue'),items=tracks(),idx=currentIndex();q.replaceChildren();$('queueTitle').textContent=data.mode==='video'?'Video playlist':'Audio playlist';$('queueCount').textContent=items.length+' file'+(items.length===1?'':'s');$('queueEmpty').hidden=items.length>0;
    items.forEach((path,i)=>{const li=document.createElement('li');li.className='queue-item'+(i===idx?' active':'');li.draggable=true;li.dataset.index=String(i);
      const play=document.createElement('button');play.className='track-play';play.title='Play';play.textContent=i===idx&&!player().paused?'▶':'▷';
      const label=document.createElement('span');label.className='track-name';label.title=nameOf(path);label.textContent=nameOf(path);
      const remove=document.createElement('button');remove.className='track-remove';remove.title='Remove';remove.setAttribute('aria-label','Remove '+nameOf(path));remove.textContent='×';
      play.onclick=()=>load(i,true);remove.onclick=()=>removeTrack(i);li.append(play,label,remove);
      li.addEventListener('dragstart',e=>{draggedIndex=i;li.classList.add('dragging');e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',String(i))});
      li.addEventListener('dragend',()=>li.classList.remove('dragging'));
      li.addEventListener('dragover',e=>{if(draggedIndex>=0)e.preventDefault()});
      li.addEventListener('drop',e=>{if(draggedIndex<0)return;e.preventDefault();const from=draggedIndex,to=i;if(from===to)return;const moved=items.splice(from,1)[0];items.splice(to,0,moved);if(idx===from)data.current[data.mode]=to;else if(from<idx&&to>=idx)data.current[data.mode]=idx-1;else if(from>idx&&to<=idx)data.current[data.mode]=idx+1;draggedIndex=-1;persist();renderQueue()});q.appendChild(li);
    });
  }
  function render() {
    const el=player(),idx=currentIndex(),items=tracks(),has=idx>=0&&idx<items.length;
    $('videoTab').classList.toggle('active',data.mode==='video');$('audioTab').classList.toggle('active',data.mode==='audio');app.classList.toggle('audio-mode',data.mode==='audio');
    video.hidden=!has||data.mode!=='video';audio.hidden=true;$('audioArt').hidden=!has||data.mode!=='audio';$('empty').hidden=has;
    $('trackTitle').textContent=has?nameOf(items[idx]):'Drop media files here to play';$('playBtn').textContent=el.paused?'▶':'Ⅱ';$('playBtn').title=el.paused?'Play (Space)':'Pause (Space)';
    $('volume').value=String(data.volume);$('volumeValue').textContent=data.volume+'%';$('muteBtn').textContent=el.muted||data.volume===0?'◖×':'◖))';$('speed').value=String(data.speed);
    $('repeatBtn').classList.toggle('active',data.repeat!=='off');$('repeatBtn').textContent=data.repeat==='one'?'↻¹':'↻';$('shuffleBtn').classList.toggle('active',data.shuffle);
    $('status').textContent=has?(el.paused?'Paused':'Playing')+' · '+(data.mode==='video'?'Video':'Audio'):'Ready';
    renderQueue();updateTimeline();
  }
  function persistPlaybackState(){const el=player();try{const x=JSON.parse(localStorage.getItem('ncs_media_player_v1')||'{}');x.current=data.current;x.mode=data.mode;x.volume=data.volume;x.speed=data.speed;x.repeat=data.repeat;x.shuffle=data.shuffle;x.position=el.currentTime||0;localStorage.setItem('ncs_media_player_v1',JSON.stringify(Object.assign(x,{videos:data.videos,audio:data.audio})));}catch(_) {}}
  function load(i,autoplay){const items=tracks();if(i<0||i>=items.length)return;const el=player(),other=data.mode==='video'?audio:video;other.pause();other.removeAttribute('src');other.load();data.current[data.mode]=i;el.src=mediaUrl(items[i]);el.volume=data.volume/100;el.playbackRate=data.speed;el.load();persist();render();if(autoplay){const p=el.play();if(p&&p.catch)p.catch(()=>{$('status').textContent='Could not play this file';revealChrome()})}}
  function switchMode(mode){if(mode!==fixedMode||mode===data.mode)return;video.pause();audio.pause();data.mode=mode;persist();render();if(currentIndex()>=0)load(currentIndex(),false)}
  function togglePlay(){const el=player();if(!el.src){if(tracks().length)load(0,true);else $('chooseBtn').click();return}if(el.paused)el.play().catch(()=>revealChrome());else el.pause();render()}
  function next(){const items=tracks();if(!items.length)return;let i=currentIndex();if(data.shuffle&&items.length>1){let n=i;while(n===i)n=Math.floor(Math.random()*items.length);i=n}else i++;if(i>=items.length){if(data.repeat==='all')i=0;else{player().pause();player().currentTime=0;render();return}}load(i,true)}
  function previous(){const el=player();if(el.currentTime>3){el.currentTime=0;return}const items=tracks();if(!items.length)return;let i=currentIndex()-1;if(i<0)i=data.repeat==='all'?items.length-1:0;load(i,true)}
  function removeTrack(i){const items=tracks();items.splice(i,1);if(currentIndex()===i){player().pause();player().removeAttribute('src');player().load();data.current[data.mode]=-1}else if(currentIndex()>i)data.current[data.mode]--;persist();render()}
  function updateTimeline(){const el=player(),dur=Number.isFinite(el.duration)?el.duration:0;if(!scrubbing)$('seek').value=dur?String(Math.round((el.currentTime/dur)*1000)):'0';$('elapsed').textContent=timeText(el.currentTime);$('duration').textContent=timeText(dur)}
  function revealChrome(){app.classList.remove('chrome-hidden');clearTimeout(idleTimer);if(!player().paused&&!isFullscreen){idleTimer=setTimeout(()=>app.classList.add('chrome-hidden'),3200)}else if(!player().paused){idleTimer=setTimeout(()=>app.classList.add('chrome-hidden'),3200)}}
  function toggleFullscreen(){window.NCS_ELECTRON&&window.NCS_ELECTRON.toggleMediaFullscreen();revealChrome()}
  function addPaths(paths,playFirst){const all=(paths||[]).filter(Boolean),good=all.filter(p=>fixedMode==='video'?videoExt.test(p):audioExt.test(p));if(all.length&&!good.length){$('status').textContent=fixedMode==='video'?'Drop video files in Video Player':'Drop audio files in Audio Player';revealChrome();return}let first=null;const list=fixedMode==='video'?data.videos:data.audio;good.forEach(p=>{if(!list.includes(p)){list.push(p);if(!first)first=list.length-1}});if(first!==null){if(playFirst)load(first,true);else render()}persist()}
  function choose(){const method=data.mode==='video'?'pickVideo':'pickAudio';window.NCS_ELECTRON[method]().then(paths=>addPaths(paths,true)).catch(()=>{$('status').textContent='Could not open file picker'})}
  document.querySelector('.mode-tabs').hidden=true;document.querySelector('.brand-title').textContent=fixedMode==='video'?'NCS Video Player':'NCS Audio Player';document.title=fixedMode==='video'?'NCS Video Player':'NCS Audio Player';
  $('videoTab').onclick=()=>switchMode('video');$('audioTab').onclick=()=>switchMode('audio');$('chooseBtn').onclick=choose;$('addBtn').onclick=choose;
  $('playBtn').onclick=togglePlay;$('prevBtn').onclick=previous;$('nextBtn').onclick=next;
  $('fullscreenBtn').onclick=toggleFullscreen;
  $('repeatBtn').onclick=()=>{data.repeat=data.repeat==='off'?'all':data.repeat==='all'?'one':'off';persist();render()};$('shuffleBtn').onclick=()=>{data.shuffle=!data.shuffle;persist();render()};
  $('volume').oninput=e=>{data.volume=+e.target.value;player().volume=data.volume/100;persist();render()};$('muteBtn').onclick=()=>{player().muted=!player().muted;render()};$('speed').onchange=e=>{data.speed=+e.target.value;video.playbackRate=data.speed;audio.playbackRate=data.speed;persist()};
  $('seek').oninput=e=>{scrubbing=true;const d=player().duration;if(Number.isFinite(d))$('elapsed').textContent=timeText(d*(+e.target.value/1000))};$('seek').onchange=e=>{const d=player().duration;if(Number.isFinite(d))player().currentTime=d*(+e.target.value/1000);scrubbing=false;updateTimeline()};
  let themeMode='follow';
  function setGlassTheme(){let theme=themeMode;if(theme==='follow'){try{const s=JSON.parse(localStorage.getItem('ncs_accounts_v2')||'{}');theme=s.theme==='glass-light'||s.theme==='light'?'light':s.theme==='auto'&&matchMedia('(prefers-color-scheme: light)').matches?'light':'dark'}catch(_){theme='dark'}}document.documentElement.dataset.glass=theme;const label='Theme: '+(themeMode==='follow'?'Follow NCS':themeMode==='light'?'Glass Light':'Glass Dark');$('themeToggle').title=label;$('themeToggle').setAttribute('aria-label',label)}
  $('themeToggle').onclick=()=>{themeMode=themeMode==='follow'?'dark':themeMode==='dark'?'light':'follow';try{localStorage.setItem('ncs_media_theme',themeMode)}catch(_){}setGlassTheme()};
  $('closeBtn').onclick=()=>window.NCS_ELECTRON.closeMediaPlayer();$('minBtn').onclick=()=>window.NCS_ELECTRON.minimizeMediaPlayer();$('maxBtn').onclick=()=>window.NCS_ELECTRON.toggleMaximizeMediaPlayer();
  window.addEventListener('keydown',e=>{if(e.target.matches('input,select,textarea'))return;const k=e.key.toLowerCase();if(e.key===' '){e.preventDefault();togglePlay()}else if(e.key==='Escape'){if(isFullscreen)window.NCS_ELECTRON.setMediaFullscreen(false);revealChrome()}else if(k==='f'||e.key==='F11'){e.preventDefault();toggleFullscreen()}else if(k==='j'||e.key==='ArrowLeft'){player().currentTime=Math.max(0,(player().currentTime||0)-5);revealChrome()}else if(k==='l'||e.key==='ArrowRight'){player().currentTime=Math.min(player().duration||Infinity,(player().currentTime||0)+5);revealChrome()}else if(k==='m'){player().muted=!player().muted;render()}else if(k==='n')next();else if(k==='p')previous()});
  stage.addEventListener('dblclick',toggleFullscreen);stage.addEventListener('click',e=>{if(e.target===stage||e.target===video||e.target===$('audioArt'))togglePlay()});
  [video,audio].forEach(el=>{el.addEventListener('play',()=>{autoAdvance=false;render();window.NCS_ELECTRON.setMediaPlaybackActive(true);revealChrome()});el.addEventListener('pause',()=>{render();window.NCS_ELECTRON.setMediaPlaybackActive(false);clearTimeout(idleTimer);app.classList.remove('chrome-hidden')});el.addEventListener('timeupdate',updateTimeline);el.addEventListener('durationchange',updateTimeline);el.addEventListener('ended',()=>{if(data.repeat==='one'){el.currentTime=0;el.play();return}next()});el.addEventListener('error',()=>{if(el.currentSrc)$('status').textContent='This file has an unsupported audio/video codec or is unavailable'})});
  let dragDepth=0;stageWrap.addEventListener('dragenter',e=>{e.preventDefault();dragDepth++;stageWrap.classList.add('dragging')});stageWrap.addEventListener('dragover',e=>{e.preventDefault();e.dataTransfer.dropEffect='copy'});stageWrap.addEventListener('dragleave',e=>{e.preventDefault();dragDepth=Math.max(0,dragDepth-1);if(!dragDepth)stageWrap.classList.remove('dragging')});
  stageWrap.addEventListener('drop',e=>{e.preventDefault();dragDepth=0;stageWrap.classList.remove('dragging');const files=Array.from(e.dataTransfer.files||[]);window.NCS_ELECTRON.grantDroppedMedia(files).then(paths=>addPaths(paths,true)).catch(()=>{$('status').textContent='Could not add dropped files'})});
  $('themeToggle').title='Switch Glass Dark / Glass Light';
  window.NCS_ELECTRON.onMediaFullscreenChange(value=>{isFullscreen=!!value;app.classList.toggle('fullscreen',isFullscreen);revealChrome()});
  window.addEventListener('mousemove',revealChrome);window.addEventListener('keydown',()=>{if(!app.classList.contains('chrome-hidden'))revealChrome()});
  window.addEventListener('beforeunload',()=>window.NCS_ELECTRON.setMediaPlaybackActive(false));
  window.addEventListener('storage',e=>{if(e.key==='ncs_accounts_v2'&&themeMode==='follow'){setGlassTheme();return}if(e.key!=='ncs_media_player_v1'||!e.newValue)return;try{const x=JSON.parse(e.newValue);data.videos=Array.isArray(x.videos)?x.videos:data.videos;data.audio=Array.isArray(x.audio)?x.audio:data.audio;if(x.current&&Number.isInteger(x.current[fixedMode]))data.current[fixedMode]=x.current[fixedMode];if(data.current[fixedMode]>=tracks().length)data.current[fixedMode]=-1;data.mode=fixedMode;render()}catch(_) {}});
  try{const savedTheme=localStorage.getItem('ncs_media_theme');if(savedTheme==='dark'||savedTheme==='light')themeMode=savedTheme;setGlassTheme()}catch(_){document.documentElement.dataset.glass='dark'}
  loadSaved();video.volume=audio.volume=data.volume/100;video.playbackRate=audio.playbackRate=data.speed;render();
  if(currentIndex()>=0&&currentIndex()<tracks().length){load(currentIndex(),false);try{const old=JSON.parse(localStorage.getItem('ncs_media_player_v1')||'{}');if(Number.isFinite(old.position)&&old.position>0)player().addEventListener('loadedmetadata',()=>{player().currentTime=Math.min(old.position,player().duration||old.position)},{once:true})}catch(_) {}}
})();
