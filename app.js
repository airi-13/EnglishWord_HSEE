const API_URL='https://script.google.com/macros/s/AKfycbzDYoJEuTA5IROfF-JcDBEIYuL63wVIh_mDqpKtQYlTVSmtBIboUpAwTYieDE7rFAmR/exec';
const API_CHANNEL='ewh-api';
function api(action,data={}) {
 return new Promise((resolve,reject)=>{
  const id='r'+Date.now()+Math.random().toString(36).slice(2), name='f'+id;
  const frame=document.createElement('iframe'); frame.name=name; frame.hidden=true;
  const form=document.createElement('form'); form.method='POST'; form.action=API_URL; form.target=name;
  const p=document.createElement('input'); p.type='hidden'; p.name='payload'; p.value=JSON.stringify({action,data});
  const q=document.createElement('input'); q.type='hidden'; q.name='requestId'; q.value=id;
  form.append(p,q);
  let done=false;
  const clean=()=>{removeEventListener('message',receive);clearTimeout(timer);form.remove();setTimeout(()=>frame.remove(),500);};
  const finish=(fn,v)=>{if(done)return;done=true;clean();fn(v);};
  const receive=e=>{if(e.source!==frame.contentWindow)return;const m=e.data;if(!m||m.channel!==API_CHANNEL||m.requestId!==id)return;if(m.result&&m.result.ok)finish(resolve,m.result.data);else finish(reject,new Error(m.result?.error?.message||'通信に失敗しました。'));};
  const timer=setTimeout(()=>finish(reject,new Error('通信がタイムアウトしました。再度お試しください。')),30000);
  addEventListener('message',receive);document.body.append(frame,form);form.submit();
 });
}
const $=id=>document.getElementById(id);
let role='student',token='',profile={},session=null,questions=[],index=0,timerHandle=null,remaining=0,startedAt=0,sending=false;
function show(id){['login','studentHome','quiz','result','adminHome'].forEach(x=>$(x).classList.toggle('hidden',x!==id));}
function setRole(next){role=next;$('studentTab').classList.toggle('active',next==='student');$('adminTab').classList.toggle('active',next==='admin');$('idLabel').classList.toggle('hidden',next==='admin');$('loginId').required=next==='student';$('loginId').disabled=next==='admin';$('loginId').placeholder=next==='student'?'113900001':'';$('loginError').textContent='';}
$('studentTab').onclick=()=>setRole('student');$('adminTab').onclick=()=>setRole('admin');
$('loginForm').onsubmit=async e=>{e.preventDefault();$('loginError').textContent='';try{const d=role==='student'?await api('login',{studentNo:$('loginId').value,password:$('loginPassword').value}):await api('adminLogin',{password:$('loginPassword').value});token=d.token;profile=d.profile;if(role==='student')await loadHome();else await loadAdmin();}catch(err){$('loginError').textContent=err.message;}};
async function loadHome(){const d=await api('home',{token});$('studentName').textContent=d.profile.name+' さん';$('stats').innerHTML=[['回答数',d.totalAnswers],['正解数',d.correct],['正答率',d.totalAnswers?Math.round(d.correct/d.totalAnswers*100)+'%':'—']].map(x=>'<div class="stat"><small>'+x[0]+'</small><strong>'+x[1]+'</strong></div>').join('');show('studentHome');}
function logout(){token='';profile={};clearInterval(timerHandle);show('login');}
$('logout').onclick=logout;$('adminLogout').onclick=logout;
$('start').onclick=async()=>{try{const d=await api('startSession',{token,filters:{mode:$('mode').value,direction:$('direction').value,count:Number($('count').value)}});session=d.sessionId;questions=d.items;index=0;showQuestion();}catch(e){alert(e.message);}};
async function showQuestion(){const q=questions[index];if(!q){finish();return;}try{await api('beginQuestion',{token,sessionId:session,problemId:q.problemId});}catch(e){alert(e.message);show('studentHome');return;}remaining=q.limit;startedAt=Date.now();$('progress').textContent=(index+1)+' / '+questions.length;$('questionType').textContent=q.mode+'・'+q.direction;$('timer').textContent=remaining+'秒';$('timerBar').style.width='100%';$('answerInput').value='';$('answerFeedback').textContent='';$('answerInput').disabled=false;$('answerForm').querySelector('button').disabled=false;const sentence=q.sentence||'',target=q.direction==='英→日'?q.targetWord:(q.targetPhrase||q.targetMeaning),safe=escapeHtml(sentence),needle=escapeHtml(target||''),pos=q.mode==='単語'&&needle?safe.toLowerCase().indexOf(needle.toLowerCase()):-1;$('prompt').innerHTML=pos>=0?safe.slice(0,pos)+'<span class="target-word">'+safe.slice(pos,pos+needle.length)+'</span>'+safe.slice(pos+needle.length):safe;$('speak').classList.toggle('hidden',q.direction!=='英→日');show('quiz');clearInterval(timerHandle);timerHandle=setInterval(()=>{remaining=Math.max(0,remaining-.1);$('timer').textContent=Math.ceil(remaining)+'秒';$('timerBar').style.width=(remaining/q.limit*100)+'%';if(remaining<=0){clearInterval(timerHandle);sendAnswer(true);}},100);}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
$('speak').onclick=()=>{const q=questions[index],v=q.mode==='単語'?q.targetWord:q.english;if(!v||q.direction!=='英→日')return;const u=new SpeechSynthesisUtterance(v);u.lang='en-US';speechSynthesis.cancel();speechSynthesis.speak(u);};
$('answerForm').onsubmit=e=>{e.preventDefault();sendAnswer(false);};
async function sendAnswer(timeout){if(sending)return;sending=true;clearInterval(timerHandle);const q=questions[index],answer=timeout?'':$('answerInput').value,elapsed=(Date.now()-startedAt)/1000;$('answerInput').disabled=true;$('answerForm').querySelector('button').disabled=true;try{const d=await api('submitAnswer',{token,sessionId:session,problemId:q.problemId,answer,elapsedSeconds:elapsed,timeout});$('answerFeedback').innerHTML='<span class="'+(d.correct?'correct':'wrong')+'">'+(d.correct?'正解！':'不正解')+'</span> 正解：'+escapeHtml(d.expected);setTimeout(()=>{index++;sending=false;showQuestion();},900);}catch(e){sending=false;alert(e.message);showQuestion();}}
async function finish(){clearInterval(timerHandle);try{const d=await api('finishSession',{token,sessionId:session});$('resultBody').innerHTML='<p class="stat">出題 '+d.total+'問 正解 '+d.correct+'問 不正解 '+d.wrong+'問</p><h1>'+d.rate+'%</h1>';show('result');}catch(e){alert(e.message);show('studentHome');}}
$('backHome').onclick=loadHome;
async function loadAdmin(){const d=await api('adminSummary',{token});$('adminStats').innerHTML=[['生徒数',d.students],['単語数',d.words],['問題数',d.problems],['回答数',d.answers],['未確認',d.pending]].map(x=>'<div class="stat"><small>'+x[0]+'</small><strong>'+x[1]+'</strong></div>').join('');const a=await api('adminAnswers',{token});$('answerList').innerHTML=a.map(x=>'<div class="answer-row"><div class="detail"><strong>'+escapeHtml(x.studentId)+' / '+escapeHtml(x.problemId)+'</strong><small>回答：'+escapeHtml(x.answer||'（無回答）')+' 正解：'+escapeHtml(x.expected)+'</small><small>自動：'+x.auto+' 最終：'+x.final+'</small></div><button data-id="'+escapeHtml(x.answerId)+'" data-grade="○">○</button><button data-id="'+escapeHtml(x.answerId)+'" data-grade="×">×</button></div>').join('')||'回答はまだありません。';$('answerList').querySelectorAll('button').forEach(b=>b.onclick=async()=>{try{await api('gradeAnswer',{token,answerId:b.dataset.id,grade:b.dataset.grade});await loadAdmin();}catch(e){alert(e.message);}});show('adminHome');}
$('studentForm').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target);try{const d=await api('saveStudent',{token,student:{studentId:f.get('studentId'),name:f.get('name'),grade:f.get('grade'),password:f.get('password')}});alert('登録しました。生徒番号：'+d.studentNo);e.target.reset();await loadAdmin();}catch(err){alert(err.message);}};
