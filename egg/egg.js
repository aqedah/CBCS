/* 목장 편성기(이스터에그). 그림 · 움직임 · 끌어다 놓기는 쓰던 편성기 그대로이고, 명단과 저장만 교적부(js/cls.js의 MokEgg)로 바꿨다. 이 파일에는 이름을 적지 않는다 */
(function(){
'use strict';
var ST={J:'재적',N:'신입생',B:'보관'};
var POSTS=['회장','부회장','총무','서기','회계'];
function iga(w){var c=w.charCodeAt(w.length-1)-0xAC00;return c>=0&&c%28?'이':'가'}
var SXL={M:'남',F:'여',U:'성별 모름'};
/* ════════ 작은 도구 ════════ */
function $(s,r){return (r||document).querySelector(s)}
function $$(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s))}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function hash(s){var h=2166136261;for(var i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return h>>>0}
function fullYear(y){if(!y)return 9999;var n=parseInt(y,10);if(isNaN(n))return 9999;return n>=30?1900+n:2000+n}
function normYear(v){v=String(v||'').replace(/[^0-9]/g,'');if(/^(19|20)\d\d(\d{4})?$/.test(v))return v.slice(2,4);return v.length===1?'0'+v:v.length===2?v:''}   // 두 자리 · 네 자리 해, 또는 온 날짜(앞의 해). 그 밖은 모르는 것으로
function byYear(a,b){return fullYear(a.year)-fullYear(b.year)||a.name.localeCompare(b.name,'ko')}
function byName(a,b){return a.name.localeCompare(b.name,'ko')||fullYear(a.year)-fullYear(b.year)}
function label(p){return p.name+(p.year?'('+p.year+')':'')}

/* ════════ 픽셀 그림 ════════ */
var PAL={o:'#3a2a1e',e:'#3a2a1e',P:'#ff9db5',N:'#e58f9c',L:'#5a4636',Y:'#ffd960',y:'#f0b429',r:'#ee6b5b',b:'#5aaef0',G:'#8fdc5c',g:'#4f9a3a',z:'#5d7fae',p:'#ff7fa3',q:'#d94f7a',f:'#ff8fb0',c:'#ffd960',t:'#ffffff',B:'#2f7fc4',V:'#d5dbe8',v:'#9aa5bb'};
var WOOLS=[
 {W:'#ffffff',w:'#d9deee',F:'#ffe3c4',E:'#f3bf95'},
 {W:'#fff1cf',w:'#e8cf9c',F:'#a06c47',E:'#7a4e30',e:'#fff8e3',N:'#5e3a22',L:'#4a3020'},
 {W:'#ffe6cf',w:'#f0c49c',F:'#fff5ea',E:'#f3cfae'},
 {W:'#eef6c9',w:'#cfe09a',F:'#fff0dd',E:'#f7cfae'},
 {W:'#e6dcff',w:'#c2b0ee',F:'#fff0dd',E:'#f7cfae'},
 {W:'#d6f7e6',w:'#a5dcc0',F:'#fff0dd',E:'#f7cfae'},
 {W:'#dedad2',w:'#b5aea3',F:'#57463c',E:'#3b2d25',e:'#fff8e3',N:'#2c201a',L:'#2c201a'},
 {W:'#fff3b0',w:'#efd36a',F:'#fff0dd',E:'#f7cfae'}
];
var SHEEP=[
 '..............',
 '....oo..oo....',
 '..ooWWooWWoo..',
 '.oWWWWWWWWWWo.',
 'oWWWWWWWWWWWWo',
 'oWWWooooooWWWo',
 'oWooFFFFFFooWo',
 'ooEEFeFFeFEEoo',
 'oWooFFFFFFooWo',
 'oWWoFFNNFFoWWo',
 'oWWWoFFFFoWWWo',
 '.oWWWooooWWWo.',
 '.oWwWWWWWWwWo.',
 '..oowwwwwwoo..',
 '...oLo..oLo...',
 '...ooo..ooo...'];
var OV={
 crown:['...o..oo..o...','..oYooYYooYo..','..oYYYYYYYYo..','.ooYrYbbYrYoo.','oWoyyyyyyyyoWo'],
 crown2:['...o..oo..o...','..oVooVVooVo..','..oVVVVVVVVo..','.ooVbVVVVbVoo.','oWovvvvvvvvoWo'],
 sprout:['....oo..oo....','...oGGooGGo...','..oooGggGooo..','......gg......'],
 sleep:['...........zz.','............z.','............zz','','','','','ooEEeeFFeeEEoo'],
 bow:['','','','....pp..pp....','....ppqqpp....'],
 flower:['','','','..........f...','.........fcf..','..........f...'],
 bell:['','','','','','','','','','','','','......YY......','..oowwyywwoo..'],
 tie:['','','','','','','','','','','','','.....bBBb.....'],
 happy:['','','','','','','','ooEEeeFFeeEEoo','oWooPFFFFPooWo'],
 doze:['','','','','','','','ooEEeeFFeeEEoo']
};
function over(base,ov){return base.map(function(r,y){var o=ov[y];if(!o)return r;var s='';for(var x=0;x<r.length;x++)s+=(o[x]&&o[x]!=='.')?o[x]:r[x];return s})}
function draw(rows,pal,scale){var h=rows.length,w=rows[0].length,c=document.createElement('canvas');c.width=w;c.height=h;var g=c.getContext('2d');
  for(var y=0;y<h;y++)for(var x=0;x<w;x++){var col=pal[rows[y][x]];if(col){g.fillStyle=col;g.fillRect(x,y,1,1)}}return c.toDataURL('image/png')}
function merge(a,b){var o={},k;for(k in a)o[k]=a[k];for(k in b)o[k]=b[k];return o}
var AV={},avCss=document.createElement('style');document.head.appendChild(avCss);
function draw2(a,b,pal){var h=a.length,w=a[0].length,c=document.createElement('canvas');c.width=w*2;c.height=h;var g=c.getContext('2d');
  [a,b].forEach(function(rows,i){for(var y=0;y<h;y++)for(var x=0;x<w;x++){var col=pal[rows[y][x]];if(col){g.fillStyle=col;g.fillRect(x+i*w,y,1,1)}}});return c.toDataURL('image/png')}
function avatar(p,role){
  var h=hash(p.name+'|'+(p.year||'')),wi=h%WOOLS.length,ai=(h>>>5)%5;
  var acc=p.sex==='F'?[0,0,'bow','flower','bell'][ai]:p.sex==='M'?[0,0,0,'bell','tie'][ai]:[0,0,0,0,'bell'][ai];
  var st=role?role:(p.status==='N'?'N':(p.status==='B'?'B':'a'+(acc||'0'))),key=wi+st;
  if(!AV[key]){var top=st==='L'?OV.crown:st==='S'?OV.crown2:st==='N'?OV.sprout:acc?OV[acc]:null,a,b;
    if(st==='B'){a=over(SHEEP,OV.sleep);b=over(SHEEP,OV.doze)}
    else{a=SHEEP;b=over(SHEEP,OV.happy);if(top){a=over(a,top);b=over(b,top)}}
    avCss.sheet.insertRule('.av-'+key+'{background-image:url('+draw2(a,b,merge(PAL,WOOLS[wi]))+')}',avCss.sheet.cssRules.length);AV[key]=1}
  // 양마다 튀는 박자와 웃는 때를 다르게
  return 'av-'+key+'" style="--ph:'+((h>>>9)%2?-500:0)+'ms;--fp:'+(-1000*((h>>>11)%4))+'ms';
}
var ART={};
function rnd(seed){return function(){seed|=0;seed=seed+0x6D2B79F5|0;var t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function buildArt(){
  ART.logo=draw(over(SHEEP,OV.crown),merge(PAL,WOOLS[0]));
  ART.icoNew=draw(over(SHEEP,OV.sprout),merge(PAL,WOOLS[0]));
  ART.icoKeep=draw(over(SHEEP,OV.sleep),merge(PAL,WOOLS[6]));
  ART.icoJ=draw(SHEEP,merge(PAL,WOOLS[0]));
  ART.crown=draw(['..o..oo..o..','.oYooYYooYo.','.oYYYYYYYYo.','.oYrYbbYrYo.','.oyyyyyyyyo.','.oooooooooo.'],PAL);
  ART.crown2=draw(['..o..oo..o..','.oVooVVooVo.','.oVVVVVVVVo.','.oVbVVVVbVo.','.ovvvvvvvvo.','.oooooooooo.'],PAL);
  ART.trumpet=draw(['.........ooo','...o.o..oYYo','oooooooooYYo','oYYYYYYYYYyo','oooooooooYYo','........oYYo','.........ooo'],PAL);
  ART.note=draw(['...ooo','...o.o','...o..','...o..','.ooo..','oooo..','.oo...'],PAL);
  ART.cloud=draw([
   '.........ssss...................',
   '.......ssttttss.......sss.......',
   '.....ssttttttttss...ssttts......',
   '....sttttttttttttsssttttttss....',
   '..sstttttttttttttttttttttttts...',
   '.sttttttttttttttttttttttttttts..',
   'sttttttttttttttttttttttttttttts.',
   'stttttttttttttttttttttttttttttts',
   'stttttttttttttttttttttttttttttts',
   '.suuuuuuuuuuuuuuuuuuuuuuuuuuuus.',
   '..ssssssssssssssssssssssssssss..'],{s:'#8cc4ea',t:'#ffffff',u:'#e3f3ff'});
  ART.barn=draw([
   '.....oo.....',
   '....oRRo....',
   '...oRRRRo...',
   '..oRRttRRo..',
   '.oRRRttRRRo.',
   'oooooooooooo',
   'oRRRRRRRRRRo',
   'oRRttttttRRo',
   'oRRtRttRtRRo',
   'oRRttRRttRRo',
   'oRRtRttRtRRo',
   'oooooooooooo'],{o:'#3a2a1e',R:'#e8695a',t:'#fff3df'});
  var fence=[
   '...oo......oo...',
   '..oPPo....oPPo..',
   '.oPPPPo..oPPPPo.',
   '.oPPPpo..oPPPpo.',
   'ooPPPpooooPPPpoo',
   'RoPPPpoRRoPPPpoR',
   'roPPPporroPPPpor',
   'ooPPPpooooPPPpoo',
   '.oPPPpo..oPPPpo.',
   '.oPPPpo..oPPPpo.',
   'ooPPPpooooPPPpoo',
   'RoPPPpoRRoPPPpoR',
   'roPPPporroPPPpor',
   'ooPPPpooooPPPpoo',
   '.oPPPpo..oPPPpo.',
   '.oooooo..oooooo.'];
  ART.fence=draw(fence,{o:'#3a2a1e',P:'#fff6dc',p:'#e4d0a2',R:'#f6e6bd',r:'#d9c08c'});
  function tile(n,seed,cols,tufts,flowers){var c=document.createElement('canvas');c.width=c.height=n;var g=c.getContext('2d'),r=rnd(seed),i,x,y;
    for(i=0;i<tufts;i++){x=1+Math.floor(r()*(n-4));y=2+Math.floor(r()*(n-3));g.fillStyle=cols[i%2];g.fillRect(x,y,1,1);g.fillRect(x+1,y-1,1,1);g.fillRect(x+2,y,1,1)}
    for(i=0;i<flowers;i++){x=2+Math.floor(r()*(n-5));y=2+Math.floor(r()*(n-5));g.fillStyle=cols[2+i%2];g.fillRect(x,y-1,1,1);g.fillRect(x-1,y,1,1);g.fillRect(x+1,y,1,1);g.fillRect(x,y+1,1,1);g.fillStyle='#ffd960';g.fillRect(x,y,1,1)}
    return c.toDataURL('image/png')}
  ART.meadow=tile(48,7,['#b3dc86','#d6f3b0','#ffffff','#ffb5c8'],9,2);
  ART.tuft=tile(32,11,['#74bf4c','#b4e98a','#ffffff','#fff3a0'],7,1);
  (function(){var w=128,h=16,c=document.createElement('canvas');c.width=w;c.height=h;var g=c.getContext('2d');
    for(var x=0;x<w;x++){var t=x/w*Math.PI*2;
      var y1=Math.round(5+3*Math.sin(t)+1.5*Math.sin(t*3+1));g.fillStyle='#93d465';g.fillRect(x,y1,1,h-y1);g.fillStyle='#b9ec8a';g.fillRect(x,y1,1,1);
      var y2=Math.round(11+2*Math.sin(t*2+2)+1*Math.sin(t*5));g.fillStyle='#c6e99c';g.fillRect(x,y2,1,h-y2);g.fillStyle='#e0f7bd';g.fillRect(x,y2,1,1)}
    ART.hills=c.toDataURL('image/png')})();
  var rs=document.documentElement.style;
  rs.setProperty('--img-meadow','url('+ART.meadow+')');rs.setProperty('--img-tuft','url('+ART.tuft+')');
  rs.setProperty('--img-fence','url('+ART.fence+')');rs.setProperty('--img-hills','url('+ART.hills+')');
  $$('[data-art]').forEach(function(el){el.src=ART[el.dataset.art]});
}

/* ════════ 자료 ════════ */
var S,sel=new Set(),hist=[],fut=[],ui={q:'',f:'all',s:'year'},justMoved=[];
/* 자료는 교적부의 것 — 여기에는 아무것도 남기지 않는다. X = 교적부와 잇는 다리(js/cls.js의 MokEgg) */
var X=null,GID={},nextG=1,late=false;
try{X=window.parent!==window&&window.parent.MokEgg||null}catch(e){}
function gidOf(n){return GID['='+n]||(GID['='+n]='g'+(nextG++))}
function newGid(n){return GID['='+n]='g'+(nextG++)}   // 새로 만든 목장은 전에 쓰던 이름이어도 새 번호로
function pull(){
  var d=X.get();return {title:d.title,
    groups:d.groups.map(function(g){return {id:gidOf(g.name),name:g.name,note:g.note,txt:g.txt}}),
    people:d.people.map(function(p){return {id:p.id,name:p.name,year:p.year,sex:p.sex,status:p.keep?'B':p.isNew?'N':'J',isNew:p.isNew,memo:p.memo,post:p.post,groupId:p.group?gidOf(p.group):null,isLeader:p.role==='l',isSub:p.role==='s'}})};
}
function sig(s){return JSON.stringify([s.title,s.groups.map(function(g){return [g.name,g.note,g.txt]}),s.people.slice().sort(function(a,b){return a.id<b.id?-1:1}).map(function(p){return [p.id,p.name,p.year,p.sex,p.status,p.memo,p.post,p.groupId,p.isLeader,p.isSub]})])}
/* 다른 분이 고쳤거나 저장이 되돌려졌을 때: 새 편성으로. 내가 방금 바꾼 것과 같으면 그대로 둔다 */
function sync(force){if(drag){late=true;return}late=false;var n=pull();if(!force&&sig(n)===sig(S))return;S=n;hist=[];fut=[];render()}
/* 바뀐 것만 교적부에 */
function send(a,b){
  var ga={},gb={},A={},mv=[],sx=[];a.groups.forEach(function(g){ga[g.id]=g.name});b.groups.forEach(function(g){gb[g.id]=g.name});a.groups.forEach(function(g){if(GID['='+g.name]===g.id)delete GID['='+g.name]});b.groups.forEach(function(g){GID['='+g.name]=g.id});a.people.forEach(function(p){A[p.id]=p});
  b.people.forEach(function(p){var o=A[p.id];if(!o)return;var f=o.groupId?ga[o.groupId]:'',t=p.groupId?gb[p.groupId]:'';if(f!==t)mv.push({id:p.id,from:f,to:t});if(o.sex!==p.sex)sx.push({id:p.id,from:o.sex,to:p.sex})});
  function who(s,g,k){var r='';s.people.forEach(function(p){if(p.groupId===g.id&&p[k])r=p.id});return r}
  function rec(s,was){var o={title:s.title,posts:{},memo:{},keep:[]};s.people.forEach(function(p){if(p.post)o.posts[p.post]=p.id;if(p.memo)o.memo[p.id]=p.memo;if(p.status==='B'&&!p.groupId)o.keep.push(p.id)});o.groups=s.groups.map(function(g){return {was:was?ga[g.id]||'':g.name,n:g.name,m:g.note,l:who(s,g,'isLeader'),s:who(s,g,'isSub'),t:g.txt||''}});return o}
  saveMsg('저장하는 중');
  X.put(merge(rec(b,true),{base:rec(a),move:mv,sex:sx}))
   .then(function(ok){if(ok)saveMsg('교적부에 저장됨');else{saveMsg('저장하지 못했어요',true);sync(true);toast('교적부에 저장하지 못해 되돌렸어요. 인터넷을 확인하고 다시 해 주세요.')}});
}
function saveMsg(t,bad){var el=$('#saved');el.textContent=t;el.classList.toggle('bad',!!bad)}
function commit(fn,quiet){var before=JSON.stringify(S);fn();if(JSON.stringify(S)===before)return false;hist.push(before);if(hist.length>80)hist.shift();fut=[];send(JSON.parse(before),S);if(!quiet)render();else renderBar();return true}
function undo(){if(!hist.length)return;var b=S;fut.push(JSON.stringify(S));S=JSON.parse(hist.pop());sel.clear();send(b,S);render()}
function redo(){if(!fut.length)return;var b=S;hist.push(JSON.stringify(S));S=JSON.parse(fut.pop());sel.clear();send(b,S);render()}
function person(id){for(var i=0;i<S.people.length;i++)if(S.people[i].id===id)return S.people[i];return null}
function group(id){for(var i=0;i<S.groups.length;i++)if(S.groups[i].id===id)return S.groups[i];return null}

/* ════════ 그리기 ════════ */
function chip(p,opt){
  opt=opt||{};var role=opt.role||'',cls='chip '+p.status+' s'+(p.sex||'0')+(sel.has(p.id)?' sel':'')+(opt.row?' row':'')+(justMoved.indexOf(p.id)>=0?' pop':'');
  var tag=p.status==='N'?'<span class="tag">신입</span>':(p.status==='B'&&!opt.row?'<span class="tag">보관</span>':'');
  var sq=p.sex?'':'<span class="tag q">'+(opt.slim?'?':'성별?')+'</span>';
  var pt=p.post?'<span class="tag post">'+esc(p.post)+'</span>':'';
  var tip=label(p)+(p.post?' / '+p.post:'')+' / '+(p.sex?SXL[p.sex]:'성별 모름 (누르면 고르기)')+' / '+ST[p.status]+(p.memo?' / '+p.memo:'')+' (두 번 누르면 고치기)';
  var mt=opt.slim?'':(opt.memo!=null?opt.memo:p.memo),memo=mt?'<span class="memo">'+esc(mt)+'</span>':'';
  var body=opt.row?'<span class="txt"><span><span class="nm">'+esc(p.name)+'</span> <span class="yr">'+esc(p.year)+'</span>'+pt+sq+'</span>'+memo+'</span>'
    :'<span class="nm">'+esc(p.name)+'</span><span class="yr">'+esc(p.year)+'</span>'+pt+memo+tag+sq;
  var x='';
  return '<div class="'+cls+'" data-id="'+p.id+'" tabindex="0" role="button" aria-pressed="'+sel.has(p.id)+'" title="'+esc(tip)+'"><span class="spr '+avatar(p,role)+'"></span>'+body+x+'</div>';
}
function sexGroups(list,sorter){var g={M:[],F:[],U:[]};list.forEach(function(p){g[p.sex||'U'].push(p)});
  return ['M','F','U'].map(function(k){return {k:k,people:g[k].sort(sorter)}}).filter(function(x){return x.people.length})}
function mfCount(list){var c={M:0,F:0,U:0};list.forEach(function(p){c[p.sex||'U']++});return c}
function mfText(list){var c=mfCount(list);return '남 '+c.M+' / 여 '+c.F+(c.U?' / 모름 '+c.U:'')}
function mfHTML(list){var c=mfCount(list);return '<span class="mf"><i class="M">남 '+c.M+'</i><i class="F">여 '+c.F+'</i>'+(c.U?'<i class="U">모름 '+c.U+'</i>':'')+'</span>'}
function bySexYear(a,b){var o={M:0,F:1,'':2};return o[a.sex||'']-o[b.sex||'']||byYear(a,b)}
function keepKey(p){return (p.memo||'').split(',')[0].trim()}
function keepGroups(list){
  var map={},order=[];list.forEach(function(p){var k=keepKey(p);if(!map[k]){map[k]=[];order.push(k)}map[k].push(p)});
  var heads=order.filter(function(k){return k&&map[k].length>=2}).sort(function(a,b){return a.localeCompare(b,'ko')}),rest=[];
  order.forEach(function(k){if(heads.indexOf(k)<0)rest=rest.concat(map[k])});
  var out=heads.map(function(k){return {key:k,people:map[k].sort(bySexYear)}});
  if(rest.length)out.push({key:'',people:rest.sort(bySexYear)});
  return out;
}
function memoRest(p,key){return key?(p.memo||'').split(',').slice(1).join(',').trim():(p.memo||'')}
function renderBar(){
  var J=0,N=0,B=0,placed=0,target=0,leaders=0,subs=0,ng=S.groups.length;
  S.people.forEach(function(p){if(p.status==='B')B++;else{if(p.status==='N')N++;else J++;target++;if(p.groupId)placed++}if(p.groupId){if(p.isLeader)leaders++;else if(p.isSub)subs++}});
  $('#v1').textContent='전체 '+S.people.length+' (기존 '+J+', 신입 '+N+', 보관 '+B+')';
  $('#v2').textContent='리더 '+leaders+'/'+ng+', 부리더 '+subs+'/'+ng;
  $('#v3').textContent=placed+' / '+target+'명';
  $('#st1').classList.toggle('done',S.people.length>0);
  $('#st2').classList.toggle('done',S.groups.length>0&&leaders===S.groups.length);
  $('#st3').classList.toggle('done',target>0&&placed===target);
  $('#b-undo').disabled=!hist.length;$('#b-redo').disabled=!fut.length;
  S.groups.forEach(function(g){var el=$('.mok[data-gid="'+g.id+'"] .cnt');if(el)el.textContent=countText(g.id)});
}
function countText(gid){var n=0,nw=0;S.people.forEach(function(p){if(p.groupId===gid){n++;if(p.status==='N')nw++}});return n+'명'+(nw?' (신입 '+nw+')':'')}
function render(){
  closeSexPop();
  document.documentElement.style.setProperty('--t0',-(Math.round(performance.now())%12000)+'ms');
  var keepScroll={pool:$('#pool').scrollTop,keep:$('#keep').scrollTop};
  if(document.activeElement!==$('#sheet-title'))$('#sheet-title').value=S.title;
  // 대기 명단
  var free=S.people.filter(function(p){return !p.groupId&&p.status!=='B'});
  var shown=free.filter(function(p){return ui.f==='all'||p.status===ui.f});
  $('#pool-cnt').textContent=free.length+'명';
  $('#pool').innerHTML=shown.length?sexGroups(shown,ui.s==='name'?byName:byYear).map(function(x){return '<div class="sub-h"><i class="sxd '+x.k+'"></i>'+SXL[x.k]+' '+x.people.length+'명'+(x.k==='U'?' (이름표를 누르면 고를 수 있어요)':'')+'</div>'+x.people.map(function(p){return chip(p,{x:true})}).join('')}).join(''):
    '<p class="empty">'+(free.length?'이 구분에는 남은 사람이 없어요.':(S.people.length?'모두 반에 들어갔어요.':'명단이 비어 있어요. 교적부에 청년부 카드가 생기면 여기에 나와요.'))+'</p>';
  // 보관함
  var kept=S.people.filter(function(p){return !p.groupId&&p.status==='B'});
  $('#keep-cnt').textContent=kept.length+'명';
  $('#keep').innerHTML=kept.length?keepGroups(kept).map(function(g,i){return (g.key||i?'<div class="sub-h">'+esc(g.key||'그 밖')+' '+g.people.length+'명</div>':'')+g.people.map(function(p){return chip(p,{row:true,x:true,memo:memoRest(p,g.key)})}).join('')}).join(''):'<p class="empty">보관 중인 사람이 없어요. 이름표를 여기로 끌어다 놓으면 ‘보관’이 됩니다.</p>';
  // 목장
  $('#groups').innerHTML=S.groups.map(function(g){
    var mem=S.people.filter(function(p){return p.groupId===g.id}),lead=null,sub=null;
    mem.forEach(function(p){if(p.isLeader)lead=p;else if(p.isSub)sub=p});
    var rest=mem.filter(function(p){return p!==lead&&p!==sub}).sort(byYear);
    return '<article class="mok" data-gid="'+g.id+'" data-drop="group:'+g.id+'">'
      +'<div class="sign"><input class="mok-name" value="'+esc(g.name)+'" maxlength="16" aria-label="목장 이름" autocomplete="off"><span class="cnt">'+countText(g.id)+'</span><button class="xbtn" data-delg="'+g.id+'" title="이 목장 없애기" aria-label="'+esc(g.name)+' 없애기">×</button></div>'
      +'<div class="mok-leader">'
      +'<div class="slot" data-drop="leader:'+g.id+'"><span class="lb"><img alt="" src="'+ART.crown+'">리더</span>'+(lead?chip(lead,{role:'L',slim:true}):'<span class="ph">'+(g.txt?esc(g.txt):'끌어다 놓기')+'</span>')+'</div>'
      +'<div class="slot" data-drop="sub:'+g.id+'"><span class="lb"><img alt="" src="'+ART.crown2+'">부리더</span>'+(sub?chip(sub,{role:'S',slim:true}):'<span class="ph">끌어다 놓기</span>')+'</div>'
      +'</div>'
      +'<div class="mok-field">'+(rest.length?sexGroups(rest,byYear).map(function(x){return '<div class="sexrow"><span class="sxl '+x.k+'" title="'+SXL[x.k]+'">'+(x.k==='U'?'?':SXL[x.k])+'</span><div class="sxc">'+x.people.map(function(p){return chip(p)}).join('')+'</div></div>'}).join(''):'<p class="ph">목원을 여기로 끌어다 놓으세요</p>')
      +'</div>'
      +'<label class="mok-note"><span>비고</span>'+mfHTML(mem)+'<input value="'+esc(g.note)+'" maxlength="60" placeholder="모임 요일, 장소 등" autocomplete="off" data-note="'+g.id+'"></label>'
      +'</article>';
  }).join('')+'<button class="mok-add" data-act="addgroup"><span><b>＋</b>목장 추가</span></button>';
  $('#pool').scrollTop=keepScroll.pool;$('#keep').scrollTop=keepScroll.keep;
  justMoved=[];
  applySearch();renderSel();renderBar();
}
function applySearch(){
  var q=ui.q.trim();
  $$('.chip[data-id]').forEach(function(el){if(el.closest('.ghost')||el.closest('.modal'))return;var p=person(el.dataset.id);if(!p)return;
    var hit=!q||p.name.indexOf(q)>=0||(p.memo||'').indexOf(q)>=0||(p.post||'').indexOf(q)>=0;
    var inPool=!!el.closest('#pool');el.classList.toggle('gone',inPool&&!hit);el.classList.toggle('dim',!inPool&&!hit)});
}
function renderSel(){
  sel.forEach(function(id){if(!person(id))sel.delete(id)});
  var n=sel.size;document.body.classList.toggle('has-sel',n>0);
  $$('.chip[data-id]').forEach(function(el){var on=sel.has(el.dataset.id);el.classList.toggle('sel',on);el.setAttribute('aria-pressed',on)});
  if(!n){$('#selbar').innerHTML='';return}
  var first=person(sel.values().next().value);
  $('#selbar').innerHTML='<span><b>'+(n===1?esc(label(first)):n+'명')+'</b> 고름</span>'+(n>1?'<span class="hint">그중 하나를 끌면 함께 옮겨져요</span>':'')
    +(n===1?'<button class="btn s y" data-act="edit-sel">고치기</button>':'')+'<button class="btn s" data-act="clear-sel">고르기 취소</button>';
}

/* ════════ 옮기기 ════════ */
function home(p){return p.isNew?'N':'J'}
function moveTo(ids,target){
  var kind=target.split(':')[0],gid=target.split(':')[1];
  var ps=ids.map(person).filter(Boolean);if(!ps.length)return;
  if((kind==='leader'||kind==='sub')&&ps.length>1){toast('리더·부리더 칸에는 한 명씩만 놓을 수 있어요.');return}
  var toB=0,fromB=0;
  var ok=commit(function(){ps.forEach(function(p){
    if(kind==='pool'){p.groupId=null;p.isLeader=false;p.isSub=false;if(p.status==='B'){p.status=home(p);fromB++}}
    else if(kind==='keep'){p.groupId=null;p.isLeader=false;p.isSub=false;if(p.status!=='B'){p.status='B';toB++}}
    else if(kind==='group'){if(p.status==='B')p.status=home(p);p.groupId=gid;p.isLeader=false;p.isSub=false}
    else{var key=kind==='leader'?'isLeader':'isSub',other=kind==='leader'?'isSub':'isLeader',cur=null;
      S.people.forEach(function(o){if(o.groupId===gid&&o[key]&&o!==p)cur=o});
      // 같은 목장의 리더와 부리더를 서로의 칸에 놓으면 자리 바꾸기, 아니면 원래 있던 사람은 목원으로
      if(cur){cur[key]=false;if(p.groupId===gid&&p[other])cur[other]=true}
      if(p.status==='B')p.status=home(p);if(kind==='leader')group(gid).txt='';p.groupId=gid;p[key]=true;p[other]=false}
  });justMoved=ids.slice();sel.clear()});
  if(!ok){sel.clear();renderSel();return}
  if(toB)toast((toB===1?esc(ps[0].name)+' 님을':toB+'명을')+' ‘보관’으로 바꿨어요.',true);
  else if(fromB)toast((fromB===1?esc(ps[0].name)+' 님을':fromB+'명을')+' 보관에서 꺼냈어요.',true);
  else if(kind==='leader'||kind==='sub'){toast(esc(ps[0].name)+' 님이 '+esc(group(gid).name)+(kind==='sub'?' 부리더':' 리더')+'가 됐어요.');fanfare(gid,kind)}
}
function fanfare(gid,kind){
  if(matchMedia('(prefers-reduced-motion:reduce)').matches)return;
  var small=kind==='sub',strip=$('.slot[data-drop="'+kind+':'+gid+'"]'),c=strip&&strip.querySelector('.chip');if(!c)return;
  strip.classList.add('cheer');
  var r=c.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+6,fx=document.createElement('div');fx.className='fx';document.body.appendChild(fx);
  var cols=['#ffd960','#ff9db5','#5aaef0','#8fdc5c','#ffffff','#ee6b5b'],i;
  var n=small?9:16;
  for(i=0;i<n;i++){var d=document.createElement('i'),a=-Math.PI*(0.14+0.72*(i+Math.random())/n),v=(small?30:40)+Math.random()*(small?30:44),dx=Math.cos(a)*v*1.6,dy=Math.sin(a)*v,z=i%3?6:9;
    d.style.cssText='left:'+(cx-3)+'px;top:'+cy+'px;width:'+z+'px;height:'+z+'px;background:'+cols[i%cols.length];fx.appendChild(d);
    d.animate([{transform:'translate(0,0)',opacity:1},{transform:'translate('+dx*.75+'px,'+dy+'px)',opacity:1,offset:.42},{transform:'translate('+dx+'px,'+(dy+64)+'px)',opacity:0}],{duration:850+Math.random()*250,easing:'steps(11,end)',fill:'forwards'})}
  if(!small)[-1,1].forEach(function(sd){
    var t=document.createElement('img');t.src=ART.trumpet;t.alt='';t.style.cssText='width:36px;height:21px;left:'+(sd<0?r.left-30:r.right-6)+'px;top:'+(r.top-24)+'px';fx.appendChild(t);
    var m=sd<0?'scaleX(-1) ':'';
    t.animate([{transform:m+'translateY(8px)',opacity:0},{transform:m+'translateY(0)',opacity:1,offset:.12},{transform:m+'translateY(-3px)',offset:.3},{transform:m+'translateY(0)',offset:.48},{transform:m+'translateY(-3px)',offset:.66},{transform:m+'translateY(0)',opacity:1,offset:.84},{transform:m+'translateY(0)',opacity:0}],{duration:1050,easing:'steps(14,end)',fill:'forwards'});
    for(var k=0;k<2;k++){var nt=document.createElement('img');nt.src=ART.note;nt.alt='';nt.style.cssText='width:12px;height:14px;left:'+(sd<0?r.left-38:r.right+28)+'px;top:'+(r.top-30)+'px';fx.appendChild(nt);
      nt.animate([{transform:'translate(0,0)',opacity:0},{opacity:1,offset:.2},{transform:'translate('+sd*(14+k*10)+'px,'+(-22-k*8)+'px)',opacity:0}],{duration:700,delay:160+k*260,easing:'steps(7,end)',fill:'both'})}
  });
  setTimeout(function(){fx.remove();strip.classList.remove('cheer')},1300);
}

var drag=null,eatClick=false,raf=0,touch=null;
function cancelDrag(){if(touch){clearTimeout(touch.timer);touch=null}if(!drag)return;if(drag.ghost)drag.ghost.remove();$$('.lift').forEach(function(e){e.classList.remove('lift')});$$('.over').forEach(function(e){e.classList.remove('over')});document.body.classList.remove('dragging');cancelAnimationFrame(raf);drag=null;if(late)setTimeout(sync,0)}
function zoneAt(x,y){var el=document.elementFromPoint(x,y);return el&&el.closest?el.closest('[data-drop]'):null}
function beginDrag(){
  drag.on=true;drag.ids=sel.has(drag.id)?Array.from(sel):[drag.id];drag.was={};drag.hold=holders();drag.ids.forEach(function(id){drag.was[id]=placeOf(person(id))});
  var g=document.createElement('div');g.className='ghost';g.innerHTML=drag.el.outerHTML+(drag.ids.length>1?'<span class="n">'+drag.ids.length+'명</span>':'');
  g.querySelector('.chip').classList.remove('sel','dim','pop','row');document.body.appendChild(g);drag.ghost=g;
  drag.ids.forEach(function(id){var el=$('.chip[data-id="'+id+'"]');if(el)el.classList.add('lift')});
  document.body.classList.add('dragging');
  (function loop(){if(!drag||!drag.on)return;var m=64,y=drag.py,d=0,mt=topH+56;if(y<mt)d=-Math.ceil((mt-y)/5);else if(y>innerHeight-m)d=Math.ceil((y-(innerHeight-m))/5);if(d)scrollBy(0,d);raf=requestAnimationFrame(loop)})();
}
function trackDrag(x,y){
  drag.py=y;drag.ghost.style.transform='translate('+(x-18)+'px,'+(y-20)+'px)';
  var z=zoneAt(x,y);if(z!==drag.zone){if(drag.zone)drag.zone.classList.remove('over');if(z)z.classList.add('over');drag.zone=z}
}
/* 끄는 동안 온 다른 분의 변경을 먼저 반영하고, 집을 때와 자리가 같은 사람만 옮긴다 */
function holders(){var h={};S.groups.forEach(function(g){h['leader:'+g.id]=g.txt||''});S.people.forEach(function(p){if(p.isLeader)h['leader:'+p.groupId]=p.id;if(p.isSub)h['sub:'+p.groupId]=p.id});return h}
function placeOf(p){return p?[p.groupId||'',p.isLeader?1:0,p.isSub?1:0,p.status==='B'?1:0].join():''}
function dropDrag(x,y){
  var z=zoneAt(x,y),to=z&&z.dataset.drop,ids=drag.ids,was=drag.was,hold=drag.hold,wait=late;late=false;cancelDrag();if(wait)sync();if(!to)return;
  var ok=ids.filter(function(id){return person(id)&&placeOf(person(id))===was[id]}),g=to.split(':')[1];
  if(g&&!group(g)){toast('그 사이 없어진 목장이에요.');return}
  if(/^(leader|sub):/.test(to)&&(hold[to]||'')!==(holders()[to]||'')){toast('그 사이 다른 분이 이 칸을 정했어요. 바뀐 화면을 보고 다시 놓아 주세요.');return}
  if(ok.length<ids.length)toast((ids.length-ok.length)+'명은 그 사이 다른 분이 옮겨서 그대로 두었어요.');if(ok.length)moveTo(ok,to)}
function chipAt(e){var c=e.target.closest&&e.target.closest('.chip[data-id]');return c&&!c.closest('.modal')&&!e.target.closest('.cx')?c:null}
/* 마우스 */
document.addEventListener('pointerdown',function(e){
  if(e.pointerType==='touch')return;if(drag)cancelDrag();if(e.button!==0)return;
  var c=chipAt(e);if(c)drag={id:c.dataset.id,el:c,x:e.clientX,y:e.clientY,on:false,py:e.clientY};
});
document.addEventListener('pointermove',function(e){
  if(!drag||e.pointerType==='touch')return;
  if(!drag.on){if(Math.abs(e.clientX-drag.x)+Math.abs(e.clientY-drag.y)<7)return;beginDrag()}
  trackDrag(e.clientX,e.clientY);
});
document.addEventListener('pointerup',function(e){
  if(!drag||e.pointerType==='touch')return;
  if(!drag.on){drag=null;return}
  eatClick=true;setTimeout(function(){eatClick=false},0);dropDrag(e.clientX,e.clientY);
});
document.addEventListener('pointercancel',function(e){if(e.pointerType!=='touch')cancelDrag()});
window.addEventListener('blur',cancelDrag);
/* 터치 화면: 이름표를 꾹 누른 채로 끌기 */
document.addEventListener('touchstart',function(e){
  if(touch||drag)cancelDrag();if(e.touches.length!==1)return;var c=chipAt(e);if(!c)return;var t=e.touches[0];
  touch={x:t.clientX,y:t.clientY,timer:setTimeout(function(){if(!touch)return;touch.timer=0;drag={id:c.dataset.id,el:c,x:touch.x,y:touch.y,on:false,py:touch.y};beginDrag();trackDrag(touch.x,touch.y);if(navigator.vibrate)navigator.vibrate(10)},300)};
},{passive:true});
document.addEventListener('touchmove',function(e){
  if(!touch)return;var t=e.touches[0];
  if(touch.timer){if(Math.abs(t.clientX-touch.x)+Math.abs(t.clientY-touch.y)>10){clearTimeout(touch.timer);touch=null}return}
  e.preventDefault();if(drag&&drag.on)trackDrag(t.clientX,t.clientY);
},{passive:false});
document.addEventListener('touchend',function(e){
  if(!touch)return;if(touch.timer){clearTimeout(touch.timer);touch=null;return}
  var t=e.changedTouches[0];touch=null;e.preventDefault();if(drag&&drag.on)dropDrag(t.clientX,t.clientY);
},{passive:false});
document.addEventListener('touchcancel',cancelDrag);
document.addEventListener('contextmenu',function(e){if(touch)e.preventDefault()});

/* ════════ 누르기 ════════ */
function toggleSel(id){if(sel.has(id))sel.delete(id);else sel.add(id);renderSel()}
var pend=null;
function chipClick(id){
  if(pend&&pend.id===id){clearTimeout(pend.timer);pend=null;editPerson(id);return}
  if(pend){clearTimeout(pend.timer);var was=pend.id;pend=null;single(was)}
  pend={id:id,timer:setTimeout(function(){pend=null;single(id)},260)};
}
function single(id){var q=person(id);if(q&&!q.sex)sexPop(id);else toggleSel(id)}
function closeSexPop(){var e=$('.sexpop');if(e)e.remove()}
function sexPop(id){
  closeSexPop();var p=person(id),c=$('.chip[data-id="'+id+'"]');if(!p||!c)return;
  var r=c.getBoundingClientRect(),d=document.createElement('div');d.className='sexpop';d.setAttribute('role','dialog');d.setAttribute('aria-label',p.name+' 성별 고르기');
  d.innerHTML='<span>'+esc(p.name)+' 성별</span><button class="btn s m" data-sex="M">남</button><button class="btn s f" data-sex="F">여</button>';
  document.body.appendChild(d);
  var w=d.offsetWidth,h=d.offsetHeight,x=Math.min(Math.max(8,r.left),innerWidth-w-8),y=r.bottom+8;if(y+h>innerHeight-8)y=r.top-h-8;
  d.style.left=x+'px';d.style.top=y+'px';
  d.addEventListener('click',function(e){var b=e.target.closest('[data-sex]');if(!b)return;var v=b.dataset.sex;closeSexPop();commit(function(){var q=person(id);if(q){q.sex=v;justMoved=[id]}})});
  d.querySelector('button').focus({preventScroll:true});
}
document.addEventListener('pointerdown',function(e){if(!e.target.closest('.sexpop'))closeSexPop()},true);
addEventListener('scroll',closeSexPop,true);addEventListener('resize',closeSexPop);
document.addEventListener('click',function(e){
  if(eatClick){e.preventDefault();return}
  var t=e.target,b;
  if((b=t.closest('[data-delg]'))){delGroup(b.dataset.delg);return}
  if((b=t.closest('[data-act]'))){act(b.dataset.act,b);return}
  if((b=t.closest('#flt button'))){ui.f=b.dataset.f;$$('#flt button').forEach(function(x){x.classList.toggle('on',x===b)});render();return}
  if((b=t.closest('#srt button'))){ui.s=b.dataset.s;$$('#srt button').forEach(function(x){x.classList.toggle('on',x===b)});render();return}
  if((b=t.closest('.chip[data-id]'))&&!b.closest('.modal')){chipClick(b.dataset.id);return}
});
document.addEventListener('keydown',function(e){
  var inField=/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
  if(e.key==='Escape'){if($('.sexpop')){closeSexPop();return}if($('.ov')){closeModal();return}if(drag){cancelDrag();return}if(sel.size){sel.clear();renderSel()}return}
  if($('.ov'))return;
  if((e.ctrlKey||e.metaKey)&&!inField){var k=e.key.toLowerCase();if(k==='z'&&!e.shiftKey){e.preventDefault();undo()}else if(k==='y'||(k==='z'&&e.shiftKey)){e.preventDefault();redo()}return}
  var c=e.target.closest&&e.target.closest('.chip[data-id]');
  if(c&&(e.key==='Enter'||e.key===' ')){e.preventDefault();var id=c.dataset.id;if(e.key==='Enter'&&e.shiftKey){editPerson(id)}else{single(id);var n=$('.chip[data-id="'+id+'"]');n&&n.focus()}}
});
$('#q').addEventListener('input',function(){ui.q=this.value;applySearch()});
$('#sheet-title').addEventListener('change',function(){var v=this.value.trim()||'목장 편성표';this.value=v;commit(function(){S.title=v},true)});
$('#groups').addEventListener('change',function(e){
  var t=e.target,m=t.closest('.mok');if(!m)return;var g=group(m.dataset.gid);if(!g)return;
  if(t.classList.contains('mok-name')){var v=t.value.trim().replace(/\|/g,'')||g.name;if(S.groups.some(function(o){return o!==g&&o.name===v})){toast('‘'+esc(v)+'’은 이미 있는 이름이에요.');v=g.name}t.value=v;commit(function(){g.name=v},true)}
  else if(t.dataset.note){commit(function(){g.note=t.value.trim()},true)}
});
$('#groups').addEventListener('keydown',function(e){if(e.key==='Enter'&&e.target.tagName==='INPUT')e.target.blur()});

function act(a){
  if(a==='home')X.close();
  else if(a==='addgroup')commit(function(){var n=S.groups.length+1;while(S.groups.some(function(g){return g.name===n+'목장'}))n++;S.groups.push({id:newGid(n+'목장'),name:n+'목장',note:'',txt:''})});
  else if(a==='undo')undo();else if(a==='redo')redo();
  else if(a==='print')printModal();else if(a==='copy')copyModal();
  else if(a==='save')saveFile();else if(a==='load')$('#file').click();
  else if(a==='tidy')tidyModal();else if(a==='help')helpModal();
  else if(a==='clear-sel'){sel.clear();renderSel()}
  else if(a==='edit-sel'){var id=sel.values().next().value;editPerson(id)}
}
function delGroup(gid){
  var g=group(gid);if(!g)return;var n=S.people.filter(function(p){return p.groupId===gid}).length;
  var go=function(){commit(function(){S.people.forEach(function(p){if(p.groupId===gid){p.groupId=null;p.isLeader=false;p.isSub=false}});S.groups=S.groups.filter(function(x){return x.id!==gid})});toast(esc(g.name)+'을(를) 없앴어요.',true)};
  if(!n){go();return}
  confirmBox(g.name+' 없애기','<b>'+esc(g.name)+'</b>을(를) 없앨까요? 안에 있던 '+n+'명은 원래 있던 명단으로 돌아갑니다.','없애기',go);
}

/* ════════ 알림·창 ════════ */
function toast(html,withUndo){
  var t=document.createElement('div');t.className='toast';t.innerHTML='<span>'+html+'</span>'+(withUndo?'<button>되돌리기</button>':'');
  if(withUndo)t.querySelector('button').onclick=function(){undo();t.remove()};
  $('#toast').appendChild(t);while($('#toast').children.length>3)$('#toast').firstChild.remove();
  setTimeout(function(){t.remove()},withUndo?6000:3200);
}
var lastFocus=null;
function closeModal(){var o=$('.ov');if(o){o.remove();if(lastFocus&&document.contains(lastFocus))lastFocus.focus()}}
function modal(title,body,opt){
  opt=opt||{};closeModal();lastFocus=document.activeElement;
  var o=document.createElement('div');o.className='ov';
  o.innerHTML='<div class="modal'+(opt.wide?' wide':'')+'" role="dialog" aria-modal="true" aria-label="'+esc(title)+'"><div class="sign"><h2>'+esc(title)+'</h2><span class="sp"></span><button class="xbtn" data-close aria-label="닫기">×</button></div><div class="modal-body">'+body+'</div></div>';
  document.body.appendChild(o);
  o.addEventListener('pointerdown',function(e){if(e.target===o&&!opt.sticky)closeModal()});
  o.querySelector('[data-close]').onclick=closeModal;
  o.addEventListener('keydown',function(e){if(e.key!=='Tab')return;var f=$$('button:not(:disabled),input:not([type=hidden]),textarea,select',o).filter(function(x){return x.offsetParent!==null});if(!f.length)return;
    var a=f[0],z=f[f.length-1];if(e.shiftKey&&document.activeElement===a){e.preventDefault();z.focus()}else if(!e.shiftKey&&document.activeElement===z){e.preventDefault();a.focus()}});
  var f=o.querySelector('[data-first]')||o.querySelector('.modal-body input,.modal-body textarea,.modal-body button');if(f)f.focus();
  return o;
}
function confirmBox(title,html,okLabel,fn){
  var o=modal(title,'<p style="line-height:24px;margin-bottom:14px">'+html+'</p><div class="acts"><button class="btn" data-no>그만두기</button><button class="btn r" data-yes data-first>'+esc(okLabel)+'</button></div>');
  o.querySelector('[data-no]').onclick=closeModal;o.querySelector('[data-yes]').onclick=function(){closeModal();fn()};
}
function postRadios(name,val){
  return '<div class="radios">'+[''].concat(POSTS).map(function(v){
    return '<label><input type="radio" name="'+name+'" value="'+v+'"'+((val||'')===v?' checked':'')+'><span>'+(v||'없음')+'</span></label>'}).join('')+'</div>';
}
function keepRadios(name,on){
  return '<div class="radios">'+[['','편성할 사람',ART.icoJ],['B','보관함',ART.icoKeep]].map(function(a){
    return '<label><input type="radio" name="'+name+'" value="'+a[0]+'"'+((on?'B':'')===a[0]?' checked':'')+'><span><img alt="" src="'+a[2]+'">'+a[1]+'</span></label>'}).join('')+'</div>';
}
function editPerson(id){
  var p=person(id);if(!p)return;
  var held=POSTS.map(function(v){var h=null;S.people.forEach(function(o){if(o.post===v&&o.id!==id)h=o});return h?v+' '+h.name:''}).filter(Boolean);
  var where=p.groupId?group(p.groupId).name+(p.isLeader?' 리더':p.isSub?' 부리더':''):(p.status==='B'?'보관함':'대기 명단');
  var x00={st:p.status==='B'?'B':'',post:p.post||'',memo:p.memo||''};
  var o=modal('이름표 고치기','<form id="f-ed" autocomplete="off">'
   +'<div class="frow"><span class="lbl">이름</span><b>'+esc(label(p))+'</b><span class="small muted">'+(p.sex?SXL[p.sex]:'성별 모름')+' / '+(p.isNew?'신입생':'재적')+' / '+esc(where)+'</span></div>'
   +'<div class="frow"><span class="lbl">구분</span>'+keepRadios('e-st',p.status==='B')+'</div>'
   +'<div class="frow"><span class="lbl">임원</span>'+postRadios('e-post',p.post)+'</div>'+(held.length?'<p class="note">지금 맡은 사람: '+esc(held.join(', '))+'. 같은 직분을 고르면 이 사람에게로 옮겨집니다.</p>':'')
   +'<div class="frow"><label for="e-memo">메모</label><input class="in" id="e-memo" maxlength="60" value="'+esc(p.memo)+'" placeholder="예: 5월 입대" data-first></div>'
   +'<p class="note">이름, 생일, 성별은 교적 카드에서 고칩니다.</p>'
   +'<div class="acts"><button type="button" class="btn" data-x>닫기</button><button class="btn y">고친 내용 저장</button></div></form>',{sticky:true});
  o.querySelector('[data-x]').onclick=closeModal;
  $('#f-ed',o).onsubmit=function(e){e.preventDefault();
    var x0=x00,clash=0,st=$('input[name="e-st"]:checked',o).value,post=$('input[name="e-post"]:checked',o).value,memo=$('#e-memo',o).value.trim(),from='',name=p.name;
    closeModal();var same=function(k,v,now){if(v===x0[k])return false;if(now!==x0[k]&&now!==v){clash++;return false}return true};   // 고친 칸만. 열어 둔 사이 다른 분이 같은 칸을 바꾸었으면 그대로 둔다
    commit(function(){var q=person(id);if(!q)return;var cs=same('st',st==='B'?'B':'',q.status==='B'?'B':''),cp=same('post',post,q.post||''),cm=same('memo',memo,q.memo||'');justMoved=[id];if(!cs);else if(st==='B'){q.status='B';q.groupId=null;q.isLeader=q.isSub=false}else if(q.status==='B')q.status=home(q);if(cm)q.memo=memo;if(!cp)return;
      if(post)S.people.forEach(function(x){if(x.id!==id&&x.post===post){x.post='';from=x.name}});   // 직분마다 한 사람: 전에 맡던 사람에게서 옮김
      q.post=post});
    if(clash)toast('그 사이 다른 분이 바꾼 '+clash+'칸은 그대로 두었어요.');else if(from)toast(post+iga(post)+' '+esc(from)+' 님에서 '+esc(name)+' 님으로 옮겨졌어요.',true)};
}

/* 내보내기 */
function pPost(p){return p&&p.post?' <small>'+esc(p.post)+'</small>':''}
function pName(p,withMemo){var inside=[p.year,withMemo?p.memo:''].filter(Boolean).join(', ');return esc(p.name)+(inside?'('+esc(inside)+')':'')}
function buildPrint(opt){
  var J=0,N=0,B=0;S.people.forEach(function(p){if(p.status==='B')B++;else if(p.status==='N')N++;else J++});
  var d=new Date(),rows='';
  S.groups.forEach(function(g){
    var mem=S.people.filter(function(p){return p.groupId===g.id}),lead=null,sub=null;mem.forEach(function(p){if(p.isLeader)lead=p;else if(p.isSub)sub=p});
    var rest=mem.filter(function(p){return p!==lead&&p!==sub}).sort(byYear);
    rows+='<tr><td class="pg"><b>'+esc(g.name)+'</b><br><span class="nw">리더: '+(lead?pName(lead,opt.memo):esc(g.txt||''))+'</span>'+pPost(lead)+'<br><span class="nw">부리더: '+(sub?pName(sub,opt.memo):'')+'</span>'+pPost(sub)+'</td><td class="pm">'
      +(sexGroups(rest,byYear).map(function(x){return '<div class="psx"><b>'+(x.k==='U'?'미정':SXL[x.k])+'</b> '+x.people.map(function(p){return '<span>'+pName(p,opt.memo)+pPost(p)+(p.status==='N'?' <small>신입</small>':(p.status==='B'?' <small>보관</small>':''))+'</span>'}).join(' ')+'</div>'}).join('')||'&nbsp;')
      +'</td><td class="pn">'+(mem.length?'<div class="pmf">'+mfText(mem)+'</div>':'')+esc(g.note)+'</td></tr>';
  });
  if(opt.free){var free=S.people.filter(function(p){return !p.groupId&&p.status!=='B'}).sort(byYear);
    if(free.length)rows+='<tr><td class="pg"><b>아직 반이 없는 사람</b><br>'+free.length+'명</td><td class="pm" colspan="2">'+free.map(function(p){return '<span>'+pName(p,opt.memo)+pPost(p)+(p.status==='N'?' <small>신입</small>':'')+'</span>'}).join(' ')+'</td></tr>'}
  if(opt.keep){var kept=S.people.filter(function(p){return !p.groupId&&p.status==='B'});
    if(kept.length)rows+='<tr><td class="pg"><b>보관</b><br>'+kept.length+'명</td><td class="pk" colspan="2"><div class="pkc">'+(opt.memo?keepGroups(kept):[{key:'',people:kept.sort(bySexYear)}]).map(function(g,i){
      return (g.key||i?'<b>'+esc(g.key||'그 밖')+' '+g.people.length+'명</b>':'')+g.people.map(function(p){var m=opt.memo?memoRest(p,g.key):'';return '<div>'+esc(label(p))+pPost(p)+(m?' <small>'+esc(m)+'</small>':'')+'</div>'}).join('')}).join('')+'</div></td></tr>'}
  $('#print-area').innerHTML='<h1>'+esc(S.title)+'</h1><p class="psub">전체 '+S.people.length+'명 (기존 '+J+', 신입 '+N+', 보관 '+B+') / '+d.getFullYear()+'. '+(d.getMonth()+1)+'. '+d.getDate()+'. 기준</p>'
    +'<table><thead><tr><th style="width:20%">목장</th><th>목원</th><th style="width:17%">비고</th></tr></thead><tbody>'+rows+'</tbody></table>';
}
function printModal(){
  var o=modal('표로 인쇄','<label class="ck"><input type="checkbox" id="p-keep" checked><span>보관 명단도 넣기</span></label>'
   +'<label class="ck"><input type="checkbox" id="p-free" checked><span>아직 반이 없는 사람도 넣기</span></label>'
   +'<label class="ck"><input type="checkbox" id="p-memo" checked><span>이름 옆에 메모도 넣기 (예: 5월 입대)</span></label>'
   +'<p class="note">A4 한 장짜리 표로 나옵니다. 인쇄 창에서 ‘PDF로 저장’을 고르면 파일로 남길 수 있어요.</p>'
   +'<div class="acts"><button class="btn" data-x>닫기</button><button class="btn g" data-go-print data-first>인쇄하기</button></div>');
  o.querySelector('[data-x]').onclick=closeModal;
  o.querySelector('[data-go-print]').onclick=function(){buildPrint({keep:$('#p-keep',o).checked,free:$('#p-free',o).checked,memo:$('#p-memo',o).checked});closeModal();setTimeout(function(){window.print()},60)};
}
function one(p){return S.people.some(function(o){return o!==p&&o.name===p.name})?label(p):p.name}
function buildText(){
  var t='['+S.title+']\n',po=POSTS.map(function(v){var h=null;S.people.forEach(function(p){if(p.post===v)h=p});return h?v+' '+one(h):''}).filter(Boolean);if(po.length)t+=po.join(', ')+'\n';
  S.groups.forEach(function(g){var mem=S.people.filter(function(p){return p.groupId===g.id}),lead=null,sub=null;mem.forEach(function(p){if(p.isLeader)lead=p;else if(p.isSub)sub=p});
    var rest=mem.filter(function(p){return p!==lead&&p!==sub}).sort(byYear),heads=[lead?'리더: '+one(lead):g.txt?'리더: '+g.txt:'',sub?'부리더: '+one(sub):''].filter(Boolean).join(', ');
    t+='\n■ '+g.name+(heads?' ('+heads+')':'')+' '+mem.length+'명'+(mem.length?' ('+mfText(mem)+')':'')+'\n'
      +(sexGroups(rest,byYear).map(function(x){return (x.k==='U'?'미정':SXL[x.k])+': '+x.people.map(function(p){return label(p)+(p.status==='N'?' 신입':'')}).join(', ')}).join('\n')||'(아직 없음)')+'\n'+(g.note?'※ '+g.note+'\n':'')});
  var free=S.people.filter(function(p){return !p.groupId&&p.status!=='B'});
  if(free.length)t+='\n(아직 반이 없는 사람 '+free.length+'명)\n';
  return t;
}
function copyModal(){
  var o=modal('글로 복사','<p class="note">카카오톡이나 문자에 붙여 넣기 좋은 글입니다. 보관 명단은 넣지 않았어요(임원을 맡은 분은 맨 위 임원 줄에 나와요). 여기서 고친 뒤 복사해도 됩니다.</p>'
   +'<textarea class="in" id="c-text" style="min-height:260px" data-first>'+esc(buildText())+'</textarea>'
   +'<div class="acts"><button class="btn" data-x>닫기</button><button class="btn y" data-cp>복사하기</button></div>',{wide:true,sticky:true});
  o.querySelector('[data-x]').onclick=closeModal;
  o.querySelector('[data-cp]').onclick=function(){var ta=$('#c-text',o),done=function(){toast('복사했어요. 붙여 넣기만 하면 됩니다.')};
    if(navigator.clipboard&&window.isSecureContext){navigator.clipboard.writeText(ta.value).then(done,function(){ta.select();document.execCommand('copy');done()})}
    else{ta.select();document.execCommand('copy');done()}};
}
function saveFile(){
  var d=new Date(),pad=function(n){return (n<10?'0':'')+n},name='목장편성_'+d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())+'.json';
  var blob=new Blob([JSON.stringify({app:'mokjang',v:1,from:'gyojeok',savedAt:d.toISOString(),title:S.title,groups:S.groups,people:S.people},null,1)],{type:'application/json'});
  var a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(a.href)},2000);
  toast('‘'+name+'’ 파일로 저장했어요. 이름이 들어 있으니 잘 보관해 주세요.');
}
$('#file').addEventListener('change',function(){
  var f=this.files[0];this.value='';if(!f)return;var r=new FileReader();
  r.onload=function(){var d;try{d=JSON.parse(r.result);if(!d||!Array.isArray(d.people)||!Array.isArray(d.groups))throw 0}catch(e){toast('이 파일은 읽을 수 없어요. 목장 편성기의 ‘파일로 저장’으로 만든 .json 파일을 골라 주세요.');return}
    /* 먼저 모두 살핀다. 목장 번호가 겹치거나, 사람이 없는 목장을 가리키면 아무것도 바꾸지 않는다 */
    var ids={},bad=d.groups.some(function(g){var k=g&&typeof g==='object'?String(g.id||''):'';if(!k||ids['='+k])return true;ids['='+k]=1;return false})||d.people.some(function(q){return !q||typeof q!=='object'||(q.groupId&&!ids['='+q.groupId])});
    if(bad){toast('이 파일은 목장과 사람이 서로 맞지 않아 넣지 않았어요. 지금 배치는 그대로예요.');return}
    /* 이름과 년생이 모두 같은 카드가 하나일 때만. 여기서 저장한 파일이면 카드 번호까지 같은 사람. 한 사람을 정했다고 남은 동명이인을 짐작하지 않는다 — 줄의 순서와 상관없다 */
    /* 처음의 편성기는 사람 번호가 1 · 2 · 3 …이다. 숫자가 아니면 교적부에서 저장한 옛 파일(912) */
    var own=d.from==='gyojeok'||d.people.some(function(q){return q.id&&(person(String(q.id))||!/^\d+$/.test(String(q.id)))});   // 여기서 저장한 파일이면 카드 번호까지 같아야 한다(이름과 년생만 같은 새 분에게 옛 메모가 넘어가지 않게)
    var hit=[],miss=0,cnt={};d.people.forEach(function(q){if(!q.name)return;var y=normYear(q.year),c=y?S.people.filter(function(p){return p.name===q.name&&p.year===y}):[],me=c.filter(function(p){return p.id===String(q.id)});if(own||me.length===1)c=me;if(c.length===1){cnt[c[0].id]=(cnt[c[0].id]||0)+1;hit.push([c[0].id,q])}else if(q.groupId||q.post)miss++});
    hit=hit.filter(function(h){if(cnt[h[0]]===1)return true;miss++;return false});
    if(!hit.length){toast('파일의 이름, 년생과 같은 청년부 카드가 없어요.');return}
    confirmBox('불러오기','파일의 배치로 바꿀까요? 이름과 년생이 같은 <b>'+hit.length+'명</b>에게 넣습니다. 파일에 없거나 누구인지 알 수 없는 사람은 지금 자리에 그대로 둡니다.'+(miss?'<br>누구인지 정하지 못한 '+miss+'명은 넣지 않아요.':''),'바꾸기',function(){
      var kept=0;commit(function(){var map={},seen={},old=S.groups,on={};hit.forEach(function(h){on[h[0]]=1});S.title=String(d.title||S.title).slice(0,40);S.groups=[];
        d.groups.forEach(function(g,i){var n=String(g.name||'').trim().replace(/\|/g,'').slice(0,16)||(i+1)+'목장';while(seen['='+n])n+='-2';seen['='+n]=1;var o=old.filter(function(x){return x.name===n})[0];map[g.id]=o?o.id:newGid(n);S.groups.push({id:map[g.id],name:n,note:String(g.note==null&&o?o.note||'':g.note||'').slice(0,60),txt:String(g.txt==null&&o?o.txt||'':g.txt||'').slice(0,20)})});
        old.forEach(function(g){if(!S.groups.some(function(x){return x.id===g.id})&&S.people.some(function(p){return p.groupId===g.id&&!on[p.id]}))S.groups.push(g)});
        var L={},P={};S.people.forEach(function(p){if(!on[p.id]){if(p.isLeader)L['l'+p.groupId]=2;if(p.isSub)L['s'+p.groupId]=2;if(p.post)P[p.post]=2;return}p.groupId=null;p.isLeader=p.isSub=false;p.post='';if(p.status==='B')p.status=home(p)});
        hit.forEach(function(h){var p=person(h[0]),q=h[1],g=map[q.groupId]||null;p.groupId=g;if(g&&q.isLeader&&!L['l'+g]){p.isLeader=true;L['l'+g]=1}else if(g&&q.isSub&&!L['s'+g]){p.isSub=true;L['s'+g]=1}else if(g&&(q.isLeader||q.isSub))kept++;if(!g&&q.status==='B')p.status='B';if(q.memo)p.memo=String(q.memo).slice(0,60);if(POSTS.indexOf(q.post)>=0&&!P[q.post]){p.post=q.post;P[q.post]=1}else if(POSTS.indexOf(q.post)>=0)kept++});
        S.groups.forEach(function(g){if(L['l'+g.id])g.txt=''})});
      sel.clear();render();toast(hit.length+'명의 배치를 불러왔어요.'+(kept?' 파일에 없는 분이 맡고 있는 '+kept+'자리는 그대로 두었어요.':''),true)})};
  r.readAsText(f);
});
function tidyModal(){
  var o=modal('정리','<div class="tidy">'
   +'<div><button class="btn" data-t="clear">배치만 비우기</button><p>명단은 그대로 두고, 리더와 반 배치만 처음으로 돌립니다. 새 편성을 시작할 때 쓰세요.</p></div>'
   +'</div><p class="note" style="margin-top:14px">‘되돌리기’로 되살릴 수 있어요.</p>');
  o.addEventListener('click',function(e){var b=e.target.closest('[data-t]');if(!b)return;var k=b.dataset.t;closeModal();
    if(k==='clear'){commit(function(){S.people.forEach(function(p){p.groupId=null;p.isLeader=false;p.isSub=false});S.groups.forEach(function(g){g.txt=''})});toast('리더와 반 배치를 비웠어요.',true)}
});
}
function helpModal(){
  modal('쓰는 법','<div class="help"><ol>'
   +'<li><span><b>명단.</b> 교적부의 청년부 재적이 저절로 나옵니다. 새 사람은 교적 카드를 만들면 여기에도 나와요.</span></li>'
   +'<li><span><b>리더 뽑기.</b> 대기 명단의 이름표를 목장의 ‘리더’ 칸과 ‘부리더’ 칸으로 끌어다 놓습니다. 리더와 부리더를 서로의 칸에 놓으면 자리가 바뀝니다.</span></li>'
   +'<li><span><b>반 만들기.</b> 나머지 이름표를 풀밭으로 끌어다 놓습니다. 이름표를 한 번씩 눌러 여러 명을 고른 뒤 그중 하나를 끌면 한꺼번에 옮겨져요. 터치 화면에서는 이름표를 꾹 누른 채로 끌어 주세요.</span></li>'
   +'<li><span><b>내보내기.</b> ‘표로 인쇄’는 A4 표로, ‘글로 복사’는 카카오톡용 글로 만들어 줍니다.</span></li>'
   +'</ol></div><p class="note"><b>성별.</b> 남자는 파란 이름표, 여자는 분홍 이름표입니다. ‘성별?’이 붙은 흰 이름표는 한 번 누르면 남/여를 고를 수 있어요. 목장마다 남녀 수가 비고에 나옵니다.</p><p class="note">이름표를 두 번 누르면 메모를 적고 임원(회장, 부회장, 총무, 서기, 회계)도 정할 수 있어요. 보관함은 편성할 때 잠시 빼 두는 자리라, 교적 카드의 재적은 바뀌지 않아요.<br>바꾼 것은 교적부에 바로 저장되고, 교적 카드의 목장과 새 보고서에 함께 반영됩니다.</p>');
}

var topH=100;
function fitSide(){var sky=$('.sky'),side=$('.side');topH=sky.offsetHeight;document.documentElement.style.setProperty('--top-h',topH+'px');sky.classList.toggle('stuck',scrollY>4);
  if(matchMedia('(max-width:920px)').matches){side.style.height='';return}
  var top=$('.board').getBoundingClientRect().top+18;side.style.height=Math.max(360,innerHeight-Math.max(topH+12,top)-14)+'px'}
addEventListener('scroll',fitSide,{passive:true});addEventListener('resize',fitSide);

/* ════════ 시작 ════════ */
buildArt();
if(!X){document.body.innerHTML='<p style="padding:40px 22px"><a href="../">교적부</a>에서 열어 주세요.</p>';return}
S=pull();saveMsg('교적부와 이어짐');X.on(function(){sync()});
['pointerdown','keydown','touchstart','wheel'].forEach(function(t){document.addEventListener(t,function(){X&&X.seen()},{capture:true,passive:true})});
render();fitSide();
})();
