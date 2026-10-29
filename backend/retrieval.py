"""Free lexical retrieval and conservative issue suggestions for RU/KZ/EN.

Uses TF-IDF over words/character trigrams and a small reviewed domain synonym
lexicon. This is not a pretrained semantic model. Scores are similarities, not
probabilities. All functions are pure: no network, persistence or data deletion.
"""
from collections import Counter
from datetime import datetime, timezone
import hashlib
import math
import re
import unicodedata

METHOD = 'lexical_tfidf_synonyms'
SYNONYMS = [
 ('heating','Отопление','utilities',r'отопл\w*|батаре\w*|теплоснабж\w*|радиатор\w*|жылу\w*|heating|radiators?'),
 ('water','Водоснабжение','utilities',r'водоснабж\w*|водопровод\w*|вод[аыуе]|су(?:\s+құбыр\w*)?|water(?:\s+supply)?|pipe\s+burst'),
 ('waste','Вывоз отходов','utilities',r'мусор\w*|контейнер\w*|вывоз\w*\s+отход\w*|қоқыс\w*|waste\s+collection|garbage|rubbish|bins?'),
 ('lift','Работа лифтов','utilities',r'лифт\w*|elevators?|lifts?'),
 ('road','Ремонт дорог','transport',r'выбоин\w*|ям[аыоуе]|асфальт\w*|дорожн\w*\s+покрыти\w*|шұңқыр\w*|жол\w*|potholes?|road\s+repairs?'),
 ('bus','Общественный транспорт','transport',r'автобус\w*|маршрут\w*|аялдама\w*|жолаушы\s+көлік\w*|public\s+transport|buses?|bus\s+stop'),
 ('traffic_signal','Дорожная безопасность','transport',r'светофор\w*|бағдаршам\w*|traffic\s+(?:light|signal)s?'),
 ('lighting','Освещение','improvement',r'фонар\w*|освещ\w*|жарықтандыр\w*|жарық\s+жоқ|шамдар?\w*|street\s+light\w*|lighting'),
 ('playground','Детские площадки','improvement',r'детск\w*\s+площад\w*|качел\w*|ойын\s+алаң\w*|playgrounds?|swings?'),
 ('school','Школы и обучение','education',r'школ\w*|учител\w*|учебник\w*|мектеп\w*|мұғалім\w*|schools?|teachers?'),
 ('preschool','Дошкольное образование','education',r'детсад\w*|детск\w*\s+сад\w*|балабақша\w*|kindergartens?|preschool\w*'),
 ('health','Медицинская помощь','health',r'поликлиник\w*|больниц\w*|врач\w*|педиатр\w*|скор\w*\s+помощ\w*|емхана\w*|дәрігер\w*|жедел\s+жәрдем|clinics?|hospitals?|ambulance|healthcare'),
 ('air','Качество воздуха','ecology',r'воздух\w*|выброс\w*|задымлен\w*|дым\w*|түтін\w*|ауа\w*|air\s+quality|emissions?|smoke'),
 ('dump','Свалки','ecology',r'свалк\w*|қоқыс\s+үйінді\w*|illegal\s+dump\w*|dumping\s+sites?'),
 ('animals','Бродячие животные','safety',r'бродяч\w*|собак\w*|қаңғыбас\w*|иттер\w*|stray\s+(?:dog|animal)s?'),
 ('benefits','Социальные выплаты','social',r'пособ\w*|льгот\w*|жәрдемақы\w*|social\s+benefits?|welfare'),
 ('housing','Жилищная очередь','social',r'очеред\w*\s+на\s+(?:жиль\w*|квартир\w*)|жилищн\w*\s+очеред\w*|тұрғын\s+үй\s+кезег?\w*|housing\s+(?:waiting\s+list|queue)'),
 ('culture','Культурные учреждения','culture',r'библиотек\w*|кітапхана\w*|музе\w*|мұражай\w*|театр\w*|мәдениет\w*|культур\w*|librar\w*|museums?|theatres?|cultur\w*'),
 ('business','Поддержка бизнеса','business',r'предприним\w*|аренд\w*|рын[ок]\w*|торгов\w*|кәсіп\w*|жалға\s+алу|business|entrepreneur\w*|market\s+rent'),
 ('sewerage','Водоснабжение','utilities',r'канализац\w*|сточн\w*\s+вод\w*|кәріз\w*|sewer\w*'),
 ('snow','Благоустройство','improvement',r'уборк\w*\s+снег\w*|снег\w*|гололед\w*|қар\s+тазала\w*|көктайғақ\w*|snow\s+remov\w*|icy\s+(?:road|pavement)s?'),
 ('greenery','Благоустройство','improvement',r'озелен\w*|дерев\w*|ағаш\w*|landscap\w*|tree\s+plant\w*'),
 ('order','Безопасность и порядок','safety',r'полици\w*|драк\w*|төбелес\w*|қоғамдық\s+тәртіп|public\s+order|police'),
]
_GROUPS = [(key,title,department,re.compile(r'(?<!\w)(?:'+patterns+r')(?!\w)',re.I)) for key,title,department,patterns in SYNONYMS]
STOP = set('и в на по к с у а но для из как это мы вы о об от до за мен және да де бір осы туралы немесе мне нам нас вас что где когда почему очень уже тағы біздің вчера сегодня пожалуйста прошу можете болады керек бар сұраймын барлық қандай негізгі өтініштер көрсет покажи какие главные обращения проблемы the and a of to in for is are please show what which main reports requests about this that with has have was were'.split())

def normalized(text):
    value=unicodedata.normalize('NFKC',str(text or '')).casefold().replace('ё','е')
    value=re.sub(r'https?://\S+',' ',value)
    return re.sub(r'\s+',' ',re.sub(r'[^\w\s]',' ',value)).strip()

def topic_matches(text):
    value=unicodedata.normalize('NFKC',str(text or '')).casefold().replace('ё','е')
    return [{'key':key,'title':title,'department_id':department,'matches':list(dict.fromkeys(m.group(0) for m in pattern.finditer(value)))}
            for key,title,department,pattern in _GROUPS if pattern.search(value)]

def canonical_terms(text):
    return [match['key'] for match in topic_matches(text)]

def _word_tokens(text):
    words=[word for word in normalized(text).split() if len(word)>2 and word not in STOP]
    # Short prefixes tolerate inflections while retaining full forms as well.
    return [token for word in words for token in ([word,'stem:'+word[:6]] if len(word)>6 else [word])]

def _chars(text):
    words=[word for word in normalized(text).split() if len(word)>3 and word not in STOP]
    return ['c:'+word[i:i+3] for word in words for i in range(len(word)-2)]

def _private(item):
    return bool(item.get('is_private')) or item.get('source_type')=='direct'

_LETTERS='а-яёәіңғүұқөһa-z'
_NAME=rf'[{_LETTERS}]+(?:[-\s][{_LETTERS}]+){{0,2}}'
_HOUSE=r'\d+[a-zа-я]?(?:[/-]\d+[a-zа-я]?)?'
_FORWARD=re.compile(rf'(?<!\w)(?P<kind>улиц[аеуы]?|ул\.?|проспект\w*|пр-т|пр\.|переулок|пер\.|микрорайон|мкр\.?|көше|көшесі)\s+(?P<name>{_NAME})\s*[,]?\s*(?:д\.?|дом|үй)?\s*(?P<house>{_HOUSE})(?!\w)',re.I)
_REVERSE=re.compile(rf'(?<!\w)(?P<name>{_NAME})\s+(?P<kind>көшесі|көш\.|даңғылы|ықшамауданы)\s*[,]?\s*(?P<house>{_HOUSE})(?:\s*үй)?(?!\w)',re.I)
_OBJECT=re.compile(r'(?<!\w)(?P<kind>школа|школе|школы|мектеп|поликлиника|поликлинике|емхана|балабақша|детсад|остановка)\s*№?\s*(?P<number>\d+)(?!\d)',re.I)
_DISTRICTS={'солтүстік':'north','северный':'north','north':'north','оңтүстік':'south','южный':'south','south':'south','шығыс':'east','восточный':'east','east':'east','батыс':'west','западный':'west','west':'west','орталық':'central','центральный':'central','central':'central','новый':'new','жаңа':'new'}
_NAME_ALIASES={'абая':'абай','абайдың':'абай','сатпаева':'сатпаев','сейфуллина':'сейфуллин','байтурсынова':'байтурсынов','байтұрсынұлы':'байтурсынов','торайгырова':'торайгыров','торайғыров':'торайгыров','тұран':'туран'}

def _name(value):
    words=normalized(value).split()
    return ' '.join(_NAME_ALIASES.get(word,word) for word in words if word not in ('дом','д','үй'))

def extract_location(text='',address='',district='',object_name=''):
    """Normalize only explicit locations; never invent coordinates/addresses."""
    for candidate in [str(address or ''),str(text or '')]:
        match=_FORWARD.search(candidate) or _REVERSE.search(candidate)
        if match:
            kind=match.group('kind').lower()
            category='avenue' if kind.startswith(('пр','даңғ')) else 'district' if kind.startswith(('мкр','микро','ықшам')) else 'lane' if kind.startswith(('пер',)) else 'street'
            house=match.group('house').lower().replace('а','a').replace('в','b')
            key=f'{category}:{_name(match.group("name"))}:{house}'
            return {'key':key,'precision':'address','display':match.group(0).strip()}
    for candidate in [str(object_name or ''),str(text or '')]:
        match=_OBJECT.search(candidate)
        if match:
            kind=match.group('kind').lower()
            category='school' if kind.startswith(('школ','мектеп')) else 'clinic' if kind.startswith(('поликл','емхан')) else 'preschool' if kind.startswith(('балабақша','детсад')) else 'stop'
            return {'key':f'{category}:{match.group("number")}','precision':'object','display':match.group(0)}
    value=normalized(district)
    if value and value not in ('не указан','не указаны','көрсетілмеген','not specified') and 'скрыт' not in value:
        value=re.sub(r'\b(?:район|аудан|district)\b','',value).strip()
        return {'key':'district:'+_DISTRICTS.get(value,value),'precision':'district','display':str(district)}
    return {'key':'','precision':'unknown','display':''}

def normalize_address(address):
    return extract_location(address=address)['key']

def _stamp(value):
    try:
        stamp=datetime.fromisoformat(str(value).replace('Z','+00:00'))
        return stamp.replace(tzinfo=timezone.utc) if stamp.tzinfo is None else stamp.astimezone(timezone.utc)
    except (ValueError,TypeError): return None

def _similarity(left,right):
    if not left or not right: return 0.0
    numerator=sum(value*right.get(key,0) for key,value in left.items())
    denominator=math.sqrt(sum(v*v for v in left.values())*sum(v*v for v in right.values()))
    return numerator/denominator if denominator else 0.0

def _tfidf(counters):
    frequencies=Counter(key for counter in counters for key in counter)
    count=max(1,len(counters))
    return [{key:(1+math.log(value))*(1+math.log((count+1)/(frequencies[key]+1))) for key,value in counter.items()} for counter in counters]

def lexical_similarity(left,right):
    """Pair score for suggestions; cross-language synonyms are explicit evidence."""
    words=_tfidf([Counter(_word_tokens(left)),Counter(_word_tokens(right))])
    chars=_tfidf([Counter(_chars(left)),Counter(_chars(right))])
    a,b=set(canonical_terms(left)),set(canonical_terms(right))
    word=_similarity(*words);char=_similarity(*chars);synonym=len(a&b)/max(1,len(a|b))
    return {'score':round(.45*word+.25*char+.30*synonym,4),'word':round(word,4),'char':round(char,4),'synonym':round(synonym,4),'matched_terms':sorted(a&b),'method':METHOD}

def rank_items(query,items,limit=20,min_score=.08,include_private=False):
    """Rank caller-authorized items. Default excludes every Direct record."""
    candidates=[item for item in items if include_private or not _private(item)]
    if not str(query).strip() or not candidates:return []
    candidates=candidates[:20000]
    texts=[str(item.get('text','')) for item in candidates]
    wc=[Counter(_word_tokens(query))]+[Counter(_word_tokens(text)) for text in texts]
    cc=[Counter(_chars(query))]+[Counter(_chars(text)) for text in texts]
    words,chars=_tfidf(wc),_tfidf(cc)
    query_topics=set(canonical_terms(query));qloc=extract_location(query)
    results=[]
    for i,(item,body) in enumerate(zip(candidates,texts),1):
        word=_similarity(words[0],words[i]);char=_similarity(chars[0],chars[i])
        terms=query_topics&set(canonical_terms(body));synonym=len(terms)/max(1,len(query_topics))
        score=.45*word+.20*char+.35*synonym
        iloc=extract_location(body,item.get('address'),item.get('district'),item.get('object'))
        location_match=bool(qloc['key'] and qloc['key']==iloc['key'])
        if qloc['precision'] in ('address','object'):
            if iloc['precision'] in ('address','object') and qloc['key']!=iloc['key']:score*=.25
            elif location_match:score=min(1,score+.15)
        if score<min_score:continue
        results.append({'item':item,'score':round(score,4),'matched_terms':sorted(terms),
                        'explanation':{'method':METHOD,'word':round(word,4),'char':round(char,4),'synonym':round(synonym,4),'location_match':location_match}})
    return sorted(results,key=lambda match:(-match['score'],str(match['item'].get('id',''))))[:max(0,min(int(limit),1000))]

def _location(item):
    return extract_location(item.get('text',''),item.get('address',''),item.get('district',''),item.get('object',''))

def _topics(item):
    terms=set(canonical_terms(item.get('text','')))
    if not terms:
        terms=set(canonical_terms(item.get('problem_type','')))
    return terms

def _time_close(item,other,hours):
    a,b=_stamp(item.get('published_at')),_stamp(other.get('published_at'))
    return bool(a and b and abs((a-b).total_seconds())<=hours*3600)

def choose_cluster(item,existing,window_days=30):
    """Conservative suggestion. Manual overrides and privacy boundaries win.

    For automatic clusters the caller should retain cluster_started_at returned
    here; this prevents an incident from growing forever through rolling links.
    """
    if item.get('manual_cluster_id'):
        return {'cluster_id':item['manual_cluster_id'],'score':1.0,'method':'manual','reason':'operator_override','candidate_item_ids':[],'cluster_started_at':item.get('cluster_started_at') or item.get('published_at')}
    location=_location(item);topics=_topics(item);best=None
    ident=str(item.get('id') or normalized(item.get('text','')))
    fresh='auto-'+hashlib.sha256((ident+'|'+str(item.get('published_at',''))+'|'+str(_private(item))).encode()).hexdigest()[:16]
    for other in existing:
        if str(other.get('id'))==str(item.get('id')):continue
        if _private(item)!=_private(other):continue
        if other.get('manual_cluster_id'):continue  # never extend an operator-made group automatically
        if not _time_close(item,other,max(1,window_days)*24):continue
        anchor={**other,'published_at':other.get('cluster_started_at') or other.get('published_at')}
        if not _time_close(item,anchor,max(1,window_days)*24):continue
        if item.get('department_id') and other.get('department_id') and item['department_id']!=other['department_id']:continue
        if item.get('city') and other.get('city') and normalized(item['city'])!=normalized(other['city']):continue
        other_topics=_topics(other)
        if not topics or not topics&other_topics:continue
        other_loc=_location(other)
        same_location=bool(location['key'] and location['key']==other_loc['key'])
        explicit=location['precision'] in ('address','object') and other_loc['precision'] in ('address','object')
        if explicit and not same_location:continue
        similarity=lexical_similarity(item.get('text',''),other.get('text',''))
        # Explicit place + same domain topic supports a bilingual paraphrase;
        # district-only/unknown place needs much stronger lexical evidence.
        score=max(similarity['score'],.82) if explicit and same_location else similarity['score']
        if not explicit and (not same_location or score<.78):continue
        if score<.78:continue
        candidate={'cluster_id':other.get('cluster_id') or fresh,'score':round(score,4),'method':METHOD,
                   'reason':'same_explicit_location_and_topic' if explicit else 'same_district_and_strong_text_overlap',
                   'candidate_item_ids':[other.get('id')],'cluster_started_at':other.get('cluster_started_at') or other.get('published_at')}
        if not best or candidate['score']>best['score']:best=candidate
    return best or {'cluster_id':fresh,'score':0.0,'method':METHOD,'reason':'new_issue_no_safe_match','candidate_item_ids':[],'cluster_started_at':item.get('published_at')}

def reconcile_clusters(items,window_days=30):
    """Deterministic proposals only; operator split/merge IDs remain unchanged."""
    result={};processed=[]
    for item in sorted(items,key=lambda row:(str(row.get('published_at','')),str(row.get('id','')))):
        suggestion=choose_cluster(item,processed,window_days)
        result[str(item['id'])]=suggestion
        processed.append({**item,'cluster_id':suggestion['cluster_id'],'cluster_started_at':suggestion['cluster_started_at']})
    return result

def find_near_duplicates(item,existing,window_hours=72,threshold=.86):
    """Advisory repost candidates. Similar complaints by different people stay."""
    results=[];body=normalized(item.get('text',''));location=_location(item)
    if len(body)<20:return []
    for other in existing:
        if str(other.get('id'))==str(item.get('id')) or _private(other)!=_private(item):continue
        if not _time_close(item,other,window_hours):continue
        other_loc=_location(other)
        if location['precision'] in ('address','object') and other_loc['precision'] in ('address','object') and location['key']!=other_loc['key']:continue
        sim=lexical_similarity(body,other.get('text',''))
        # Synonym-only agreement is not proof of duplicate authorship/content.
        score=.65*sim['word']+.35*sim['char']
        exact=body==normalized(other.get('text',''))
        if exact:score=1.0
        if score>=threshold:
            results.append({'id':other.get('id'),'score':round(score,4),'reason':'normalized_text_match' if exact else 'high_lexical_overlap','advisory':True})
    return sorted(results,key=lambda candidate:-candidate['score'])[:10]
