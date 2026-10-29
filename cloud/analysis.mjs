/* Free, deterministic lexical baseline. No pretrained embeddings or paid API.
   Similarity/confidence scores are heuristics, not calibrated probabilities. */
export const ANALYSIS_ENGINE='lexical_rules_synonyms';
export const RETRIEVAL_ENGINE='lexical_tfidf_synonyms';
const SYNONYMS=[
 ['heating','Отопление','utilities','отопл\\w*|батаре\\w*|теплоснабж\\w*|радиатор\\w*|жылу\\w*|heating|radiators?'],
 ['water','Водоснабжение','utilities','водоснабж\\w*|водопровод\\w*|вод[аыуе]|су(?:\\s+құбыр\\w*)?|water(?:\\s+supply)?'],
 ['waste','Вывоз отходов','utilities','мусор\\w*|контейнер\\w*|вывоз\\w*\\s+отход\\w*|қоқыс\\w*|waste\\s+collection|garbage|rubbish|bins?'],
 ['lift','Работа лифтов','utilities','лифт\\w*|elevators?|lifts?'],
 ['road','Ремонт дорог','transport','выбоин\\w*|ям[аыоуе]|асфальт\\w*|шұңқыр\\w*|жол\\w*|potholes?|road\\s+repairs?'],
 ['bus','Общественный транспорт','transport','автобус\\w*|маршрут\\w*|аялдама\\w*|public\\s+transport|buses?'],
 ['traffic_signal','Дорожная безопасность','transport','светофор\\w*|бағдаршам\\w*|traffic\\s+(?:light|signal)s?'],
 ['lighting','Освещение','improvement','фонар\\w*|освещ\\w*|жарықтандыр\\w*|жарық\\s+жоқ|шамдар?\\w*|street\\s+light\\w*|lighting'],
 ['playground','Детские площадки','improvement','детск\\w*\\s+площад\\w*|качел\\w*|ойын\\s+алаң\\w*|playgrounds?|swings?'],
 ['school','Школы и обучение','education','школ\\w*|учител\\w*|учебник\\w*|мектеп\\w*|мұғалім\\w*|schools?|teachers?'],
 ['preschool','Дошкольное образование','education','детсад\\w*|детск\\w*\\s+сад\\w*|балабақша\\w*|kindergartens?|preschool\\w*'],
 ['health','Медицинская помощь','health','поликлиник\\w*|больниц\\w*|врач\\w*|педиатр\\w*|скор\\w*\\s+помощ\\w*|емхана\\w*|дәрігер\\w*|жедел\\s+жәрдем|clinics?|hospitals?|ambulance|healthcare'],
 ['air','Качество воздуха','ecology','воздух\\w*|выброс\\w*|задымлен\\w*|дым\\w*|түтін\\w*|ауа\\w*|air\\s+quality|emissions?|smoke'],
 ['dump','Свалки','ecology','свалк\\w*|қоқыс\\s+үйінді\\w*|illegal\\s+dump\\w*'],
 ['animals','Бродячие животные','safety','бродяч\\w*|собак\\w*|қаңғыбас\\w*|иттер\\w*|stray\\s+(?:dog|animal)s?'],
 ['benefits','Социальные выплаты','social','пособ\\w*|льгот\\w*|жәрдемақы\\w*|social\\s+benefits?|welfare'],
 ['housing','Жилищная очередь','social','очеред\\w*\\s+на\\s+(?:жиль\\w*|квартир\\w*)|жилищн\\w*\\s+очеред\\w*|тұрғын\\s+үй\\s+кезег?\\w*|housing\\s+(?:waiting\\s+list|queue)'],
 ['culture','Культурные учреждения','culture','библиотек\\w*|кітапхана\\w*|музе\\w*|мұражай\\w*|театр\\w*|мәдениет\\w*|культур\\w*|librar\\w*|museums?|theatres?|cultur\\w*'],
 ['business','Поддержка бизнеса','business','предприним\\w*|аренд\\w*|рын[ок]\\w*|торгов\\w*|кәсіп\\w*|жалға\\s+алу|business|entrepreneur\\w*'],
 ['sewerage','Водоснабжение','utilities','канализац\\w*|кәріз\\w*|sewer\\w*'],
 ['snow','Благоустройство','improvement','снег\\w*|гололед\\w*|қар\\s+тазала\\w*|көктайғақ\\w*|snow\\s+remov\\w*'],
 ['greenery','Благоустройство','improvement','озелен\\w*|дерев\\w*|ағаш\\w*|landscap\\w*'],
 ['order','Безопасность и порядок','safety','полици\\w*|драк\\w*|төбелес\\w*|қоғамдық\\s+тәртіп|public\\s+order|police']
];
const LETTER='[\\p{L}\\p{N}_]';
const groups=SYNONYMS.map(([key,title,department_id,pattern])=>({key,title,department_id,pattern:new RegExp(`(?<!${LETTER})(?:${pattern.replace(/\\w/g,LETTER)})(?!${LETTER})`,'giu')}));
const defaults={education:'Образование',culture:'Культура',utilities:'ЖКХ',transport:'Дороги и транспорт',improvement:'Благоустройство',health:'Здравоохранение',ecology:'Экология',safety:'Безопасность и порядок',social:'Социальная защита',business:'Предпринимательство',other:'Прочее'};
const stop=new Set('и в на по к с у а но для из как это мы вы о об от до за мен және да де бір осы туралы немесе мне нам нас вас что где когда почему очень уже тағы біздің вчера сегодня пожалуйста прошу можете болады керек бар сұраймын барлық қандай негізгі өтініштер көрсет покажи какие главные обращения проблемы the and a of to in for is are please show what which main reports requests about this that with has have was were'.split(' '));
const round=n=>Math.round(n*10000)/10000;
const privateItem=item=>Boolean(item.is_private)||item.source_type==='direct';
export function normalizeText(text){return String(text??'').normalize('NFKC').toLocaleLowerCase().replace(/ё/g,'е').replace(/https?:\/\/\S+/g,' ').replace(/[^\p{L}\p{N}_\s]/gu,' ').replace(/\s+/g,' ').trim()}
export function topicMatches(text){const value=String(text??'').normalize('NFKC').toLocaleLowerCase().replace(/ё/g,'е');return groups.flatMap(group=>{const matches=[...value.matchAll(group.pattern)].map(match=>match[0]);return matches.length?[{key:group.key,title:group.title,department_id:group.department_id,matches:[...new Set(matches)]}]:[]})}
export const canonicalTerms=text=>topicMatches(text).map(match=>match.key);
const words=text=>normalizeText(text).split(' ').filter(word=>word.length>2&&!stop.has(word)).flatMap(word=>word.length>6?[word,'stem:'+word.slice(0,6)]:[word]);
const chars=text=>normalizeText(text).split(' ').filter(word=>word.length>3&&!stop.has(word)).flatMap(word=>Array.from({length:word.length-2},(_,i)=>'c:'+word.slice(i,i+3)));
const counter=tokens=>tokens.reduce((result,token)=>(result[token]=(result[token]||0)+1,result),Object.create(null));
function vectors(counters){const df=Object.create(null);for(const item of counters)for(const key of Object.keys(item))df[key]=(df[key]||0)+1;return counters.map(item=>Object.fromEntries(Object.entries(item).map(([key,count])=>[key,(1+Math.log(count))*(1+Math.log((counters.length+1)/(df[key]+1)))])))}
function cosine(a,b){let numerator=0,left=0,right=0;for(const [key,value]of Object.entries(a)){numerator+=value*(b[key]||0);left+=value*value}for(const value of Object.values(b))right+=value*value;return left&&right?numerator/Math.sqrt(left*right):0}
function hash(value){let a=2166136261,b=2246822519;for(const character of String(value)){a=Math.imul(a^character.charCodeAt(0),16777619);b=Math.imul(b^character.charCodeAt(0),3266489917)}return(a>>>0).toString(16).padStart(8,'0')+(b>>>0).toString(16).padStart(8,'0')}
const aliases={'абая':'абай','абайдың':'абай','сатпаева':'сатпаев','сейфуллина':'сейфуллин','байтурсынова':'байтурсынов','байтұрсынұлы':'байтурсынов','торайгырова':'торайгыров','торайғыров':'торайгыров','тұран':'туран'};
const districtAliases={'солтүстік':'north','северный':'north','north':'north','оңтүстік':'south','южный':'south','south':'south','шығыс':'east','восточный':'east','east':'east','батыс':'west','западный':'west','west':'west','орталық':'central','центральный':'central','central':'central','новый':'new','жаңа':'new'};
const placeName=text=>normalizeText(text).split(' ').filter(word=>!['дом','д','үй'].includes(word)).map(word=>aliases[word]||word).join(' ');
const namePattern='[а-яёәіңғүұқөһa-z]+(?:[-\\s][а-яёәіңғүұқөһa-z]+){0,2}',housePattern='\\d+[a-zа-я]?(?:[/-]\\d+[a-zа-я]?)?';
const forwardAddress=new RegExp(`(?<!${LETTER})(?<kind>улиц[аеуы]?|ул\\.?|проспект[а-я]*|пр-т|пр\\.|переулок|пер\\.|микрорайон|мкр\\.?|көше|көшесі)\\s+(?<name>${namePattern})\\s*[,]?\\s*(?:д\\.?|дом|үй)?\\s*(?<house>${housePattern})(?!${LETTER})`,'iu');
const reverseAddress=new RegExp(`(?<!${LETTER})(?<name>${namePattern})\\s+(?<kind>көшесі|көш\\.|даңғылы|ықшамауданы)\\s*[,]?\\s*(?<house>${housePattern})(?:\\s*үй)?(?!${LETTER})`,'iu');
export function extractLocation(text='',address='',district='',object=''){
 for(const candidate of [address,text]){const match=String(candidate||'').match(forwardAddress)||String(candidate||'').match(reverseAddress);if(match){const kind=match.groups.kind.toLowerCase();const category=/^(пр|даңғ)/u.test(kind)?'avenue':/^(мкр|микро|ықшам)/u.test(kind)?'district':/^пер/u.test(kind)?'lane':'street';return{key:`${category}:${placeName(match.groups.name)}:${match.groups.house.toLowerCase().replace(/а/g,'a').replace(/в/g,'b')}`,precision:'address',display:match[0].trim()}}}
 for(const candidate of [object,text]){const match=String(candidate||'').match(/(школа|школе|школы|мектеп|поликлиника|поликлинике|емхана|балабақша|детсад|остановка)\s*№?\s*(\d+)(?!\d)/iu);if(match){const category=/^(школ|мектеп)/u.test(match[1].toLowerCase())?'school':/^(поликл|емхан)/u.test(match[1].toLowerCase())?'clinic':/^(балабақша|детсад)/u.test(match[1].toLowerCase())?'preschool':'stop';return{key:`${category}:${match[2]}`,precision:'object',display:match[0]}}}
 let value=normalizeText(district);if(value&&!['не указан','не указаны','көрсетілмеген','not specified'].includes(value)&&!value.includes('скрыт')){value=value.replace(/(?:район|аудан|district)/gu,'').trim();return{key:'district:'+(districtAliases[value]||value),precision:'district',display:String(district)}}return{key:'',precision:'unknown',display:''}
}
export const normalizeAddress=address=>extractLocation('',address).key;
const location=item=>extractLocation(item.text,item.address,item.district,item.object);
const topicSet=item=>new Set(canonicalTerms(item.text).concat(canonicalTerms(item.problem_type)));
function pair(left,right){const w=vectors([counter(words(left)),counter(words(right))]),c=vectors([counter(chars(left)),counter(chars(right))]);const a=new Set(canonicalTerms(left)),b=new Set(canonicalTerms(right)),matched=[...a].filter(key=>b.has(key));const word=cosine(...w),char=cosine(...c),synonym=matched.length/Math.max(1,new Set([...a,...b]).size);return{score:round(.45*word+.25*char+.3*synonym),word:round(word),char:round(char),synonym:round(synonym),matched_terms:matched,method:RETRIEVAL_ENGINE}}
export function rankItems(question,rows,limit=20){
 const query=String(question||'');if(!query.trim())return[];const items=rows.filter(item=>!privateItem(item)).slice(0,20000),texts=[query,...items.map(item=>item.text||'')];
 const w=vectors(texts.map(text=>counter(words(text)))),c=vectors(texts.map(text=>counter(chars(text)))),terms=new Set(canonicalTerms(query)),qloc=extractLocation(query);
 return items.map((item,index)=>{const word=cosine(w[0],w[index+1]),char=cosine(c[0],c[index+1]),matched=[...terms].filter(key=>canonicalTerms(item.text).includes(key)),synonym=matched.length/Math.max(1,terms.size),loc=location(item),location_match=Boolean(qloc.key&&qloc.key===loc.key);let score=.45*word+.20*char+.35*synonym;if(['address','object'].includes(qloc.precision)){if(['address','object'].includes(loc.precision)&&!location_match)score*=.25;else if(location_match)score=Math.min(1,score+.15)}return{item,score:round(score),matched_terms:matched,explanation:{method:RETRIEVAL_ENGINE,word:round(word),char:round(char),synonym:round(synonym),location_match}}}).filter(result=>result.score>=.08).sort((a,b)=>b.score-a.score||String(a.item.id).localeCompare(String(b.item.id))).slice(0,Math.max(0,Math.min(1000,limit)));
}
const timeClose=(item,other,hours)=>{const a=Date.parse(item.published_at),b=Date.parse(other.published_at);return Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=hours*3600000};
export function chooseCluster(item,existing,windowDays=30){
 if(item.manual_cluster_id)return{cluster_id:item.manual_cluster_id,score:1,method:'manual',reason:'operator_override',candidate_item_ids:[],cluster_started_at:item.cluster_started_at||item.published_at};
 const loc=location(item),topics=topicSet(item),fresh='auto-'+hash(`${item.id||normalizeText(item.text)}|${item.published_at||''}|${privateItem(item)}`);let best;
 for(const other of existing){if(String(other.id)===String(item.id)||privateItem(item)!==privateItem(other)||other.manual_cluster_id||!timeClose(item,other,Math.max(1,windowDays)*24)||!timeClose(item,{published_at:other.cluster_started_at||other.published_at},Math.max(1,windowDays)*24))continue;if(item.department_id&&other.department_id&&item.department_id!==other.department_id)continue;if(item.city&&other.city&&normalizeText(item.city)!==normalizeText(other.city))continue;const otherTopics=topicSet(other);if(![...topics].some(key=>otherTopics.has(key)))continue;const otherLoc=location(other),same=Boolean(loc.key&&loc.key===otherLoc.key),explicit=['address','object'].includes(loc.precision)&&['address','object'].includes(otherLoc.precision);if(explicit&&!same)continue;const similarity=pair(item.text,other.text);const score=explicit&&same?Math.max(.82,similarity.score):similarity.score;if(!explicit&&(!same||score<.78)||score<.78)continue;const candidate={cluster_id:other.cluster_id||fresh,score:round(score),method:RETRIEVAL_ENGINE,reason:explicit?'same_explicit_location_and_topic':'same_district_and_strong_text_overlap',candidate_item_ids:[other.id],cluster_started_at:other.cluster_started_at||other.published_at};if(!best||candidate.score>best.score)best=candidate}
 return best||{cluster_id:fresh,score:0,method:RETRIEVAL_ENGINE,reason:'new_issue_no_safe_match',candidate_item_ids:[],cluster_started_at:item.published_at};
}
export function nearDuplicates(item,existing,windowHours=72,threshold=.86){const body=normalizeText(item.text),loc=location(item);if(body.length<20)return[];return existing.flatMap(other=>{if(String(other.id)===String(item.id)||privateItem(item)!==privateItem(other)||!timeClose(item,other,windowHours))return[];const otherLoc=location(other);if(['address','object'].includes(loc.precision)&&['address','object'].includes(otherLoc.precision)&&loc.key!==otherLoc.key)return[];const same=body===normalizeText(other.text),sim=pair(body,other.text),score=same?1:.65*sim.word+.35*sim.char;return score>=threshold?[{id:other.id,score:round(score),reason:same?'normalized_text_match':'high_lexical_overlap',advisory:true}]:[]}).sort((a,b)=>b.score-a.score).slice(0,10)}

const positive=['спасибо','благодар','отличн','хорошо','прекрасн','молодцы','стало лучше','починили','исправили','устранили','рахмет','жақсы','керемет','жөнделді','👍','❤','😊'];
const negative=['не работает','не горит','не горят','нет воды','нет тепла','нет отопления','без воды','без тепла','отключ','холод','авари','прорыв','слом','плох','ужас','безобраз','опозд','задерж','не вывоз','не убир','не хватает','очеред','нехват','долго','опасн','яма','ямы','шұңқыр','жоқ','істемейді','жанбай','кешіг','ластан','ласта','жетісп','тапшы','қауіп','ұзақ күт','қиын','бұзыл','зиян','😡','👎','протеч','переполн','не выплач','не отвеч','дым','шум'];
const urgent=['авари','угроза жизни','угрожает жизни','утечка газа','прорыв','нет воды','нет тепла','нет отопления','без отопления','без воды','без тепла','пожар','затоп','су жоқ','жылу жоқ','газ иісі','өмірге қауіп'];
export function analyzeText(text,departments=[]){
 const raw=String(text||''),norm=normalizeText(raw),matches=topicMatches(raw);const deps=departments.length?departments:Object.entries(defaults).map(([id,name])=>({id,name,keywords:[]}));
 const scores=deps.map(dep=>{const configured=(dep.keywords||[]).filter(word=>String(word).length>2&&norm.includes(String(word).toLowerCase()));const topics=matches.filter(match=>match.department_id===dep.id);return{dep,evidence:[...new Set([...configured,...topics.flatMap(match=>match.matches)])],topics}}).sort((a,b)=>b.evidence.length-a.evidence.length);
 const winner=scores.find(entry=>entry.evidence.length)||{dep:deps.find(dep=>dep.id==='other')||{id:'other',name:'Прочее'},evidence:[],topics:[]};
 const count=winner.evidence.length,department_id=winner.dep.id,confidence=count?Math.min(.9,.52+.10*Math.min(count,3)):.40;
 const secondary=scores.filter(entry=>entry.dep.id!==department_id&&entry.evidence.length>=2&&entry.evidence.length>=count-1).slice(0,2).map(entry=>entry.dep.id);
 let tone=raw.toLowerCase().replace(/ё/g,'е').replace(/(?:больше\s+)?нет\s+(?:никаких\s+)?(?:ям|жалоб|проблем)(?![а-я])/gu,' устранено ').replace(/(?:мәселе|қауіп)\s+жоқ/gu,' шешілді ');
 let pos=positive.filter(word=>tone.includes(word)),neg=negative.filter(word=>tone.includes(word));
 if(/не\s+(?:очень\s+)?(?:хорош|отлич|рад)|рахмет емес/u.test(tone)){pos=[];neg.push('negated_positive')}
 if(pos.length&&neg.length&&/ну спасибо|ага|конечно|молодцы/u.test(tone)&&/не работает|опять|нет|жоқ/u.test(tone)){pos=[];neg.push('possible_irony')}
 if(neg.length===1&&neg[0]==='очеред'&&/как|где|когда|номер|проверить/u.test(tone))neg=[];
 const sentiment_score=Math.max(-1,Math.min(1,(pos.length-neg.length)*.32)),sentiment=sentiment_score>0?'positive':sentiment_score<0?'negative':'neutral';
 const districtMatch=raw.match(/(Северный|Южный|Восточный|Западный|Центральный|Новый|Солтүстік|Оңтүстік|Орталық)\s*(?:район|аудан)/iu),district=districtMatch?districtMatch[1]:'Не указан',loc=extractLocation(raw,'',district);
 const problem_type=winner.topics[0]?.title||winner.dep.name;const markers=urgent.filter(word=>norm.includes(word)),vulnerable=['дети','детей','пожил','инвалид','балалар','қарт','мүгедек'].filter(word=>norm.includes(word));
 const priority_score=Math.min(100,15+Math.floor(Math.abs(Math.min(sentiment_score,0))*30)+markers.length*24+Math.min(vulnerable.length,2)*8),priority=priority_score>=60?'high':priority_score>=32?'medium':'low';
 const kind=sentiment==='positive'&&pos.length?'thanks':/предлага|прошу установить|давайте|ұсынам|керек/u.test(norm)?'suggestion':raw.includes('?')&&sentiment!=='negative'?'question':sentiment==='negative'?'complaint':'information';
 const kazakh=/[әіңғүұқөһ]/iu.test(raw),russian=/(?:нет|не работает|спасибо|пожалуйста|вчера|сегодня|опять)/iu.test(raw),language=kazakh?(russian?'mixed':'kk'):'ru';
 return{department_id,departments:[department_id,...secondary],confidence:round(confidence),explanation:'Бесплатная классификация по ключевым словам и словарю RU/KZ; признаки: '+winner.evidence.slice(0,4).join(', ')+'; оценка уверенности не калибрована',sentiment,sentiment_score:round(sentiment_score),language,district,address:loc.precision==='address'?loc.display:'',object:loc.precision==='object'?loc.display:'',problem_type,kind,priority,priority_score,priority_explanation:'Тональность и интенсивность; срочность: '+markers.join(', '),needs_review:confidence<.6,cluster_id:'lex-'+hash(department_id+'|'+problem_type+'|'+(loc.key||norm)),analysis_engine:ANALYSIS_ENGINE};
}
