'use strict';
/* Shared browser-demo workflow rules. The API independently enforces real access. */
(() => {
 const done=new Set(['resolved','closed']);
 const statuses=['new','assigned','in_progress','resolved','closed'];
 const id=()=>Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,9);
 const same=(a,b)=>String(a??'')===String(b??'');
 const clone=value=>JSON.parse(JSON.stringify(value));
 function normalise(item){item.comments=Array.isArray(item.comments)?item.comments:[];item.workflow_history=Array.isArray(item.workflow_history)?item.workflow_history:[];item.assignee_id=item.assignee_id||'';item.assignee_name=item.assignee_name||'';item.due_at=item.due_at||null;item.resolution_summary=item.resolution_summary||'';item.overdue_reason=item.overdue_reason||'';return item}
 function deadline(item,settings={}){if(item.due_at){const d=new Date(item.due_at);return Number.isNaN(d.valueOf())?null:d}const d=new Date(item.published_at||item.created_at);if(Number.isNaN(d.valueOf()))return null;return new Date(d.getTime()+(Number(settings.sla_hours)||24)*3600000)}
 function overdue(item,settings={},now=Date.now()){const d=deadline(item,settings);return !done.has(item.status)&&Boolean(d&&d.getTime()<Number(now))}
 function matches(item,filter,settings={},user={}){if(!filter)return true;if(filter==='overdue')return overdue(item,settings);if(filter==='unassigned')return !item.assignee_id&&!done.has(item.status);if(filter==='review')return Boolean(item.needs_review);if(filter==='mine')return same(item.assignee_id,user.id)&&!done.has(item.status);return true}
 function assignees(users,department){return users.filter(u=>u.enabled!==false&&['admin','analyst','department'].includes(u.role)&&(u.role!=='department'||same(u.department_id,department)))}
 function record(item,user,action,changes,now=new Date().toISOString()){normalise(item);item.workflow_history.unshift({id:id(),actor:user.name||user.username||user.id,actor_id:user.id,action,at:now,changes});item.workflow_history=item.workflow_history.slice(0,100)}
 function patch(item,changes,user,users=[],now=new Date().toISOString()){
  if(!['admin','analyst','department'].includes(user.role))throw Error('Недостаточно прав');
  normalise(item);const before=clone(item);const update=clone(changes);
  if(user.role==='department'&&!(item.departments||[item.department_id]).some(v=>same(v,user.department_id)))throw Error('Недостаточно прав');
  if(update.status){const next=statuses.indexOf(update.status),previous=statuses.indexOf(item.status);if(next<0||next>previous+1)throw Error('Статусы меняются последовательно');}
  const dep=update.department_id||item.department_id;
  if(user.role==='department'&&update.department_id&&!same(update.department_id,user.department_id))throw Error('Недостаточно прав');
  if(update.due_at){if(Number.isNaN(new Date(update.due_at).valueOf()))throw Error('Некорректная дата');update.due_at=new Date(update.due_at).toISOString()}
  if(Object.hasOwn(update,'assignee_id')){const target=update.assignee_id&&assignees(users,dep).find(u=>same(u.id,update.assignee_id));if(update.assignee_id&&!target)throw Error('Выберите исполнителя из нужного подразделения');update.assignee_id=update.assignee_id||'';update.assignee_name=target?.name||'';}
  else if(update.department_id&&item.assignee_id&&!assignees(users,dep).some(u=>same(u.id,item.assignee_id))){update.assignee_id='';update.assignee_name='';}
  Object.assign(item,update);
  if(statuses.indexOf(item.status)>=1&&!item.assigned_at)item.assigned_at=now;
  if(done.has(item.status)&&!item.resolved_at)item.resolved_at=now;
  if(!done.has(item.status))item.resolved_at=null;
  const diff={};for(const k of Object.keys(update)){if(JSON.stringify(before[k]??null)!==JSON.stringify(item[k]??null))diff[k]={from:before[k]??null,to:item[k]??null}}
  if(Object.keys(diff).length)record(item,user,'item.updated',diff,now);
  return item;
 }
 function comment(item,text,user,now=new Date().toISOString()){
  if(!['admin','analyst','department'].includes(user.role))throw Error('Недостаточно прав');
  if(user.role==='department'&&!(item.departments||[item.department_id]).some(v=>same(v,user.department_id)))throw Error('Недостаточно прав');
  text=String(text||'').trim();if(!text||text.length>4000)throw Error('Комментарий должен содержать от 1 до 4000 символов');
  normalise(item);item.comments.push({id:id(),author_id:user.id,author_name:user.name||user.username,text,created_at:now});record(item,user,'comment.added',{},now);return item;
 }
 function clusterEdit(items,selection,title,user,kind,sourceCluster){
  if(!['admin','analyst'].includes(user.role))throw Error('Недостаточно прав');
  const ids=[...new Set(selection.map(String))];let chosen;
  if(kind==='merge'){if(ids.length<2)throw Error('Выберите не менее двух проблем');chosen=items.filter(x=>ids.includes(String(x.cluster_id)));if(new Set(chosen.map(x=>String(x.cluster_id))).size!==ids.length)throw Error('Проблема не найдена');}
  else{const cluster=items.filter(x=>same(x.cluster_id,sourceCluster));chosen=cluster.filter(x=>ids.includes(String(x.id)));if(!chosen.length||chosen.length>=cluster.length||chosen.length!==ids.length)throw Error('Выберите часть обращений для выделения');}
  if(chosen.some(x=>x.is_private)&&chosen.some(x=>!x.is_private))throw Error('Публичные и приватные проблемы объединяются отдельно');
  const clusterId='manual-'+id(),cleanTitle=String(title||'').trim().slice(0,160);
  for(const item of chosen){const previous=item.cluster_id;item.cluster_id=clusterId;item.cluster_title=cleanTitle;item.manual_cluster=true;record(item,user,kind==='merge'?'cluster.merged':'cluster.split',{cluster_id:{from:previous,to:clusterId}})}
  return {items:chosen,cluster_id:clusterId};
 }
 window.QalaWorkflow={normalise,deadline,overdue,matches,assignees,patch,comment,clusterEdit};
})();
