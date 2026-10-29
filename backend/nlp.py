"""Offline bilingual MVP NLP: supervised multinomial NB plus transparent rules.

Confidence is an evidence heuristic, not a calibrated probability. Training
examples are curated synthetic phrases, never real citizen records.
"""
from collections import Counter, defaultdict
import hashlib
import math
import re
import unicodedata
from retrieval import topic_matches, extract_location

DEPARTMENTS = [
    {"id":"education","name":"Образование","keywords":["школ","детсад","детск сад","учител","учеб","ученик","мектеп","балабақша","мұғалім","обучен","столов"],"responsible":"Отдел образования"},
    {"id":"culture","name":"Культура","keywords":["культур","библиотек","музей","концерт","театр","мероприят","кітапхана","мәдениет","дом культур","сахна"],"responsible":"Отдел культуры"},
    {"id":"utilities","name":"ЖКХ","keywords":["отоплен","водоснабж","воды","вода","тепло","тепла","батаре","лифт","мусор","канализац","тариф","жылу","су жоқ","қоқыс","коммунал"],"responsible":"Отдел ЖКХ"},
    {"id":"transport","name":"Дороги и транспорт","keywords":["дорог","асфальт","яма","ямы","автобус","светофор","маршрут","парков","остановк","жол","аялдама","бағдаршам","көлік"],"responsible":"Отдел транспорта"},
    {"id":"improvement","name":"Благоустройство","keywords":["двор","фонар","освещен","площадк","озелен","снег","тротуар","скамей","аула","жарық","ойын алаң","ағаш","лавоч"],"responsible":"Отдел благоустройства"},
    {"id":"health","name":"Здравоохранение","keywords":["поликлиник","больниц","врач","скор","лекарств","медицин","пациент","емхана","дәрігер","жедел жәрдем","дәрі","стоматолог"],"responsible":"Отдел здравоохранения"},
    {"id":"ecology","name":"Экология","keywords":["выброс","свалк","воздух","загрязн","эколог","дым","шум","түтін","ауа","ластан","завод","өзен"],"responsible":"Отдел экологии"},
    {"id":"safety","name":"Безопасность и порядок","keywords":["собак","бродяч","полици","драк","преступ","опасн","нарушен поряд","қауіп","иттер","төбелес","порядок"],"responsible":"Отдел безопасности"},
    {"id":"social","name":"Социальная защита","keywords":["пособ","льгот","жиль","социальн","инвалид","пенси","очередь на квартир","жәрдемақы","тұрғын үй","мүгедек","көмек"],"responsible":"Отдел социальной защиты"},
    {"id":"business","name":"Предпринимательство","keywords":["предприним","разрешен","рынок","рынк","аренд","бизнес","торгов","кәсіп","нарық","жалға","дүкен","лиценз"],"responsible":"Отдел предпринимательства"},
    {"id":"other","name":"Прочее","keywords":["прочее","жалпы","разное"],"responsible":"Единая приёмная"},
]

TRAINING = {
 "education":["Школе требуются учителя математики и новые учебники", "Детский сад не принимает детей нет свободных мест", "Питание учеников в школьной столовой", "Качество обучения и ремонт здания школы", "Мектепке мұғалім мен оқулық қажет", "Балабақшада балаларға орын жетіспейді", "Оқушылардың мектептегі тамағы туралы сұрақ"],
 "culture":["В библиотеку поступили книги для читателей", "Концерт и выставка в доме культуры", "В музее открывают новую экспозицию", "Нужно обновить сцену городского театра", "Кітапхана жаңа кітаптар алды", "Мәдениет үйінде концерт өтеді", "Мұражай көрмесіне билеттер"],
 "utilities":["В доме холодные батареи отопление не работает", "Отсутствует горячая вода водоснабжение отключено", "Мусорные контейнеры не вывозят коммунальные службы", "Лифт в подъезде сломан канализация протекает", "Үйде жылу мен ыстық су жоқ", "Қоқыс контейнерлері толып кетті", "Лифт істемейді су құбыры жарылды"],
 "transport":["Автобусный маршрут изменили остановка далеко", "На дороге ямы нужен ремонт асфальта", "Светофор на перекрестке не работает", "Организуйте парковку и расписание транспорта", "Жолда шұңқыр көп асфальт бұзылған", "Автобус аялдамаға кеш келеді", "Бағдаршам істемейді көлік кептелісі"],
 "improvement":["Во дворе не горят фонари освещение отсутствует", "Детская площадка требует ремонта качелей", "На тротуаре снег нужно убрать", "Посадите деревья и установите скамейки", "Аулада жарық жоқ шамдар жанбайды", "Балалар ойын алаңын жөндеу керек", "Ағаш отырғызу және қар тазалау"],
 "health":["В поликлинике очередь на прием к врачу", "В больнице нет необходимых лекарств", "Скорая помощь долго едет к пациенту", "Нужны медицинские специалисты и педиатр", "Емханада дәрігерге кезек көп", "Жедел жәрдем кешігіп келді", "Ауруханада дәрі жетіспейді"],
 "ecology":["Завод выбрасывает дым загрязнение воздуха", "За городом образовалась незаконная свалка", "Шум от предприятия мешает ночью", "Промышленные выбросы загрязняют реку", "Зауыт түтіні ауаны ластайды", "Өзенге лас қалдықтар төгіледі", "Экология және ауа сапасын тексеріңіз"],
 "safety":["Стая бродячих собак нападает на людей", "Ночью драка нужна полиция", "Нарушение общественного порядка во дворе", "Опасные животные и преступления", "Қаңғыбас иттер адамдарға шабуыл жасайды", "Көшеде төбелес полиция керек", "Қоғамдық қауіпсіздік пен тәртіп"],
 "social":["Когда выплатят социальное пособие", "Льготы для пенсионеров и инвалидов", "Очередь на жилье и получение квартиры", "Нужна социальная помощь многодетной семье", "Жәрдемақы қашан төленеді", "Мүгедек адамдарға әлеуметтік көмек", "Тұрғын үй кезегін қалай тексеруге болады"],
 "business":["Как получить разрешение на торговлю", "Аренда торгового места на рынке", "Поддержка малого бизнеса и предпринимателей", "Лицензия для открытия магазина", "Кәсіпкерлерге рұқсат алу тәртібі", "Нарықтағы орынның жалға алу бағасы", "Дүкен ашу үшін қандай құжат керек"],
 "other":["Хочу уточнить график работы приемной", "Где найти контакты акимата", "Как обратиться к руководителю города", "Сообщите дату личного приема", "Әкімдікке қалай хабарласуға болады", "Қабылдау кестесін айтыңыз", "Жалпы сұраққа жауап беріңіз"],
}

def normalize_text(text):
    text = unicodedata.normalize("NFKC", str(text)).lower().replace("ё", "е")
    text = re.sub(r"https?://\S+", " ", text)
    text = re.sub(r"[^\w\s]", " ", text, flags=re.UNICODE)
    return re.sub(r"\s+", " ", text).strip()

STOP = set("и в на по к с у а но для из как это мы вы о об от до за мен және да де бір осы туралы немесе мне нам нас вас что где когда почему очень уже тағы біздің везде вчера сегодня пожалуйста прошу можете болады керек".split())

def tokens(text):
    return [w[:6] if len(w)>6 else w for w in normalize_text(text).split() if len(w)>2 and w not in STOP and not w.isdigit()]

_counts, _totals, _vocab = {}, {}, set()
for _label, _examples in TRAINING.items():
    _counter = Counter(t for example in _examples for t in tokens(example))
    _counts[_label] = _counter
    _totals[_label] = sum(_counter.values())
    _vocab.update(_counter)

def _matches(text, patterns):
    return [p for p in patterns if p in text]

def _classify(text, departments, corrections):
    norm = normalize_text(text)
    words = tokens(norm)
    evidence = {d['id']:_matches(norm, d.get('keywords',[])) for d in departments}
    # Reviewed bilingual domain synonyms add evidence for paraphrases that do
    # not contain the configured stems. This remains a lexical baseline.
    for match in topic_matches(text):
        key=match['department_id']
        if key in evidence:
            evidence[key]=list(dict.fromkeys(evidence[key]+match['matches']))
    scores = {}
    for dep in departments:
        key = dep['id']
        counts = _counts.get(key, Counter())
        total = _totals.get(key, 0)
        lexical = len(evidence[key])
        # Average log-likelihood avoids message-length-driven posterior inflation.
        score = sum(math.log((counts.get(w,0)+.3)/(total+.3*len(_vocab))) for w in words)/max(1,len(words))
        scores[key] = score + lexical * .8
    ranked = sorted(scores, key=scores.get, reverse=True)
    primary = ranked[0] if ranked else 'other'
    known = sum(w in _vocab for w in words)
    if not any(evidence.values()) and known < 2:
        primary = 'other'
    corrections = corrections or []
    best_correction = None
    wordset = set(words)
    for correction in corrections[-300:]:
        example = set(tokens(correction.get('text','')))
        overlap = len(example & wordset) / max(1, len(example | wordset))
        target = correction.get('department_id') or next(iter(correction.get('departments',[])), None)
        if target in scores and overlap >= .65 and (not best_correction or overlap > best_correction[0]):
            best_correction = (overlap,target)
    if best_correction:
        primary = best_correction[1]
    count = len(evidence.get(primary,[]))
    margin = scores.get(ranked[0],0)-scores.get(ranked[1],0) if len(ranked)>1 else 0
    confidence = min(.94, .43 + min(count,3)*.12 + min(margin,.6)*.14 + min(known,4)*.025)
    if primary == 'other' and not count:
        confidence = min(confidence, .53)
    if best_correction:
        confidence = min(.95, .75 + best_correction[0]*.18)
    secondary = [key for key in ranked if key != primary and len(evidence[key])>=2 and scores[key] >= scores.get(primary,0)-.8]
    return primary, [primary]+secondary[:2], round(confidence,2), evidence.get(primary,[]), bool(best_correction)

POSITIVE = ["спасибо","благодар","отличн","хорошо","прекрасн","молодцы","порадовал","стало лучше","починили","исправили","устранили","ремонт завершен","рахмет","жақсы","керемет","қуаныш","жөнделді","👍","❤","😊"]
NEGATIVE = ["не работает","не горит","не горят","нет воды","нет тепла","нет отопления","без воды","без тепла","отключ","холод","авари","прорыв","слом","плох","ужас","безобраз","опозд","задерж","не вывоз","не убир","не хватает","очеред","нехват","долго","опасн","яма","ямы","шұңқыр","жоқ","істемейді","жанбай","кешіг","ластан","ласта","жетісп","тапшы","қауіп","ұзақ күт","қиын","бұзыл","зиян","😡","😠","👎","протеч","переполн","жалоб","мусор не","дым","не дожд","не выплач","не отвеч","шум"]
URGENT = ["авари","угроза жизни","угрожает жизни","утечка газа","прорыв","нет воды","нет тепла","нет отопления","без отопления","без воды","без тепла","пожар","затоп","су жоқ","жылу жоқ","газ иісі","өмірге қауіп"]
VULNERABLE = ["дети","детей","пожил","инвалид","балалар","қарт","мүгедек"]

def sentiment(text):
    low = text.lower().replace('ё','е')
    # Scope simple explicit negations; do not count a resolved fault as a new
    # complaint merely because its noun appears in a thank-you message.
    low=re.sub(r'\b(?:больше\s+)?нет\s+(?:никаких\s+)?(?:ям\b|жалоб\b|проблем\b)', ' устранено ', low)
    low=re.sub(r'\b(?:ям|жалоб|проблем)\s+(?:больше\s+)?нет\b', ' устранено ', low)
    low=re.sub(r'\bне\s+(?:опасно|плохо)\b', ' нормально ', low)
    low=re.sub(r'\b(?:мәселе|қауіп)\s+жоқ\b', ' шешілді ', low)
    pos = _matches(low, POSITIVE)
    neg = _matches(low, NEGATIVE)
    # Negated praise and sarcastic praise accompanying a concrete fault.
    negated = bool(re.search(r"не\s+(?:очень\s+)?(?:хорош|отлич|рад)|рахмет емес",low))
    if negated:
        pos=[]; neg.append('отрицание положительной оценки')
    if pos and neg and any(p in low for p in ['ну спасибо','ага','конечно','молодцы']) and any(n in low for n in ['не работает','опять','нет','жоқ']):
        pos=[]; neg.append('возможная ирония')
    # Ordinary informational use of queue is not automatically negative.
    if neg == ['очеред'] and any(k in low for k in ['как','где','когда','номер','проверить']):
        neg=[]
    score = max(-1,min(1,(len(pos)-len(neg))*.32))
    if score > 0: label='positive'
    elif score < 0: label='negative'
    else: label='neutral'
    return label, round(score,2), pos, neg

def mask_pii(text):
    """Conservative pattern mask; unsupported name/address forms need review."""
    text = str(text)
    text = re.sub(r"\b\d{12}\b", "[ИИН скрыт]", text)
    text = re.sub(r"(?<!\w)(?:\+?7|8)[\s(.-]*\d{3}[\s).\-]*\d{3}[\s.\-]*\d{2}[\s.\-]*\d{2}(?!\d)", "[телефон скрыт]", text)
    text = re.sub(r"\b[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}\b", "[email скрыт]", text)
    text = re.sub(r"(?i)(?:меня зовут|фио\s*[:=]?|аты\s*жөні\s*[:=]?|менің атым)\s+[А-ЯЁӘІҢҒҮҰҚӨҺа-яёәіңғүұқөһ-]+(?:\s+[А-ЯЁӘІҢҒҮҰҚӨҺа-яёәіңғүұқөһ-]+){0,2}", "[ФИО скрыто]", text)
    text = re.sub(r"\b[А-ЯЁӘІҢҒҮҰҚӨҺ][а-яёәіңғүұқөһ-]+(?:ов|ова|ев|ева|ин|ина)\s+[А-ЯЁӘІҢҒҮҰҚӨҺ][а-яёәіңғүұқөһ-]+(?:\s+[А-ЯЁӘІҢҒҮҰҚӨҺ][а-яёәіңғүұқөһ-]+)?", "[ФИО скрыто]", text)
    text = re.sub(r"\b[А-ЯЁӘІҢҒҮҰҚӨҺ][а-яёәіңғүұқөһ-]+\s+[А-ЯЁӘІҢҒҮҰҚӨҺ][а-яёәіңғүұқөһ-]+(?:ов|ова|ев|ева|ин|ина|ович|евич|овна|евна|ұлы|қызы)\b", "[ФИО скрыто]", text)
    text = re.sub(r"\b[А-ЯЁӘІҢҒҮҰҚӨҺ][а-яёәіңғүұқөһ-]+\s+[А-ЯЁӘІҢҒҮҰҚӨҺ][а-яёәіңғүұқөһ-]+\s+[А-ЯЁӘІҢҒҮҰҚӨҺ][а-яёәіңғүұқөһ-]+\b", "[ФИО скрыто]", text)
    text = re.sub(r"(?i)\b(?:ул\.?|улица|проспект|пр-т|переулок|мкр\.?|микрорайон|көше|көшесі)\s+[А-ЯЁӘІҢҒҮҰҚӨҺа-яёәіңғүұқөһ0-9-]+(?:\s+[А-ЯЁӘІҢҒҮҰҚӨҺа-яёәіңғүұқөһ-]+)?\s*,?\s*(?:д\.?|дом)?\s*\d+[А-Яа-яA-Za-z/-]*(?:\s*,?\s*(?:кв\.?|квартира|пәтер)\s*\d+)?", "[адрес скрыт]", text)
    text = re.sub(r"(?i)\b(?:кв\.?|квартира|пәтер)\s*\d+", "[квартира скрыта]", text)
    text = re.sub(r"(?i)\b[А-ЯЁӘІҢҒҮҰҚӨҺа-яёәіңғүұқөһ-]+\s+көшесі\s*,?\s*\d+(?:\s*үй)?", "[адрес скрыт]", text)
    return text

def is_spam(text):
    low = normalize_text(text)
    # Residents can legitimately complain about advertising; mere mention of a
    # regulated product is not evidence that the message is an advertisement.
    if re.search(r'(?:убрать|снять|удалить|запретить|жалуюсь|жалоба).{0,35}(?:реклам|казино|спам)',low):
        return False
    return bool(re.search(r"казино.*(?:бонус|играй|регистрац|выигр)|ставк[аи].*спорт|заработок.*без.*влож|кредит.*без.*отказ|промокод.*скид|купите.*подпиш|жедел несие|крипто.*доход",low)) or len(re.findall(r'https?://',str(text)))>5

TOPICS = [
 ('Отопление',['отоплен','батаре','тепла','тепло','жылу']),
 ('Водоснабжение',['воды','водоснабж','вода','су жоқ','құбыры']),
 ('Вывоз отходов',['мусор','контейнер','қоқыс']),
 ('Работа лифтов',['лифт']),
 ('Ремонт дорог',['ямы','яма','асфальт','шұңқыр','жол']),
 ('Общественный транспорт',['автобус','маршрут','аялдама']),
 ('Дорожная безопасность',['светофор','бағдаршам']),
 ('Освещение',['фонар','освещен','жарық','шамдар']),
 ('Детские площадки',['площадк','качел','ойын алаң']),
 ('Школы и обучение',['школ','мектеп','учител','мұғалім']),
 ('Дошкольное образование',['детсад','детск сад','балабақша']),
 ('Медицинская помощь',['поликлиник','емхана','врач','дәрігер','скор','жедел жәрдем']),
 ('Качество воздуха',['воздух','дым','выброс','түтін','ауа']),
 ('Свалки',['свалк']),
 ('Бродячие животные',['собак','бродяч','иттер']),
 ('Социальные выплаты',['пособ','жәрдемақы','льгот']),
 ('Жилищная очередь',['жиль','тұрғын үй','квартир']),
 ('Культурные учреждения',['библиотек','кітапхана','музей','театр','культур','мәдениет']),
 ('Поддержка бизнеса',['бизнес','предприним','аренд','кәсіп','рынок','рынк','торгов']),
]

def analyze(text, departments=None, corrections=None):
    departments = departments or DEPARTMENTS
    norm = normalize_text(text)
    primary, labels, confidence, evidence, corrected = _classify(text,departments,corrections)
    label, score, pos, neg = sentiment(text)
    kazakh = bool(re.search(r'[әіңғүұқөһ]',str(text).lower()))
    russian = bool(re.search(r'\b(?:нет|очень|не|улиц|двор|школ|спасибо|пожалуйста|когда|вчера|сегодня|опять)',str(text).lower()))
    language = 'mixed' if kazakh and russian else 'kk' if kazakh else 'ru'
    district_match=re.search(r'(?i)(Северный|Южный|Восточный|Западный|Центральный|Новый|Солтүстік|Оңтүстік|Орталық)\s*(?:район|аудан)?',str(text))
    district=district_match.group(1).capitalize() if district_match else 'Не указан'
    location=extract_location(text,district=district)
    address=location['display'] if location['precision']=='address' else ''
    object_match=re.search(r'(?i)(?:школа|школе|мектеп|дом|поликлиника|детсад|остановка)\s*№?\s*\d+|остановка\s+[«"][^»"]+[»"]',str(text))
    obj=object_match.group(0) if object_match else ''
    matches=topic_matches(text)
    topic=next((match['title'] for match in matches if match['department_id']==primary),next((name for name,markers in TOPICS if _matches(norm,markers)),next((d['name'] for d in departments if d['id']==primary),'Прочее')))
    if label=='positive' and pos: kind='thanks'
    elif any(k in norm for k in ['предлага','прошу установить','давайте','ұсынам','керек']): kind='suggestion'
    elif '?' in str(text) and label!='negative': kind='question'
    elif label=='negative': kind='complaint'
    else: kind='information'
    urgency=_matches(norm,URGENT)
    vulnerable=_matches(norm,VULNERABLE)
    priority_score=min(100,15+int(abs(min(score,0))*30)+len(urgency)*24+min(len(vulnerable),2)*8)
    priority='high' if priority_score>=60 else 'medium' if priority_score>=32 else 'low'
    locality=location['key'] or normalize_text(address or obj or district)
    # Unknown locality must not merge unrelated topics into a city-wide incident.
    if locality in ('','не указан'):
        locality='unspecified-'+hashlib.sha256(norm.encode()).hexdigest()[:8]
    cluster_id=hashlib.sha256(f'{primary}|{topic}|{locality}'.encode()).hexdigest()[:12]
    reason='Модель Naive Bayes на учебных RU/KZ-примерах'
    if evidence: reason+='; признаки: '+', '.join(evidence[:4])
    if corrected: reason+='; учтено похожее исправление оператора'
    reason+='; оценка уверенности не калибрована'
    priority_reason='Тональность и интенсивность'
    if urgency: priority_reason+='; срочность: '+', '.join(urgency[:3])
    if vulnerable: priority_reason+='; уязвимые группы'
    return dict(language=language,address=address,district=district,object=obj,problem_type=topic,
                departments=labels,department_id=primary,confidence=confidence,explanation=reason,
                sentiment=label,sentiment_score=score,kind=kind,priority=priority,priority_score=priority_score,
                priority_explanation=priority_reason,needs_review=confidence<.6,cluster_id=cluster_id)
