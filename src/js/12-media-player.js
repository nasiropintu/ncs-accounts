var _ncsMediaPlayerReady=false;
function initNcsMediaPlayer(){
  if(!_isElectron)return;
  var videoTab=$('mediaVideoTab'),audioTab=$('mediaAudioTab'),add=$('mediaAddFiles'),clear=$('mediaClearQueue'),list=$('mediaPlaylist');
  var video=$('mediaPlayerVideo'),audio=$('mediaPlayerAudio'),empty=$('mediaPlayerEmpty'),audioArt=$('mediaAudioArt');
  var title=$('mediaPlayerName'),kind=$('mediaPlayerKind'),count=$('mediaQueueCount'),queueEmpty=$('mediaQueueEmpty'),volume=$('mediaPlayerVolume'),volumeValue=$('mediaPlayerVolumeValue');
  if(!video||!audio||!list)return;
  $('mediaPlayerSection').hidden=false;
  var data={videos:[],audio:[],mode:'video',current:{video:-1,audio:-1},volume:80};
  try{var saved=JSON.parse(localStorage.getItem('ncs_media_player_v1')||'{}');if(saved&&typeof saved==='object'){data.videos=Array.isArray(saved.videos)?saved.videos.filter(function(x){return typeof x==='string'&&x;}):[];data.audio=Array.isArray(saved.audio)?saved.audio.filter(function(x){return typeof x==='string'&&x;}):[];data.current={video:Number.isInteger(saved.current&&saved.current.video)?saved.current.video:-1,audio:Number.isInteger(saved.current&&saved.current.audio)?saved.current.audio:-1};data.mode=saved.mode==='audio'?'audio':'video';data.volume=Math.max(0,Math.min(100,Number(saved.volume)||80));}}catch(e){}
  function files(){return data.mode==='audio'?data.audio:data.videos}
  function player(){return data.mode==='audio'?audio:video}
  function source(path){return 'app://ncs/localvideo?path='+encodeURIComponent(path)+(data.mode==='audio'?'&mode=audio':'')}
  function filename(path){return String(path||'').split(/[\\/]/).pop()||'Media file'}
  function persist(){try{localStorage.setItem('ncs_media_player_v1',JSON.stringify(data))}catch(e){if(typeof toast==='function')toast(lb('Could not save the media queue on this device.','মিডিয়া তালিকা এই ডিভাইসে সংরক্ষণ করা যায়নি।'))}}
  function render(){
    var items=files(),idx=data.current[data.mode];
    videoTab.setAttribute('aria-selected',String(data.mode==='video'));audioTab.setAttribute('aria-selected',String(data.mode==='audio'));
    $('mediaLibraryTitle').textContent=data.mode==='video'?lb('Video queue','ভিডিও তালিকা'):lb('Audio queue','অডিও তালিকা');
    count.textContent=items.length+' '+lb('files','টি ফাইল');queueEmpty.hidden=items.length>0;list.hidden=!items.length;list.replaceChildren();
    items.forEach(function(path,i){var li=document.createElement('li'),button=document.createElement('button'),number=document.createElement('span'),name=document.createElement('span');button.type='button';button.setAttribute('aria-current',String(i===idx));button.setAttribute('aria-label',lb('Play ','চালান ')+filename(path));number.className='media-track-index';number.textContent=String(i+1);name.className='media-track-name';name.textContent=filename(path);button.append(number,name);button.onclick=function(){load(i,true)};li.appendChild(button);list.appendChild(li)});
    if(idx>=0&&idx<items.length){title.textContent=filename(items[idx]);kind.textContent=(data.mode==='video'?lb('VIDEO','ভিডিও'):lb('AUDIO','অডিও'))+' · '+(player().paused?lb('READY','প্রস্তুত'):lb('PLAYING','চলছে'));empty.hidden=true;video.hidden=data.mode!=='video';audio.hidden=data.mode!=='audio';audioArt.hidden=data.mode!=='audio';}
    else{title.textContent=lb('Nothing selected','কিছু নির্বাচন করা হয়নি');kind.textContent=lb('READY TO PLAY','চালানোর জন্য প্রস্তুত');empty.hidden=false;video.hidden=true;audio.hidden=true;audioArt.hidden=true}
  }
  function load(index,autoplay){var items=files();if(index<0||index>=items.length)return;var el=player(),other=data.mode==='video'?audio:video;other.pause();other.removeAttribute('src');other.load();data.current[data.mode]=index;el.volume=data.volume/100;el.src=source(items[index]);el.load();persist();render();if(autoplay){var p=el.play();if(p&&p.catch)p.catch(function(){if(typeof toast==='function')toast(lb('This file could not be played. Check its audio or video format.','এই ফাইলটি চালানো যায়নি। অডিও বা ভিডিও ফরম্যাট দেখুন।'))})}}
  function setMode(mode){if(data.mode===mode)return;video.pause();audio.pause();data.mode=mode;persist();render();var idx=data.current[mode],items=files();if(idx>=0&&idx<items.length)load(idx,false)}
  function addFiles(){var method=data.mode==='video'?'pickVideo':'pickAudio';if(!window.NCS_ELECTRON||typeof window.NCS_ELECTRON[method]!=='function'){if(typeof toast==='function')toast(lb('The local media picker is available only in the Windows app.','স্থানীয় মিডিয়া পিকার শুধু Windows অ্যাপে আছে।'));return}window.NCS_ELECTRON[method]().then(function(selected){if(!Array.isArray(selected)||!selected.length)return;var target=files(),firstAdded=target.length;selected.forEach(function(path){if(typeof path==='string'&&path&&!target.includes(path))target.push(path)});persist();render();if(target.length>firstAdded)load(firstAdded,true)}).catch(function(){if(typeof toast==='function')toast(lb('Could not open the media picker.','মিডিয়া পিকার খোলা যায়নি।'))})}
  function clearQueue(){var el=player();el.pause();el.removeAttribute('src');el.load();if(data.mode==='video')data.videos=[];else data.audio=[];data.current[data.mode]=-1;persist();render()}
  function next(delta){var items=files();if(!items.length)return;var idx=data.current[data.mode];load((idx+delta+items.length)%items.length,true)}
  if(_ncsMediaPlayerReady){data.mode=videoTab.getAttribute('aria-selected')==='true'?'video':'audio';render();return}
  _ncsMediaPlayerReady=true;
  videoTab.onclick=function(){setMode('video')};audioTab.onclick=function(){setMode('audio')};add.onclick=addFiles;clear.onclick=clearQueue;
  if(volume){volume.value=String(data.volume);volumeValue.value=data.volume+'%';volume.oninput=function(){data.volume=+volume.value;volumeValue.value=data.volume+'%';var el=player();el.volume=data.volume/100;persist()}}
  [video,audio].forEach(function(el){el.addEventListener('play',render);el.addEventListener('pause',render);el.addEventListener('ended',function(){var items=files(),idx=data.current[data.mode];if(idx+1<items.length)load(idx+1,true);else render()});el.addEventListener('error',function(){if(el.currentSrc&&typeof toast==='function')toast(lb('Media format is unsupported or the file is unavailable.','মিডিয়া ফরম্যাট সমর্থিত নয় বা ফাইলটি পাওয়া যায়নি।'))})});
  render();var idx=data.current[data.mode],items=files();if(idx>=0&&idx<items.length)load(idx,false);
}
