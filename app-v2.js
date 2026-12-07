const HISTORY_KEY='study337.history.v1';
const $=selector=>document.querySelector(selector);
const DRAFT_KEY='study337.drafts.v1';
const TIMER_KEY='study337.timers.v1';
const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const todayKey=()=>{const parts=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());const get=type=>parts.find(p=>p.type===type).value;return `${get('year')}-${get('month')}-${get('day')}`};
const previousDay=day=>{const [year,month,date]=day.split('-').map(Number);return new Date(Date.UTC(year,month-1,date-1)).toISOString().slice(0,10)};
const formatTime=value=>new Date(value).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false});
const questionById=id=>BANK.find(q=>q.id===id);
const sourceMarkup=q=>`${escapeHtml(q.source)}${q.sourceUrl?` · <a href="${escapeHtml(q.sourceUrl)}" target="_blank" rel="noopener">查看原始资料</a>`:''}`;
const types=['全部','选择题','名词解释','简答','论述','案例应用'];
const typeMarks={'选择题':2,'名词解释':5,'简答':10,'论述':25,'案例应用':25};
const marksFor=q=>typeMarks[q.type]??10;
const rubricMarks=(q,i)=>Math.floor(marksFor(q)/q.points.length)+(i<marksFor(q)%q.points.length?1:0);
const awarded=(r,q)=>r.score===null?null:r.earned??Math.round(r.score*marksFor(q)/100);
const paperKey=()=>`337-${todayKey()}`;
const areas=['全部','设计史','交互设计','设计方法','产品设计'];
let records=[];try{records=JSON.parse(localStorage.getItem(HISTORY_KEY)||'[]')}catch{records=[]}
let todayFilter='全部',todayStatus='未答',bankFilter='全部',bankArea='全部';
let studyQueue=[],studyIndex=0;
let activeMode='today';
let savedDrafts={};try{savedDrafts=JSON.parse(localStorage.getItem(DRAFT_KEY)||'{}')}catch{}
const drafts=new Map(Object.entries(savedDrafts).map(([id,value])=>[Number(id),value]));
const saveDrafts=()=>localStorage.setItem(DRAFT_KEY,JSON.stringify(Object.fromEntries(drafts)));
let timers={};try{timers=JSON.parse(localStorage.getItem(TIMER_KEY)||'{}')}catch{}
for(const timer of Object.values(timers))if(timer&&typeof timer==='object')delete timer.runningSince;
const timerKey=(id,mode=activeMode)=>`${todayKey()}:${mode}:${id}`;
const saveTimers=()=>localStorage.setItem(TIMER_KEY,JSON.stringify(timers));
const currentTimer=(id,mode=activeMode)=>timers[timerKey(id,mode)];
function startTimer(id,mode=activeMode){const key=timerKey(id,mode);if(!timers[key])timers[key]={elapsedMs:0,startedAt:new Date().toISOString()};if(!timers[key].runningSince)timers[key].runningSince=Date.now();saveTimers()}
function pauseTimer(id,mode=activeMode){const timer=currentTimer(id,mode);if(!timer?.runningSince)return;timer.elapsedMs+=Math.max(0,Date.now()-timer.runningSince);delete timer.runningSince;saveTimers()}
function elapsedTimer(id,mode=activeMode){const timer=currentTimer(id,mode);return timer?timer.elapsedMs+(timer.runningSince?Math.max(0,Date.now()-timer.runningSince):0):0}
function finishTimer(id,mode=activeMode){pauseTimer(id,mode);const key=timerKey(id,mode),timer=timers[key],result={startedAt:timer?.startedAt??new Date().toISOString(),durationMs:timer?.elapsedMs??0};delete timers[key];saveTimers();return result}
const formatDuration=ms=>{const total=Math.floor(Math.max(0,ms)/1000),h=Math.floor(total/3600),m=Math.floor(total%3600/60),s=total%60;return h?`${h}小时${String(m).padStart(2,'0')}分${String(s).padStart(2,'0')}秒`:`${m}分${String(s).padStart(2,'0')}秒`};
const photoDrafts=new Map();
const saveRecords=()=>localStorage.setItem(HISTORY_KEY,JSON.stringify(records));
const photoIdsOf=r=>Array.isArray(r.photoIds)?r.photoIds:[];
const photoMarkup=r=>photoIdsOf(r).length?`<div class="photo-review"><strong>你的手写答卷</strong><div class="photo-review-grid">${photoIdsOf(r).map((id,i)=>`<button type="button" class="photo-open" data-photo-open="${escapeHtml(id)}"><img data-photo-id="${escapeHtml(id)}" alt="手写答卷第 ${i+1} 页"><span>第 ${i+1} 页 · 点按放大</span></button>`).join('')}</div></div>`:'';
async function loadPhotos(scope){for(const img of scope.querySelectorAll('img[data-photo-id]')){try{const blob=await PhotoStore.get(img.dataset.photoId);if(blob){const url=URL.createObjectURL(blob);img.src=url;img.onload=()=>URL.revokeObjectURL(url)}else img.alt+='（照片未随记录导入）'}catch{img.alt+='（读取失败）'}}for(const button of scope.querySelectorAll('[data-photo-open]'))button.onclick=async()=>{const blob=await PhotoStore.get(button.dataset.photoOpen);if(!blob)return;const url=URL.createObjectURL(blob),dialog=$('#photoDialog'),img=$('#photoLarge');img.src=url;dialog.showModal();dialog.onclose=()=>{img.src='';URL.revokeObjectURL(url)}}}
function renderDraftPhotos(id){const items=photoDrafts.get(id)??[],scope=$('#photoDraftList');if(!scope)return;scope.innerHTML=items.map((item,i)=>`<div class="draft-photo"><img src="${item.url}" alt="待提交的手写答卷第 ${i+1} 页"><button type="button" data-remove-photo="${i}" aria-label="移除第 ${i+1} 页照片">移除</button></div>`).join('');scope.querySelectorAll('[data-remove-photo]').forEach(button=>button.onclick=()=>{const removed=items.splice(Number(button.dataset.removePhoto),1)[0];URL.revokeObjectURL(removed.url);photoDrafts.set(id,items);renderDraftPhotos(id)})}
const hash=value=>{let h=2166136261;for(const c of String(value)){h=Math.imul(h^c.codePointAt(0),16777619)}h^=h>>>16;h=Math.imul(h,0x7feb352d);h^=h>>>15;h=Math.imul(h,0x846ca68b);return(h^(h>>>16))>>>0};
function latest(id,day=todayKey()){return records.filter(r=>r.qid===id&&r.day===day).at(-1)}
function latestEver(id){return records.filter(r=>r.qid===id).at(-1)}
function examLatest(id){return records.filter(r=>r.qid===id&&r.session==='exam'&&r.paper===paperKey()).at(-1)}
// 固定轮转使同一组题在轮完之前不会重现；不依赖某台设备的作答记录。
function rotatingPool(pool,day,count,salt){
  if(!pool.length)return [];
  const ordered=[...pool].sort((a,b)=>hash(`rotation:${salt}:${a.id}`)-hash(`rotation:${salt}:${b.id}`)||a.id-b.id);
  const dayNumber=Math.floor(Date.parse(`${day}T00:00:00Z`)/86400000);
  const start=(dayNumber*count)%ordered.length;
  return Array.from({length:Math.min(count,ordered.length)},(_,i)=>ordered[(start+i)%ordered.length]);
}
// 只读取已有计划和作答记录；旧计划、草稿、历史记录及存储键均不改动。
function recentUsage(day,otherPlan){
  const usage=new Map(),seen=new Set();
  const add=(ids,age)=>{if(!Array.isArray(ids))return;for(const id of ids){const item=usage.get(id)||{uses:0,lastAge:Infinity};item.uses++;item.lastAge=Math.min(item.lastAge,age);usage.set(id,item)}};
  let cursor=day;
  for(let age=0;age<=45;age++,cursor=previousDay(cursor)){
    for(const version of ['v4','v3','v2']){
      const key=`study337.plan.${version}.${cursor}`;
      if(age===0&&otherPlan!=='plan'||seen.has(`plan:${cursor}`))continue;
      try{const ids=JSON.parse(localStorage.getItem(key)||'null');if(Array.isArray(ids)){add(ids,age);seen.add(`plan:${cursor}`)}}catch{}
    }
    for(const version of ['v3','v2']){
      const key=`study337.exam.${version}.${cursor}`;
      if(age===0&&otherPlan!=='exam'||seen.has(`exam:${cursor}`))continue;
      try{const ids=JSON.parse(localStorage.getItem(key)||'null');if(Array.isArray(ids)){add(ids,age);seen.add(`exam:${cursor}`)}}catch{}
    }
  }
  for(const record of records){
    if(!record?.qid||!record.day||record.day>day)continue;
    const age=Math.floor((Date.parse(`${day}T00:00:00Z`)-Date.parse(`${record.day}T00:00:00Z`))/86400000);
    if(age>=0&&age<=45&&(!seen.has(`record:${record.qid}:${record.day}`))){add([record.qid],age);seen.add(`record:${record.qid}:${record.day}`)}
  }
  return usage;
}
const topicRules=[
  [/包豪斯/,'包豪斯'],[/水晶宫/,'水晶宫'],[/芝加哥学派|沙利文/,'芝加哥学派'],[/工艺美术运动|莫里斯|拉斯金/,'工艺美术运动'],[/新艺术运动/,'新艺术运动'],[/德意志制造联盟|科隆论战/,'德意志制造联盟'],[/乌尔姆|博朗|拉姆斯/,'乌尔姆博朗'],[/功能主义|形式追随功能/,'功能主义'],[/流线型|有计划废止/,'美国商业设计'],[/斯堪的纳维亚|北欧设计/,'北欧设计'],[/人物模型/,'人物模型'],[/目标导向设计/,'目标导向设计'],[/心理模型|呈现模型|实现模型/,'三种模型'],[/中级用户|扭转界面/,'中级用户'],[/非模态反馈/,'非模态反馈'],[/产品姿态|独占姿态|暂时姿态|后台姿态/,'产品姿态'],[/直接操作/,'直接操作'],[/习惯用法|隐喻范式/,'界面范式'],[/目标系统/,'目标系统'],[/设计事理学|实事求是|造物|造事/,'设计事理学'],[/物生|产品—商品—用品—废品|生命周期/,'物的生命周期'],[/绿色设计|可持续设计|3R原则/,'可持续设计'],[/模块化设计/,'模块化设计']
];
const topicOf=q=>q.topic||topicRules.find(([pattern])=>pattern.test(q.title))?.[1]||q.title.replace(/^(解释|简述|下列关于|以下关于|在|何谓|什么是)[“”\s]*/,'').slice(0,16);
function freshQuestions(pool,day,count,salt,usage,selected){
  if(!pool.length)return [];
  if(!usage.size)return rotatingPool(pool,day,count,salt).filter(q=>!selected.some(item=>item.id===q.id));
  const ordered=[...pool].sort((a,b)=>hash(`rotation:${salt}:${a.id}`)-hash(`rotation:${salt}:${b.id}`)||a.id-b.id);
  const dayNumber=Math.floor(Date.parse(`${day}T00:00:00Z`)/86400000),start=(dayNumber*count)%ordered.length;
  const order=ordered.slice(start).concat(ordered.slice(0,start)),position=new Map(order.map((q,i)=>[q.id,i]));
  const recentTopics=new Set([...usage].filter(([,item])=>item.lastAge<=3).map(([id])=>questionById(id)).filter(Boolean).map(topicOf));
  const chosen=[];
  while(chosen.length<count&&chosen.length<pool.length){
    const usedIds=new Set([...selected,...chosen].map(q=>q.id));
    const usedTopics=new Set([...selected,...chosen].map(topicOf));
    const candidate=order.filter(q=>!usedIds.has(q.id)).sort((a,b)=>{
      const aa=usage.get(a.id)||{uses:0,lastAge:Infinity},bb=usage.get(b.id)||{uses:0,lastAge:Infinity};
      return aa.uses-bb.uses||Number(usedTopics.has(topicOf(a)))-Number(usedTopics.has(topicOf(b)))||Number(recentTopics.has(topicOf(a)))-Number(recentTopics.has(topicOf(b)))||bb.lastAge-aa.lastAge||position.get(a.id)-position.get(b.id)
    })[0];
    if(!candidate)break;
    chosen.push(candidate);
  }
  return chosen;
}
function examQuestions(){
  const key=`study337.exam.v3.${todayKey()}`;
  let planned;try{planned=JSON.parse(localStorage.getItem(key)||'null')}catch{}
  if(Array.isArray(planned)&&planned.length===23){const saved=planned.map(questionById).filter(Boolean);if(saved.length===23)return saved}
  for(const version of ['v2']){try{const old=JSON.parse(localStorage.getItem(`study337.exam.${version}.${todayKey()}`)||'null');if(Array.isArray(old)&&old.length===23){const saved=old.map(questionById).filter(Boolean);if(saved.length===23){localStorage.setItem(key,JSON.stringify(old));return saved}}}catch{}}
  const usage=recentUsage(todayKey(),'plan');
  const mix={
    '选择题':{'设计史':5,'交互设计':3,'设计方法':1,'产品设计':1},
    '名词解释':{'设计史':3,'交互设计':2,'设计方法':1},
    '简答':{'设计史':2,'交互设计':2,'设计方法':1},
    '论述':{'设计史':1,'交互设计':1}
  },selected=[];
  for(const [type,areasMix] of Object.entries(mix)){
    for(const [area,count] of Object.entries(areasMix))selected.push(...freshQuestions(BANK.filter(q=>q.type===type&&q.area===area&&q.scheduleEligible!==false),todayKey(),count,`exam:${type}:${area}`,usage,selected));
  }
  localStorage.setItem(key,JSON.stringify(selected.map(q=>q.id)));
  return selected;
}
function dailyQuestions(){
  const day=todayKey(),key=`study337.plan.v4.${day}`;
  let planned;try{planned=JSON.parse(localStorage.getItem(key)||'null')}catch{}
  if(Array.isArray(planned)&&planned.length===20){const saved=planned.map(questionById).filter(Boolean);if(saved.length===20)return saved}
  for(const version of ['v3','v2']){try{const old=JSON.parse(localStorage.getItem(`study337.plan.${version}.${day}`)||'null');if(Array.isArray(old)&&old.length===20){const saved=old.map(questionById).filter(Boolean);if(saved.length===20){localStorage.setItem(key,JSON.stringify(old));return saved}}}catch{}}
  const quotas={'选择题':8,'名词解释':4,'简答':5,'论述':2,'案例应用':1};
  const interaction={'选择题':3,'名词解释':1,'简答':2,'论述':1,'案例应用':0};
  const yesterday=previousDay(day);
  const yesterdayIds=new Set();
  for(const version of ['v4','v3','v2']){try{const ids=JSON.parse(localStorage.getItem(`study337.plan.${version}.${yesterday}`)||'null');if(Array.isArray(ids))for(const id of ids)yesterdayIds.add(id)}catch{}}
  const selected=[],usage=recentUsage(day,'exam');
  for(const [type,count] of Object.entries(quotas)){
    const n=interaction[type];
    for(const [group,groupCount] of [['交互设计',n],['其他',count-n]]){
      if(!groupCount)continue;
      const pool=BANK.filter(q=>q.type===type&&q.scheduleEligible!==false&&(group==='交互设计'?q.area==='交互设计':q.area!=='交互设计'));
      for(const id of yesterdayIds){if(!usage.has(id))usage.set(id,{uses:1,lastAge:1})}
      selected.push(...freshQuestions(pool,day,groupCount,`daily:${type}:${group}`,usage,selected));
    }
  }
  localStorage.setItem(key,JSON.stringify(selected.map(q=>q.id)));
  return selected;
}
function scoreText(q,answer){
  const normalize=s=>String(s).toLowerCase().replace(/[\s\p{P}\p{S}]/gu,'');
  const clauses=String(answer).split(/[。！？；;\n]+/).map(s=>s.trim()).filter(Boolean);
  const length=countTyped(answer),max=marksFor(q);
  const generic=new Set(['设计','产品','使用','用户','功能','形式','技术','材料','结构','方法','过程','问题','影响','意义','特点','目标','研究','需要','现代','艺术','文化','发展','分析','通过','实现','体现','相关','重要']);
  const details=q.points.map(([label,alts],i)=>{
    const marks=rubricMarks(q,i),terms=[...new Set([label,...alts].map(normalize).filter(Boolean))];
    const labelText=normalize(label),labelPairs=[...new Set([...labelText].slice(0,-1).map((c,j)=>c+labelText[j+1]).filter(x=>x.length===2))];
    const candidates=clauses.map(clause=>{
      const compact=normalize(clause),matched=terms.filter(term=>compact.includes(term));
      const distinctive=matched.filter(term=>term.length>=3&&!generic.has(term));
      const short=matched.filter(term=>term.length>=2&&!generic.has(term));
      const pairCount=labelPairs.filter(pair=>compact.includes(pair)).length;
      let level=0;
      if(compact.length>=8&&(matched.includes(labelText)&&labelText.length>=4||pairCount>=2||matched.filter(x=>x.length>=2).length>=2))level=1;
      else if(compact.length>=10&&distinctive.length>=1&&alts.length===1)level=1;
      else if(compact.length>=10&&(distinctive.length>=1||short.length>=1||pairCount>=1))level=.5;
      if(compact.length<8)level=Math.min(level,.25);
      const contradiction=matched.filter(term=>term.length>=2).some(term=>{for(let at=compact.indexOf(term);at>=0;at=compact.indexOf(term,at+term.length)){const before=compact.slice(Math.max(0,at-10),at);if(/(?:不重视|不强调|不遵循|不需要|不具备|不采用|并非|不是|无关|否认).{0,4}$/.test(before))return true}return false});
      if(contradiction)level=0;
      return{level,matched,evidence:clause,contradiction};
    }).sort((a,b)=>b.level-a.level||b.matched.length-a.matched.length);
    const best=candidates[0]??{level:0,matched:[],evidence:''};
    const pointEarned=Math.round(marks*best.level*2)/2;
    return{label,marks,earned:pointEarned,hit:pointEarned>0,status:best.level>=1?'full':pointEarned>0?'partial':'miss',evidence:best.level?best.evidence:'',reason:best.level>=1?'表述较完整':pointEarned>0?'只捕捉到部分关键词，解释或联系还不充分':candidates.some(x=>x.contradiction)?'出现疑似否定该要点的表述，请对照原书核实':'没有找到可核对的对应表述'};
  });
  const raw=details.reduce((n,x)=>n+x.earned,0);
  const target=Math.max(({'名词解释':35,'简答':65,'论述':220,'案例应用':180}[q.type]??65),Math.round(countTyped(q.answer)*.75));
  const lengthCap=Math.round(max*(.2+.8*Math.min(1,length/target))*2)/2;
  const earned=Math.min(raw,lengthCap);
  return{score:Math.round(earned/max*100),earned,details,rawEarned:raw,length,lengthTarget:target,lengthCap};
}
// 总分按整段理解估算；分点分数按要点相关度分配，合计与总分一致。
function pointBreakdown(q,answer,totalEarned){
  const checked=scoreText(q,answer).details;
  const compact=String(answer).toLowerCase().replace(/[\s\p{P}\p{S}]/gu,'');
  const signals=checked.map((item,i)=>{
    const terms=[q.points[i][0],...q.points[i][1]].map(x=>String(x).toLowerCase().replace(/[\s\p{P}\p{S}]/gu,'')).filter(x=>x.length>=2);
    return Math.max(item.earned/item.marks,terms.some(term=>compact.includes(term)) ? .7 : 0);
  });
  const caps=checked.map(item=>item.marks*2),units=checked.map(()=>0);
  const weights=checked.map((item,i)=>item.marks*(.35+.65*signals[i]));
  for(let left=Math.min(Math.round(totalEarned*2),caps.reduce((n,x)=>n+x,0));left>0;left--){
    let best=-1,priority=-1;
    for(let i=0;i<units.length;i++)if(units[i]<caps[i]){
      const value=weights[i]/(units[i]+1);
      if(value>priority){priority=value;best=i}
    }
    if(best<0)break;
    units[best]++;
  }
  return checked.map((item,i)=>{
    const pointEarned=units[i]/2,ratio=pointEarned/item.marks;
    const reason=signals[i]>=.75?'已涉及这一要点；可继续核对表述是否准确。':signals[i]>=.3?'涉及部分内容，建议把原因、特点或影响说清楚。':pointEarned?'系统未找到明确对应句；此分数按整段表现分配，建议补充这一点。':'未找到明确对应内容，建议补充这一点。';
    return{...item,earned:pointEarned,hit:pointEarned>0,status:ratio>=.75?'full':pointEarned?'partial':'miss',reason};
  });
}
// 本地宽松估分：衡量整段内容与参考答案的主题接近度，不按单个词逐点扣分。
function scoreHolistic(q,answer){
  const rewrite=s=>String(s).toLowerCase().replace(/外形|形状/g,'形式').replace(/用途|用处|效用/g,'功能').replace(/花纹|纹饰/g,'装饰').replace(/去掉|删去|剔除/g,'减少').replace(/受众|消费者/g,'用户').replace(/[\s\p{P}\p{S}]/gu,'');
  const student=rewrite(answer),reference=rewrite(q.answer),length=countTyped(answer),max=marksFor(q);
  const grams=s=>new Set([...s].slice(0,-1).map((c,i)=>c+s[i+1]).filter(x=>x.length===2));
  const sg=grams(student),rg=grams(reference),overlap=[...sg].filter(x=>rg.has(x)).length;
  const similarity=sg.size?overlap/Math.min(sg.size,rg.size):0;
  const concepts=q.points.map(([label,alts])=>[label,...alts].map(rewrite).filter(x=>x.length>=2));
  const related=concepts.filter(group=>group.some(term=>student.includes(term)||term.length>=4&&[...grams(term)].filter(x=>sg.has(x)).length>=2)).length;
  const relevance=concepts.length?related/concepts.length:0;
  const negated=concepts.flat().filter(term=>term.length>=2).some(term=>{const at=student.indexOf(term);return at>=0&&/(?:不重视|不强调|不遵循|不采用|不具备|并非|否认|无关|不需要|无需).{0,3}$/.test(student.slice(Math.max(0,at-9),at))});
  const clauses=String(answer).split(/[。！？；;\n]+/).map(x=>x.trim()).filter(Boolean);
  const expanded=clauses.some(x=>countTyped(x)>=18),listOnly=clauses.length>=2&&clauses.every(x=>countTyped(x)<16);
  const target={'名词解释':35,'简答':80,'论述':200,'案例应用':180}[q.type]??80;
  const development=Math.min(1,length/target);
  let percent=Math.round((12+54*relevance+34*Math.min(1,similarity*2.5))*(.38+.62*development));
  if(relevance===0&&similarity<.12)percent=Math.min(percent,20);
  if(relevance<.4&&similarity<.15)percent=Math.min(percent,35);
  if(!expanded&&listOnly)percent=Math.min(percent,45);
  if((q.type==='论述'||q.type==='案例应用')&&!clauses.some(x=>countTyped(x)>=30))percent=Math.min(percent,60);
  if(negated)percent=Math.min(percent,30);
  if(student===reference)percent=100;
  percent=Math.max(0,Math.min(100,percent));
  const earned=Math.round(max*percent/100*2)/2;
  const details=pointBreakdown(q,answer,earned);
  return{score:Math.round(earned/max*100),earned,details,length,lengthTarget:target,lengthCap:max,rawEarned:earned,holistic:true,relevance,similarity};
}
function comprehensiveEstimate(){
  const latestByQuestion=new Map();for(const r of records)if(Number.isFinite(r.score)&&r.gradingMode!=='self-reviewed'&&r.gradingMode!=='self'&&questionById(r.qid))latestByQuestion.set(r.qid,r);
  const weights={'选择题':20,'名词解释':30,'简答':50,'论述':50},samples={};
  for(const type of Object.keys(weights))samples[type]=[...latestByQuestion.values()].filter(r=>questionById(r.qid).type===type).sort((a,b)=>b.at.localeCompare(a.at)).slice(0,30);
  const ready=Object.values(samples).every(group=>group.length>0);
  const score=ready?Math.round(Object.entries(weights).reduce((sum,[type,weight])=>{const group=samples[type],total=group.reduce((n,r,i)=>n+r.score/(1+i*.06),0),denom=group.reduce((n,_,i)=>n+1/(1+i*.06),0);return sum+weight*total/denom/100},0)):null;
  const count=Object.values(samples).reduce((n,group)=>n+group.length,0);
  return{score,samples,count};
}
function questionCard(q,i,mode){
  const r=mode==='bank'?latestEver(q.id):mode==='exam'?examLatest(q.id):latest(q.id);return `<article class="question ${r?'done':''}"><div class="q-main"><div class="q-index">${String(i+1).padStart(2,'0')}</div><div class="q-content"><div class="tags"><span>${escapeHtml(q.type)}</span><span>${escapeHtml(q.area)}</span><span class="marks-tag">${marksFor(q)} 分</span>${r?`<span class="result-tag">✓ 已答 · ${r.score===null?'旧照片未评分':r.gradingMode==='self-reviewed'?'旧版自评分':`${awarded(r,q)}/${marksFor(q)} 分`}</span>`:''}</div><h3>${escapeHtml(q.title)}</h3><p>依据：${sourceMarkup(q)}</p></div></div><button class="primary" data-open="${q.id}">${r?'查看 / 重答':'开始作答'}</button></article>`
}
function bindQuestionButtons(scope,queue,mode){scope.querySelectorAll('[data-open]').forEach(button=>button.onclick=()=>openQuestion(Number(button.dataset.open),queue,mode))}
function filterButtons(active,attribute){return types.map(t=>`<button class="filter ${active===t?'selected':''}" ${attribute}="${t}">${t}</button>`).join('')}
function renderToday(){
  const qs=dailyQuestions(),done=qs.map(q=>latest(q.id)).filter(Boolean),graded=done.filter(r=>Number.isFinite(r.score)&&r.gradingMode!=='self-reviewed'),avg=graded.length?Math.round(graded.reduce((n,r)=>n+r.score,0)/graded.length):null;
  $('#doneNum').textContent=done.length;$('#progressText').textContent=`${done.length} / 20`;$('#progressBar').style.width=`${done.length*5}%`;
  $('#averageText').textContent=avg===null?'—':`${avg}%`;$('#weakText').textContent=graded.filter(r=>r.score<70).length;
  $('#filters').innerHTML=filterButtons(todayFilter,'data-today-type');
  $('#statusFilters').innerHTML=['未答','已答','全部'].map(s=>`<button class="filter ${todayStatus===s?'selected':''}" data-status="${s}">${s}${s==='未答'?` · ${20-done.length}`:s==='已答'?` · ${done.length}`:''}</button>`).join('');
  $('#todayQuestionMap').innerHTML=`<div class="map-label"><strong>快速定位</strong><span>绿色已答 · 蓝色未答。点编号直接进入题目。</span></div><div class="map-grid">${qs.map((q,i)=>{const r=latest(q.id);return `<button class="map-cell ${r?'answered':''}" data-jump="${q.id}" title="第 ${i+1} 题 · ${escapeHtml(q.title)} · ${r?r.score===null?'旧照片未评分':r.gradingMode==='self-reviewed'?'旧版自评分':`已得 ${awarded(r,q)} / ${marksFor(q)} 分`:'未答'}" aria-label="第 ${i+1} 题，${r?'已答':'未答'}">${r?'✓':String(i+1).padStart(2,'0')}</button>`}).join('')}</div>`;
  $('#todayQuestionMap').querySelectorAll('[data-jump]').forEach(button=>button.onclick=()=>openQuestion(Number(button.dataset.jump),qs.map(q=>q.id),'today'));
  const visible=qs.filter(q=>(todayFilter==='全部'||q.type===todayFilter)&&(todayStatus==='全部'||(todayStatus==='已答')===Boolean(latest(q.id))));
  $('#questionList').innerHTML=visible.length?visible.map(q=>questionCard(q,qs.indexOf(q),'today')).join(''):`<div class="empty">${todayStatus==='未答'?'这一组已经答完。去“已答”里回看，或到完整题库继续练习。':'这一组还没有作答记录。'}</div>`;
  $('#filters').querySelectorAll('button').forEach(b=>b.onclick=()=>{todayFilter=b.dataset.todayType;renderToday()});
  $('#statusFilters').querySelectorAll('button').forEach(b=>b.onclick=()=>{todayStatus=b.dataset.status;renderToday()});
  bindQuestionButtons($('#questionList'),visible.map(q=>q.id),'today');
}
function renderExam(){
  const qs=examQuestions(),done=qs.map(q=>({q,r:examLatest(q.id)})).filter(x=>x.r),earned=done.reduce((n,{q,r})=>n+(r.gradingMode==='self-reviewed'?0:awarded(r,q)??0),0);
  $('#examDone').textContent=`${done.length} / 23 题`;
  $('#examScore').textContent=`${earned} / 150 分`;
  $('#examTime').textContent=formatDuration(done.reduce((n,{r})=>n+(r.durationMs??0),0));
  $('#examQuestionMap').innerHTML=`<div class="map-label"><strong>模拟卷答题卡</strong><span>依照你提供的 2024 配分图；绿色已答，可点编号回看。</span></div><div class="map-grid">${qs.map((q,i)=>{const r=examLatest(q.id);return `<button class="map-cell ${r?'answered':''}" data-exam-jump="${q.id}" aria-label="第 ${i+1} 题，${q.type} ${marksFor(q)} 分，${r?'已答':'未答'}">${r?'✓':String(i+1).padStart(2,'0')}</button>`}).join('')}</div>`;
  $('#examQuestionMap').querySelectorAll('[data-exam-jump]').forEach(button=>button.onclick=()=>openQuestion(Number(button.dataset.examJump),qs.map(q=>q.id),'exam'));
  const groups=[['选择题',10,20],['名词解释',6,30],['简答',5,50],['论述',2,50]];
  $('#examQuestionList').innerHTML=groups.map(([type,count,total])=>`<div class="paper-group"><h3>${type} <small>${count} 题 · 共 ${total} 分</small></h3>${qs.filter(q=>q.type===type).map(q=>questionCard(q,qs.indexOf(q),'exam')).join('')}</div>`).join('');
  bindQuestionButtons($('#examQuestionList'),qs.map(q=>q.id),'exam');
}
function renderBank(){
  const term=$('#bankSearch').value.trim().toLowerCase();
  const found=BANK.filter(q=>(bankFilter==='全部'||bankFilter==='本次补充'&&q.id>=10000||q.type===bankFilter)&&(bankArea==='全部'||q.area===bankArea)&&[q.title,q.area,q.source].join(' ').toLowerCase().includes(term));
  $('#bankCount').textContent=`共 ${BANK.length} 题 · 当前显示 ${found.length} 题`;
  $('#bankFilters').innerHTML=filterButtons(bankFilter,'data-bank-type')+`<button class="filter ${bankFilter==='本次补充'?'selected':''}" data-bank-type="本次补充">本次补充 · ${BANK.filter(q=>q.id>=10000).length}</button>`;
  $('#areaFilters').innerHTML=areas.map(a=>`<button class="filter ${bankArea===a?'selected':''}" data-area="${a}">${a}${a==='全部'?'':` · ${BANK.filter(q=>q.area===a).length}`}</button>`).join('');
  $('#bankList').innerHTML=found.length?found.map((q,i)=>questionCard(q,i,'bank')).join(''):'<div class="empty">没有找到匹配的题目。</div>';
  $('#bankFilters').querySelectorAll('button').forEach(b=>b.onclick=()=>{bankFilter=b.dataset.bankType;renderBank()});bindQuestionButtons($('#bankList'),found.map(q=>q.id),'bank');
  $('#areaFilters').querySelectorAll('button').forEach(b=>b.onclick=()=>{bankArea=b.dataset.area;renderBank()});
}
function countTyped(text){return Array.from(text.replace(/\s/g,'')).length}
function studyRecord(id){return activeMode==='exam'?examLatest(id):activeMode==='bank'?latestEver(id):latest(id)}
function nextStudyIndex(direction){for(let i=studyIndex+direction;i>=0&&i<studyQueue.length;i+=direction){if(activeMode==='today'&&todayStatus==='已答'||!studyRecord(studyQueue[i]))return i}return -1}
function studyNav(){return `<div class="study-nav"><button type="button" class="quiet" data-move="-1" ${nextStudyIndex(-1)<0?'disabled':''}>上一题</button><span>${studyIndex+1} / ${studyQueue.length}</span><button type="button" class="primary" data-move="1" ${nextStudyIndex(1)<0?'disabled':''}>下一道未答</button></div>`}
function bindStudyNav(){document.querySelectorAll('#answerDialog [data-move]').forEach(button=>button.onclick=()=>{const next=nextStudyIndex(Number(button.dataset.move));if(next>=0)openQuestion(studyQueue[next])})}
function simpleHint(q){if(q.type!=='选择题')return q.tip;if(/谁|哪位|设计者|人物/.test(q.title))return '先想相关运动或流派，再想它的代表人物。';if(/年份|哪年|时期/.test(q.title))return '先放回设计史时间线，再判断前后顺序。';return '先抓住题干中的核心概念，再排除与该概念目标或特征相反的选项。'}
let activeTimerQuestion=null,activeTimerMode=null;
function openQuestion(id,queue,mode){
  if(activeTimerQuestion!==null)pauseTimer(activeTimerQuestion,activeTimerMode);
  if(mode)activeMode=mode;
  if(queue){studyQueue=[...queue];studyIndex=studyQueue.indexOf(id)}else studyIndex=studyQueue.indexOf(id);
  if(studyIndex<0){studyQueue=[id];studyIndex=0}
  const q=questionById(id),previous=activeMode==='exam'?examLatest(id):activeMode==='bank'?latestEver(id):latest(id),choice=q.type==='选择题';
  const draft=drafts.get(id),input=choice?`<fieldset class="choice-options" tabindex="-1"><legend>选择一个答案</legend>${q.options.map((option,i)=>`<label class="choice-option"><input type="radio" name="choice" value="${i}" ${draft===i?'checked':''}><span class="option-letter">${'ABCD'[i]}</span><span>${escapeHtml(option)}</span></label>`).join('')}</fieldset>`:`<label class="answer-label" for="answerInput">文字作答（系统据此评分）</label><textarea id="answerInput" rows="8" placeholder="先独立回忆，再提交。手写内容请转录到这里。">${escapeHtml(draft??(previous?.gradingMode==='self'?'':previous?.answer)??'')}</textarea><div class="char-count" id="charCount" aria-live="polite"></div>`;
  const photoPanel=choice?'':`<div class="photo-panel"><div><strong>手写照片留存</strong><p>照片可以附在答题记录中；请把手写内容转录到文字框，系统才能评分。</p></div><label class="photo-upload" for="photoInput">拍照或选照片</label><input id="photoInput" type="file" accept="image/*" capture="environment" hidden><div id="photoDraftList" class="draft-photo-list"></div></div>`;
  $('#dialogContent').innerHTML=`<div class="dialog-top"><span class="eyebrow">${escapeHtml(q.type)} · ${escapeHtml(q.area)} · ${marksFor(q)} 分</span><h2>${escapeHtml(q.title)}</h2><p>资料依据：${sourceMarkup(q)}</p></div>${studyNav()}<div class="question-timer" id="questionTimer" aria-live="off">答题计时 0分00秒</div><div class="hint-box"><button type="button" id="hintButton">确实想不起来？查看一点提示</button><p id="hintText" hidden></p></div>${input}${photoPanel}<div class="dialog-actions"><span>${choice?'先独立判断，再提交查看解析':'请先填写文字答案，照片可作为附件'}</span><button class="primary" id="submitAnswer">${choice?'提交并批改':'提交并核对'}</button></div><div id="feedback"></div>`;
  const dialog=$('#answerDialog');if(!dialog.open)dialog.showModal();dialog.scrollTop=0;bindStudyNav();
  activeTimerQuestion=id;activeTimerMode=activeMode;startTimer(id,activeMode);$('#questionTimer').textContent=`答题计时 ${formatDuration(elapsedTimer(id,activeMode))} · 关闭或切走页面会暂停`;
  let hintStep=0;$('#hintButton').onclick=()=>{hintStep++;if(hintStep===1){$('#hintButton').textContent='再点一次确认显示提示';$('#hintText').hidden=false;$('#hintText').textContent='先尝试写下或默念一个要点。需要时再点一次。'}else{$('#hintButton').hidden=true;$('#hintText').textContent=simpleHint(q)}};
  if(choice){document.querySelectorAll('input[name="choice"]').forEach(radio=>radio.onchange=()=>{drafts.set(id,Number(radio.value));saveDrafts()})}
  else{const update=()=>{drafts.set(id,$('#answerInput').value);saveDrafts();$('#charCount').textContent=`已输入 ${countTyped($('#answerInput').value)} 字（不含空格，含标点）`};$('#answerInput').addEventListener('input',update);update();renderDraftPhotos(id);$('#photoInput').onchange=async event=>{const file=event.target.files?.[0];if(!file)return;try{const blob=await PhotoStore.compress(file),items=photoDrafts.get(id)??[];items.push({blob,url:URL.createObjectURL(blob)});photoDrafts.set(id,items);renderDraftPhotos(id)}catch(error){alert(error.message)}event.target.value=''}}
  $('#submitAnswer').onclick=async()=>{
    let answer,score,earned,details,selectedIndex,grade,gradingMode='automatic';
    if(choice){const selected=$('input[name="choice"]:checked');if(!selected){$('.choice-options').focus();return}selectedIndex=Number(selected.value);answer=q.options[selectedIndex];score=selectedIndex===q.correctIndex?100:0;earned=score?2:0;details=[{label:q.options[q.correctIndex],hit:score===100,marks:2}]}
    else{answer=$('#answerInput').value.trim();if(!answer){alert('请先填写文字答案。手写照片可附在记录中，但无法直接自动评分。');$('#answerInput').focus();return}grade=scoreHolistic(q,answer);({score,earned,details}=grade)}
    const photoIds=[];try{for(const photo of photoDrafts.get(id)??[])photoIds.push(await PhotoStore.put(photo.blob))}catch(error){alert(`手写照片保存失败：${error.message}`);return}
    const timing=finishTimer(id,activeMode);activeTimerQuestion=null;activeTimerMode=null;
    const record={qid:id,day:todayKey(),at:new Date().toISOString(),answer,score,earned,maxScore:marksFor(q),details,reference:q.answer,source:q.source,session:activeMode,gradingMode,photoIds,...timing,...(grade?{gradingVersion:4,length:grade.length,lengthTarget:grade.lengthTarget,lengthCap:grade.lengthCap,rawEarned:grade.rawEarned,holistic:true}:{}),...(activeMode==='exam'?{paper:paperKey()}:{}),...(choice?{selectedIndex}:{})};
    for(const photo of photoDrafts.get(id)??[])URL.revokeObjectURL(photo.url);photoDrafts.delete(id);drafts.delete(id);saveDrafts();
    records.push(record);saveRecords();showFeedback(q,record);renderToday();renderExam();renderBank();$('#feedback').scrollIntoView({behavior:'smooth',block:'start'});
  };
  if(previous)showFeedback(q,previous);
}
function enhancedMarkup(answer){
  const sentences=answer.match(/[^。；]+[。；]?/g)?.map(s=>s.trim()).filter(Boolean)??[answer];
  return sentences.map((sentence,i)=>`${i===0?'':`<span class="bridge">${i===sentences.length-1?'由此可见，':i===1?'在此基础上，':'进一步看，'}</span>`}${escapeHtml(sentence)}`).join('<br><br>');
}
function referenceParagraphs(q){
  if(q.answerSections?.length)return `<div class="model-sections">${q.answerSections.map(([heading,body],i)=>`<section class="model-section"><h4><span>${String(i+1).padStart(2,'0')}</span>${escapeHtml(heading)}</h4><p>${escapeHtml(body)}</p></section>`).join('')}</div>`;
  return String(q.answer).split(/\n\s*\n/).filter(Boolean).map(p=>`<p class="model-paragraph">${escapeHtml(p)}</p>`).join('');
}
function revisionSuggestions(q,r){
  if(q.type==='选择题'||r.score===null)return '';
  const weak=r.details.filter(x=>x.status!=='full').slice(0,3);
  if(!weak.length)return '<p>你的答案已覆盖主要要点。复写时重点核对史实、案例与题干的关系，并删去重复句。</p>';
  return `<div class="revision-list">${weak.map(x=>{
    const point=q.points.find(p=>p[0]===x.label),terms=point?.[1]??[];
    const section=q.answerSections?.find(([,body])=>terms.some(term=>String(term).length>=2&&body.includes(term)))??q.answerSections?.find(([head])=>head.includes(x.label));
    const example=section?.[1]??String(q.answer).split(/[。；]/).find(s=>terms.some(term=>String(term).length>=2&&s.includes(term)))??q.answer;
    return `<div class="revision-item"><strong>${escapeHtml(x.label)} · ${x.status==='partial'?'还需展开':'尚未写到'}</strong>${x.evidence?`<p>你写的是：${escapeHtml(x.evidence.slice(0,110))}</p>`:''}<p class="revision-example"><b>可补写：</b>${escapeHtml(example.trim().slice(0,180))}${example.trim().length>180?'…':''}</p></div>`;
  }).join('')}</div>`;
}
function answerFramework(q){return q.type==='名词解释'?'一句话界定 → 时间/背景（适用时）→ 2—3 个关键特征 → 代表或意义':q.type==='简答'?'先概括结论 → 按得分点分条回答 → 用一句话收束':q.type==='论述'||q.type==='案例应用'?'开头提出观点 → 分点展开并结合资料案例 → 分析影响或适用条件 → 结尾回应题意':'先判断概念，再排除不符选项'}
function regradeLegacyRecords(){
  let changed=false;
  for(const r of records){
    const q=questionById(r.qid);
    if(!q||q.type==='选择题'||r.gradingMode!=='automatic'||r.gradingVersion===3||!r.answer)continue;
    const old=r.earned??Math.round((r.score??0)*marksFor(q)/100),grade=scoreText(q,r.answer);
    r.previousEarned=old;r.score=grade.score;r.earned=grade.earned;r.details=grade.details;r.gradingVersion=3;r.length=grade.length;r.lengthTarget=grade.lengthTarget;r.lengthCap=grade.lengthCap;r.rawEarned=grade.rawEarned;changed=true;
  }
  if(changed)saveRecords();
}
function showFeedback(q,r){
  const choice=q.type==='选择题',pending=r.score===null,missing=r.details.filter(x=>!x.hit).map(x=>x.label);
  const partial=choice||pending?[]:r.details.filter(x=>x.status==='partial');
  const pointDetails=!choice&&!pending&&r.holistic?(r.details.every(x=>Number.isFinite(x.earned))?r.details:pointBreakdown(q,r.answer,awarded(r,q))):[];
  const summary=pending?'这条旧照片记录保留，但没有文字答案，系统无法评分。':choice?(r.score?'回答正确。继续保持。':'回答错误。看完解析，再试一次。'):r.gradingMode==='self-reviewed'?'这是旧版手动分数，保留在历史中，但不计入系统综合预估。':r.holistic?'系统结合主题相关性、论述展开和明显矛盾给出估分；请继续核对史实与论证。':r.score>=85?'核心要点较完整，检查事实准确性和论证。':'当前答案还不足以支撑高分，先补内容再练表达。';
  const advice=pending?'点击“遮住答案，再答一次”，把手写内容转录到文字框后由系统评分。':choice?(r.score?'记住正确选项所对应的概念，并想想其余选项为什么不符。':`正确答案是 ${escapeHtml(q.options[q.correctIndex])}。${escapeHtml(q.explanation)}`):r.holistic?'检查是否直接回应题目、解释是否充分、案例和结论是否连贯。自动估分无法可靠判断所有史实与隐含语义，请把它作为练习反馈。':`${missing.length?`优先补上 ${escapeHtml(missing.slice(0,3).join('、'))}。`:''}${partial.length?`再展开 ${escapeHtml(partial.slice(0,2).map(x=>x.label).join('、'))}。`:''}${r.lengthCap<marksFor(q)?`当前约 ${r.length} 字，建议写到约 ${r.lengthTarget} 字；简短作答的估分会封顶。`:''}下面给出可直接借鉴的补写句，请用自己的话重写。`;
  const teacherNotes=!choice&&!pending&&r.gradingMode==='automatic'?r.holistic?`<div class="feedback-block teacher-notes"><h3>分点得分 <small>系统估分，合计 ${awarded(r,q)} / ${marksFor(q)} 分</small></h3><ol>${pointDetails.map(x=>`<li class="${x.status}"><strong>${escapeHtml(x.label)} · ${x.earned}/${x.marks} 分</strong><span>${escapeHtml(x.reason)}</span></li>`).join('')}</ol><p>分点分数结合整段表现分配，供修改答案时定位内容；总分仍按整体理解估算。</p></div>`:`<div class="feedback-block teacher-notes"><h3>逐点评语 <small>旧评分记录</small></h3><ol>${r.details.map(x=>`<li class="${x.status|| (x.hit?'full':'miss')}"><strong>${escapeHtml(x.label)} · ${x.earned??(x.hit?x.marks:0)}/${x.marks} 分</strong><span>${escapeHtml(x.reason||'请对照原书核实')}</span></li>`).join('')}</ol></div>`:'';
  const answerPanel=choice?`<div class="feedback-block reference"><h3>完整答案与解析</h3><p>${escapeHtml(q.answer)}</p><span>来源：${sourceMarkup(q)}</span></div>`:`<div class="framework"><strong>动笔顺序</strong><p>${answerFramework(q)}</p></div><div class="answer-compare"><div class="feedback-block reference model-answer"><h3>参考范文 <small>按自然段阅读，也可照结构仿写</small></h3>${referenceParagraphs(q)}<span>备考示范，非官方标准答案 · 依据：${sourceMarkup(q)}</span></div><div class="feedback-block memory-points"><h3>${r.holistic||pending?'参考答题线索':'背诵提纲与模拟分值'}</h3><ol>${q.points.map(([label],i)=>`<li>${escapeHtml(label)} ${r.holistic||pending?'':`<b>${rubricMarks(q,i)} 分</b>`}</li>`).join('')}</ol></div></div>`;
  const scoredPoints=pending?'':choice?'':r.holistic?'':`<div class="points">${r.details.map((x,i)=>`<div class="point ${x.status==='full'?'hit':x.status==='partial'?'partial':'miss'}"><span>${x.status==='full'?'✓':x.status==='partial'?'△':'＋'}</span>${escapeHtml(x.label)} <b>${x.earned??(x.hit?rubricMarks(q,i):0)}/${rubricMarks(q,i)} 分</b></div>`).join('')}</div>`;
  $('#feedback').innerHTML=`<div class="feedback"><div class="feedback-head"><div><span>${pending?'旧照片记录 · 未评分':choice?'单选题结果':r.gradingMode==='self-reviewed'?'旧版手动分数':'系统文字估分'}</span><strong>${pending?'—':awarded(r,q)}<small> / ${marksFor(q)} 分</small></strong><em>${pending?'需转录文字才能评分':choice?'客观题判分':r.gradingMode==='self-reviewed'?'不计入综合预估':'仅供练习参考'}</em>${Number.isFinite(r.durationMs)?`<em>本题用时 ${formatDuration(r.durationMs)}</em>`:''}</div><p>${summary}</p></div>${photoMarkup(r)}${scoredPoints}${teacherNotes}<div class="feedback-block revision-panel"><h3>${choice?'题目解析':pending?'如何获得系统评分':'这次具体怎么改'}</h3><p>${advice}</p>${r.holistic?'':revisionSuggestions(q,r)}</div>${answerPanel}<div class="memory"><strong>记忆钩子</strong><p>${escapeHtml(q.tip)}</p></div><div class="after-answer"><button class="quiet" id="retryBtn">遮住答案，再答一次</button>${studyNav()}</div></div>`;
  loadPhotos($('#feedback'));
  $('#retryBtn').onclick=()=>{$('#feedback').innerHTML='';startTimer(q.id,activeMode);activeTimerQuestion=q.id;activeTimerMode=activeMode;if(choice){document.querySelectorAll('input[name="choice"]').forEach(x=>x.checked=false);drafts.delete(q.id);saveDrafts()}else{$('#answerInput').value='';$('#answerInput').dispatchEvent(new Event('input'));$('#answerInput').focus()}};
  bindStudyNav();
}
function renderHistory(){
  const term=$('#historySearch').value.trim().toLowerCase();
  const sorted=records.filter(r=>{const q=questionById(r.qid);return q&&[r.day,r.answer,r.reference,q.title,q.type].join(' ').toLowerCase().includes(term)}).reverse();
  const graded=records.filter(r=>Number.isFinite(r.score)&&r.gradingMode!=='self-reviewed'&&r.gradingMode!=='self');
  const avg=graded.length?Math.round(graded.reduce((n,r)=>n+r.score,0)/graded.length):null,days=new Set(records.map(r=>r.day)).size;
  const estimate=comprehensiveEstimate(),labels={'选择题':'选择','名词解释':'名词','简答':'简答','论述':'论述'},weights={'选择题':20,'名词解释':30,'简答':50,'论述':50};
  $('#comprehensivePanel').innerHTML=`<div class="comprehensive"><div class="comprehensive-main"><span>平时练习综合预估 · 按 150 分卷面配比</span><strong>${estimate.score===null?'待补齐题型':estimate.score+' / 150'}</strong><p>${estimate.score===null?'四类题型至少各完成 1 道，才显示综合预估。':'根据每类题目最近最多 30 道不同题的得分加权；练得越多，参考价值越高。'} 已纳入 ${estimate.count} 道不同题。文字自动估分只识别近似表达，史实与论证质量仍需自己核对。</p></div><div class="comprehensive-types">${Object.entries(weights).map(([type,weight])=>`<div><span>${labels[type]} · 卷面 ${weight} 分</span><strong>${estimate.samples[type].length} 道</strong></div>`).join('')}</div></div>`;
  $('#historyStats').innerHTML=`<div><span>累计作答</span><strong>${records.length}</strong></div><div><span>练习天数</span><strong>${days}</strong></div><div><span>平均得分</span><strong>${avg===null?'—':avg+'%'}</strong></div>`;
  if(!sorted.length){$('#historyList').innerHTML='<div class="empty">没有找到作答记录。</div>';return}
  const chart=sorted.filter(r=>Number.isFinite(r.score)&&r.gradingMode!=='self-reviewed'&&r.gradingMode!=='self').slice(0,20).reverse();
  $('#historyList').innerHTML=`${chart.length?`<div class="chart-card"><h3>最近 ${chart.length} 次得分（百分比）</h3><div class="chart">${chart.map(r=>`<div class="chart-col" title="${escapeHtml(formatTime(r.at))} · ${r.score}%"><span>${r.score}</span><i style="height:${Math.max(5,r.score)}%" class="${r.score<70?'low':''}"></i></div>`).join('')}</div></div>`:''}<div class="history-items">${sorted.map(r=>{const q=questionById(r.qid);return `<details class="history-item"><summary><div><span>${escapeHtml(formatTime(r.at))} · ${escapeHtml(q.type)}${r.session==='exam'?' · 150分模拟':''}${Number.isFinite(r.durationMs)?` · 用时 ${formatDuration(r.durationMs)}`:''}</span><strong>${escapeHtml(q.title)}</strong></div><b>${r.score===null?'旧照片未评分':r.gradingMode==='self-reviewed'?'旧版自评分（不计综合）':`${awarded(r,q)} / ${marksFor(q)} 分`}</b></summary><div class="history-detail"><div><h4>你的回答</h4><p>${escapeHtml(r.answer)}</p>${photoMarkup(r)}</div><div><h4>完整参考答案</h4><p>${escapeHtml(q.answer)}</p></div><div><h4>${q.type==='选择题'?'解析':'核对提纲'}</h4>${q.type==='选择题'?`<p>${escapeHtml(q.explanation)}</p>`:`<p>${escapeHtml(q.points.map(([label])=>label).join('、'))}</p>`}</div><button class="quiet" data-review="${q.id}" data-record="${records.indexOf(r)}">查看详细批改</button><small>资料依据：${sourceMarkup(q)}</small></div></details>`}).join('')}</div>`;
  $('#historyList').querySelectorAll('.history-item').forEach(item=>item.addEventListener('toggle',()=>{if(item.open)loadPhotos(item)}));
  $('#historyList').querySelectorAll('[data-review]').forEach(button=>button.onclick=()=>{const q=questionById(Number(button.dataset.review)),r=records[Number(button.dataset.record)];openQuestion(q.id);showFeedback(q,r)});
}
function renderSources(){const names=[...new Set(BANK.flatMap(q=>q.source.split('；')))];$('#sourceList').innerHTML=names.map(n=>`<div class="source-row"><span>文档</span><strong>${escapeHtml(n)}</strong></div>`).join('')}
function showView(view){for(const v of ['today','exam','bank','history','sources'])$(`#${v}View`).hidden=v!==view;document.querySelectorAll('.nav').forEach(n=>n.classList.toggle('active',n.dataset.view===view));$('#pageTitle').textContent={today:'今日练习',exam:'150分模拟',bank:'完整题库',history:'历史记录',sources:'资料说明'}[view];if(view==='exam')renderExam();if(view==='bank')renderBank();if(view==='history')renderHistory();if(view==='sources')renderSources();window.scrollTo?.(0,0)}
document.querySelectorAll('.nav').forEach(n=>n.onclick=()=>showView(n.dataset.view));
$('#bankSearch').oninput=renderBank;$('#historySearch').oninput=renderHistory;
$('#exportBtn').onclick=async()=>{try{const photos=await PhotoStore.exportPhotos(records.flatMap(photoIdsOf));const blob=new Blob([JSON.stringify({exportedAt:new Date().toISOString(),records,photos})],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`337-练习与手写照片-${todayKey()}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}catch(error){alert(`导出失败：${error.message}`)}};
$('#importBtn').onclick=()=>$('#importFile').click();
$('#importFile').onchange=async event=>{const file=event.target.files?.[0];if(!file)return;try{const parsed=JSON.parse(await file.text());if(!Array.isArray(parsed.records))throw Error('格式不正确');const incoming=parsed.records.filter(r=>Number.isInteger(r.qid)&&questionById(r.qid)&&typeof r.answer==='string'&&typeof r.at==='string'&&typeof r.day==='string'&&(Number.isFinite(r.score)||r.score===null)&&Array.isArray(r.details));if(!incoming.length)throw Error('没有可导入的作答记录');await PhotoStore.importPhotos(parsed.photos??[]);const known=new Set(records.map(r=>`${r.qid}|${r.at}|${r.answer}`));let added=0;for(const r of incoming){const key=`${r.qid}|${r.at}|${r.answer}`;if(!known.has(key)){records.push(r);known.add(key);added++}}records.sort((a,b)=>a.at.localeCompare(b.at));saveRecords();renderToday();renderExam();renderHistory();renderBank();alert(`导入完成，新增 ${added} 条作答记录。`)}catch(error){alert(`导入失败：${error.message}`)}event.target.value=''};
$('#clearBtn').onclick=async()=>{if(confirm('确定清空当前浏览器中的全部练习记录及手写照片？建议先导出备份。')){try{await PhotoStore.clear();records=[];saveRecords();renderHistory();renderToday();renderExam();renderBank()}catch(error){alert(`清空失败：${error.message}`)}}};
$('#todayDate').textContent=new Date().toLocaleDateString('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'long',day:'numeric',weekday:'long'});
renderToday();
renderExam();
let displayedDay=todayKey();
function refreshDay(){const day=todayKey();if(day===displayedDay||$('#answerDialog').open)return;displayedDay=day;todayStatus='未答';$('#todayDate').textContent=new Date().toLocaleDateString('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'long',day:'numeric',weekday:'long'});renderToday();renderExam();if(!$('#historyView').hidden)renderHistory()}
setInterval(refreshDay,60000);
setInterval(()=>{if(activeTimerQuestion!==null&&$('#answerDialog').open){const timer=$('#questionTimer');if(timer)timer.textContent=`答题计时 ${formatDuration(elapsedTimer(activeTimerQuestion,activeTimerMode))} · 关闭或切走页面会暂停`}},1000);
document.addEventListener('visibilitychange',()=>{if(activeTimerQuestion!==null){if(document.hidden)pauseTimer(activeTimerQuestion,activeTimerMode);else if($('#answerDialog').open)startTimer(activeTimerQuestion,activeTimerMode)}refreshDay()});
$('#answerDialog').addEventListener('close',()=>{if(activeTimerQuestion!==null){pauseTimer(activeTimerQuestion,activeTimerMode);activeTimerQuestion=null;activeTimerMode=null}refreshDay()});
window.addEventListener?.('pagehide',()=>{if(activeTimerQuestion!==null)pauseTimer(activeTimerQuestion,activeTimerMode)});
