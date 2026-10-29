"""Deterministic staff workflow with validation, history and privacy-safe output."""
from copy import deepcopy
from datetime import datetime, timedelta, timezone
import secrets

WRITERS={'admin','analyst','department'}
EDIT_FIELDS=('assignee_id','due_at','resolution_summary','overdue_reason')

def timestamp(value):
    try:
        result=datetime.fromisoformat(str(value).replace('Z','+00:00'))
        return result.replace(tzinfo=timezone.utc) if result.tzinfo is None else result.astimezone(timezone.utc)
    except (ValueError,TypeError): raise ValueError('Некорректная дата срока')

def initial_fields(item,sla_hours=24):
    created=timestamp(item.get('created_at') or item['published_at'])
    return {'assignee_id':None,'assignee_name':'','due_at':(created+timedelta(hours=sla_hours)).isoformat(),
            'resolution_summary':'','overdue_reason':'','comments':[],'workflow_history':[]}

def ensure_fields(item,sla_hours=24):
    for key,value in initial_fields(item,sla_hours).items(): item.setdefault(key,value)
    return item

def eligible_users(user,users,department_id=None):
    if user.get('role') not in WRITERS: return []
    result=[]
    for candidate in users:
        if not candidate.get('enabled',True) or candidate.get('role') not in WRITERS: continue
        dep=candidate.get('department_id')
        if user['role']=='department' and (candidate['role']!='department' or dep!=user.get('department_id')): continue
        if department_id and candidate['role']=='department' and dep!=department_id: continue
        result.append({k:candidate.get(k) for k in ('id','name','username','role','department_id')})
    return sorted(result,key=lambda u:(u.get('name') or u['username']).casefold())

def validate_changes(item,body,user,users,mask):
    if user.get('role') not in WRITERS: raise PermissionError('Недостаточно прав')
    changes={}
    if 'due_at' in body:
        value=body['due_at']
        if value in (None,''): changes['due_at']=None
        else:
            if not isinstance(value,str): raise ValueError('Срок должен быть датой ISO')
            date=timestamp(value)
            if not 2000<=date.year<=2100: raise ValueError('Срок должен находиться в диапазоне 2000–2100 годов')
            changes['due_at']=date.isoformat()
    for field,limit in [('resolution_summary',4000),('overdue_reason',2000)]:
        if field not in body: continue
        value=body[field]
        if not isinstance(value,str) or len(value.strip())>limit: raise ValueError(f'{field}: требуется текст не длиннее {limit} символов')
        changes[field]=mask(value.strip())
    if 'assignee_id' in body:
        identifier=body['assignee_id']
        if identifier in ('',None): changes.update(assignee_id=None,assignee_name='')
        else:
            if not isinstance(identifier,str): raise ValueError('Некорректный исполнитель')
            target=next((u for u in eligible_users(user,users) if u['id']==identifier),None)
            if not target: raise ValueError('Исполнитель не найден или недоступен')
            if target['role']=='department' and target.get('department_id') not in item.get('departments',[item.get('department_id')]):
                raise ValueError('Исполнитель должен относиться к подразделению обращения')
            changes.update(assignee_id=target['id'],assignee_name=target.get('name') or target['username'])
    elif item.get('assignee_id'):
        existing=next((u for u in users if u['id']==item['assignee_id']),None)
        if not existing or not existing.get('enabled',True) or existing.get('role') not in WRITERS or (existing['role']=='department' and existing.get('department_id') not in item.get('departments',[])):
            changes.update(assignee_id=None,assignee_name='')
    return changes

def record_history(item,user,action,changes,at):
    event={'id':secrets.token_hex(8),'actor':user.get('name') or user.get('username','system'),'actor_id':user.get('id') or user.get('username','system'),'action':action,'at':at,'changes':deepcopy(changes)}
    item.setdefault('workflow_history',[]).append(event)
    return event

def apply_changes(item,changes,user,at,action='item.updated'):
    differences={key:{'from':deepcopy(item.get(key)),'to':deepcopy(value)} for key,value in changes.items() if item.get(key)!=value}
    item.update(changes)
    if differences: record_history(item,user,action,differences,at)
    return item

def add_comment(item,text,user,at,mask):
    if user.get('role') not in WRITERS: raise PermissionError('Недостаточно прав')
    if not isinstance(text,str) or not 1<=len(text.strip())<=4000: raise ValueError('Комментарий должен содержать от 1 до 4000 символов')
    if len(item.get('comments',[]))>=1000: raise ValueError('Достигнут лимит 1000 комментариев для обращения')
    comment={'id':secrets.token_hex(8),'author_id':user.get('id') or user.get('username','system'),'author_name':user.get('name') or user.get('username','system'),'text':mask(text.strip()),'created_at':at}
    item.setdefault('comments',[]).append(comment)
    record_history(item,user,'comment.added',{'comment_id':{'from':None,'to':comment['id']}},at)
    return comment

def presentation(item,user=None,mask=lambda value:value,current=None):
    data=deepcopy(item)
    for field in ('resolution_summary','overdue_reason','cluster_title','manual_cluster_title'):
        if isinstance(data.get(field),str): data[field]=mask(data[field])
    for comment in data.get('comments',[]): comment['text']=mask(comment.get('text',''))
    for event in data.get('workflow_history',[]):
        for key,change in event.get('changes',{}).items():
            if key in ('resolution_summary','overdue_reason','cluster_title','manual_cluster_title'):
                for side in ('from','to'):
                    if isinstance(change.get(side),str): change[side]=mask(change[side])
    if user and user.get('role')=='viewer':
        data['comments']=[]; data['workflow_history']=[]
    current=current or datetime.now(timezone.utc)
    data['is_overdue']=bool(data.get('due_at') and data.get('status') not in ('resolved','closed') and timestamp(data['due_at'])<current)
    data['resolution_missing']=data.get('status') in ('resolved','closed') and not bool(data.get('resolution_summary'))
    return data

def merge_clusters(items,cluster_ids,user,at,title='',mask=lambda value:value):
    if user.get('role') not in ('admin','analyst'): raise PermissionError('Объединение проблем доступно аналитику или администратору')
    if not isinstance(cluster_ids,list) or any(not isinstance(c,str) for c in cluster_ids) or not 2<=len(set(cluster_ids))<=30: raise ValueError('Выберите от 2 до 30 разных проблем')
    selected=[item for item in items if item.get('cluster_id') in cluster_ids]
    if set(cluster_ids)!={item.get('cluster_id') for item in selected}: raise ValueError('Одна из проблем не найдена')
    if len({bool(item.get('is_private')) for item in selected})!=1: raise ValueError('Нельзя объединять публичные обращения и Direct')
    if not isinstance(title,str) or len(title.strip())>160: raise ValueError('Название проблемы не длиннее 160 символов')
    identifier='manual-'+secrets.token_hex(8)
    title=mask(title.strip())
    for item in selected:
        apply_changes(item,{'manual_cluster_id':identifier,'cluster_id':identifier,'manual_cluster_title':title,'cluster_title':title,'cluster_method':'manual'},user,at,'cluster.merged')
    return identifier,selected

def split_cluster(items,cluster_id,item_ids,user,at,title='',mask=lambda value:value):
    if user.get('role') not in ('admin','analyst'): raise PermissionError('Разделение проблем доступно аналитику или администратору')
    if not isinstance(item_ids,list) or not item_ids or len(item_ids)>2000 or any(not isinstance(i,str) for i in item_ids): raise ValueError('Выберите обращения для отделения')
    group=[item for item in items if item.get('cluster_id')==cluster_id]
    selected=[item for item in group if item['id'] in item_ids]
    if set(item_ids)!={item['id'] for item in selected}: raise ValueError('Обращение не принадлежит выбранной проблеме')
    if len(selected)>=len(group): raise ValueError('Оставьте хотя бы одно обращение в исходной проблеме')
    if not isinstance(title,str) or len(title.strip())>160: raise ValueError('Название проблемы не длиннее 160 символов')
    identifier='manual-'+secrets.token_hex(8)
    title=mask(title.strip())
    for item in selected:
        apply_changes(item,{'manual_cluster_id':identifier,'cluster_id':identifier,'manual_cluster_title':title,'cluster_title':title,'cluster_method':'manual'},user,at,'cluster.split')
    # Freeze the remainder too, so automatic reconciliation cannot undo a deliberate split.
    for item in group:
        if item['id'] in item_ids: continue
        apply_changes(item,{'manual_cluster_id':cluster_id,'cluster_method':'manual'},user,at,'cluster.split')
    return identifier,group
