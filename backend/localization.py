"""Presentation strings and query aliases. Stored records and API enums are unchanged."""
import re

LANGUAGES=('ru','kk','en')
def language(value): return value if value in LANGUAGES else 'ru'

DEPARTMENT_NAMES={
 'education':('Образование','Білім беру','Education'),
 'culture':('Культура','Мәдениет','Culture'),
 'utilities':('ЖКХ','ТКШ','Utilities'),
 'transport':('Дороги и транспорт','Жолдар және көлік','Roads and transport'),
 'improvement':('Благоустройство','Абаттандыру','Public spaces'),
 'health':('Здравоохранение','Денсаулық сақтау','Healthcare'),
 'ecology':('Экология','Экология','Environment'),
 'safety':('Безопасность и порядок','Қауіпсіздік және тәртіп','Safety and public order'),
 'social':('Социальная защита','Әлеуметтік қорғау','Social protection'),
 'business':('Предпринимательство','Кәсіпкерлік','Business'),
 'other':('Прочее','Өзге','Other'),
}
TOPIC_NAMES={
 'Отопление':('Жылыту','Heating'), 'Водоснабжение':('Сумен жабдықтау','Water supply'),
 'Вывоз отходов':('Қоқыс шығару','Waste collection'), 'Работа лифтов':('Лифтілердің жұмысы','Elevators'),
 'Ремонт дорог':('Жол жөндеу','Road repairs'), 'Общественный транспорт':('Қоғамдық көлік','Public transport'),
 'Дорожная безопасность':('Жол қауіпсіздігі','Road safety'), 'Освещение':('Жарықтандыру','Street lighting'),
 'Детские площадки':('Балалар алаңдары','Playgrounds'), 'Школы и обучение':('Мектептер және оқу','Schools and education'),
 'Дошкольное образование':('Мектепке дейінгі білім беру','Preschool education'),
 'Медицинская помощь':('Медициналық көмек','Medical care'), 'Качество воздуха':('Ауа сапасы','Air quality'),
 'Свалки':('Қоқыс үйінділері','Illegal dumping'), 'Бродячие животные':('Қаңғыбас жануарлар','Stray animals'),
 'Социальные выплаты':('Әлеуметтік төлемдер','Social benefits'), 'Жилищная очередь':('Тұрғын үй кезегі','Housing waiting list'),
 'Культурные учреждения':('Мәдениет мекемелері','Cultural institutions'),
 'Поддержка бизнеса':('Бизнесті қолдау','Business support'),
}

def department_name(ident,name,lang='ru'):
    lang=language(lang); known=DEPARTMENT_NAMES.get(ident)
    # A user's renamed department remains their own content.
    return known[LANGUAGES.index(lang)] if known and name==known[0] else name

def topic_name(name,lang='ru'):
    lang=language(lang)
    if lang=='ru': return name
    if name in TOPIC_NAMES: return TOPIC_NAMES[name][0 if lang=='kk' else 1]
    for ident,names in DEPARTMENT_NAMES.items():
        if name==names[0]: return names[LANGUAGES.index(lang)]
    return name

STRINGS={
 'ru':{
  'digest_title':'Сводка за {period}. Публичных обращений: {count}.',
  'day':'день','week':'неделю',
  'digest_row':'{department}: {count}, негативных {negative}, высокого приоритета {high}, решено или закрыто {resolved}. Темы: {topics}.',
  'review':'Резюме сформировано по агрегатам и требует проверки сотрудником.',
  'empty':'По вашему запросу публичных обращений не найдено. Измените период или тему.',
  'answer':'Найдено {count} публичных обращений. Основные темы: {topics}. Высокий приоритет: {high}. Сначала проверьте приведённые обращения и подтвердите исполнителя. Ответ составлен по текущей базе; приватные сообщения не включены.',
  'llm_unavailable':'Сервис языковой модели недоступен; показана локальная сводка.',
  'report':'{department}. Неделя {start} — {end}. Публичных обращений: {count}. Негативных: {negative}. Высокий приоритет: {high}. Решено или закрыто: {resolved}. Основные темы: {topics}.',
  'no_items':'нет обращений',
 },
 'kk':{
  'digest_title':'{period} қорытынды. Ашық өтініштер саны: {count}.',
  'day':'Бір күндік','week':'Бір апталық',
  'digest_row':'{department}: {count}, теріс пікірлер {negative}, жоғары басымдық {high}, шешілген немесе жабылған {resolved}. Тақырыптар: {topics}.',
  'review':'Қорытынды жиынтық көрсеткіштерден жасалды және қызметкердің тексеруін қажет етеді.',
  'empty':'Сұрауыңыз бойынша ашық өтініштер табылмады. Кезеңді немесе тақырыпты өзгертіңіз.',
  'answer':'{count} ашық өтініш табылды. Негізгі тақырыптар: {topics}. Жоғары басымдық: {high}. Алдымен көрсетілген өтініштерді тексеріп, орындаушыны растаңыз. Жауап ағымдағы деректерге негізделген; жеке хабарламалар енгізілмеді.',
  'llm_unavailable':'Тілдік модель сервисі қолжетімсіз; жергілікті қорытынды көрсетілді.',
  'report':'{department}. Апта {start} — {end}. Ашық өтініштер саны: {count}. Теріс пікірлер: {negative}. Жоғары басымдық: {high}. Шешілген немесе жабылған: {resolved}. Негізгі тақырыптар: {topics}.',
  'no_items':'өтініштер жоқ',
 },
 'en':{
  'digest_title':'{period} summary. Public submissions: {count}.',
  'day':'Daily','week':'Weekly',
  'digest_row':'{department}: {count}, negative {negative}, high priority {high}, resolved or closed {resolved}. Topics: {topics}.',
  'review':'This summary is based on aggregate metrics and requires staff review.',
  'empty':'No public submissions match your query. Try a different period or topic.',
  'answer':'Found {count} public submissions. Main topics: {topics}. High priority: {high}. Review the cited submissions and confirm the responsible department. This answer uses the current database; private messages are excluded.',
  'llm_unavailable':'The language model service is unavailable; a local summary is shown.',
  'report':'{department}. Week {start} — {end}. Public submissions: {count}. Negative: {negative}. High priority: {high}. Resolved or closed: {resolved}. Main topics: {topics}.',
  'no_items':'no submissions',
 },
}
def text(key,lang='ru',**values): return STRINGS[language(lang)][key].format(**values)

STRINGS['ru'].update({
 'events_heading':'События, требующие внимания',
 'event_line':'{title}: {count} обращений из {sources} источников; нерешено {open_count}. Район: {district}. Основание: {references}.',
 'comparison':'Сравнение равных периодов: {current} обращений против {previous}, изменение {delta}. Негативных: {negative} против {previous_negative}.',
 'unknown_district':'не указан',
 'event_detail':'Тема: {topic}. От {first_seen} до {last_seen}; негативных обращений {negative}.',
 'citations_label':'Исходные обращения',
})
STRINGS['kk'].update({
 'events_heading':'Назар аударуды қажет ететін оқиғалар',
 'event_line':'{title}: {sources} дереккөзден {count} өтініш; шешілмегені {open_count}. Аудан: {district}. Негіздеме: {references}.',
 'comparison':'Бірдей кезеңдерді салыстыру: {current} және {previous} өтініш, өзгеріс {delta}. Теріс пікірлер: {negative} және {previous_negative}.',
 'unknown_district':'көрсетілмеген',
 'event_detail':'Тақырып: {topic}. {first_seen} — {last_seen}; теріс өтініштер {negative}.',
 'citations_label':'Бастапқы өтініштер',
})
STRINGS['en'].update({
 'events_heading':'Events requiring attention',
 'event_line':'{title}: {count} submissions from {sources} sources; {open_count} unresolved. District: {district}. Evidence: {references}.',
 'comparison':'Equal-period comparison: {current} submissions versus {previous}, change {delta}. Negative submissions: {negative} versus {previous_negative}.',
 'unknown_district':'unspecified',
 'event_detail':'Topic: {topic}. From {first_seen} to {last_seen}; negative submissions: {negative}.',
 'citations_label':'Original submissions',
})

ALIASES={
 'education':['education','schools','school','kindergarten','preschool','білім','мектеп','балабақша'],
 'culture':['culture','cultural','library','libraries','museum','мәдениет','кітапхана','мұражай'],
 'utilities':['utilities','utility','heating','water supply','waste collection','elevator','жкх','ткш','коммуналдық','жылу','сумен жабдықтау','қоқыс шығару'],
 'transport':['transport','roads','road','bus','traffic','көлік','жол','автобус','бағдаршам'],
 'improvement':['urban improvement','landscaping','street lighting','playground','courtyard','абаттандыру','аббаттандыру','жарықтандыру','аула','балалар алаң'],
 'health':['healthcare','health care','health','hospital','clinic','medicine','денсаулық','емхана','аурухана','дәрігер'],
 'ecology':['environment','ecology','pollution','air quality','illegal dumping','экология','қоршаған орта','ауа сапасы','ластан'],
 'safety':['safety','public order','security','stray animals','қауіпсіздік','тәртіп','қаңғыбас'],
 'social':['social protection','social benefits','housing waiting list','welfare','әлеуметтік','жәрдемақы','тұрғын үй кезегі'],
 'business':['business','entrepreneurship','entrepreneur','market','permit','кәсіпкер','кәсіпкерлік','бизнес','нарық'],
 'other':['other','басқа','прочее'],
}
DISTRICT_ALIASES={
 'Центральный':['central','central district','орталық','орталық аудан'],
 'Северный':['north','northern','солтүстік'],
 'Южный':['south','southern','оңтүстік'],
 'Восточный':['east','eastern','шығыс'],
 'Западный':['west','western','батыс'],
 'Новый':['new district','жаңа аудан'],
 'Орталық':['central','орталық'], 'Солтүстік':['north','northern','солтүстік'], 'Оңтүстік':['south','southern','оңтүстік'],
}
NEGATIVE=('негатив','жалоб','отрицател','negative','complaint','complaints','теріс','шағым','наразылық')
POSITIVE=('положител','благодар','positive','thanks','thankful','оң пікір','алғыс')
NEUTRAL=('нейтрал','neutral','бейтарап')
WEEK=('недел','week','past 7 days','last 7 days','апта','соңғы жеті күн','соңғы 7 күн')
DAY=('сегодня','сутки','24 час','today','24 hours','last day','past day','бүгін','тәулік','24 сағат')
GENERIC=set('какие главные проблемы обращения покажи показать расскажи сводка дайджест аналитика город города всего сколько есть что происходит самые важные приоритетные публичные жители население дай данные все сейчас what which main problems submissions appeals requests show display tell summary digest analytics city total how many are the most important public residents data all now please about for from last past over and with this give of қандай негізгі мәселелер өтініштер өтініштерді көрсет көрсетіңіз айтыңыз қорытынды қала қаланың қанша бар қазір барлық деректер туралы бойынша маған соңғы осы беріңіз'.split())

def contains(query,term):
    if re.fullmatch(r'[a-z0-9 ]+',term): return bool(re.search(r'(?<![a-z0-9])'+re.escape(term)+r'(?![a-z0-9])',query))
    return term in query

def matched_departments(query,departments):
    explicit=[]
    for dep in departments:
        names=DEPARTMENT_NAMES.get(dep['id'],())
        terms=[dep['name'].lower(),dep['id']]+[name.lower() for name in names]+ALIASES.get(dep['id'],[])
        if any(contains(query,t) for t in terms): explicit.append(dep['id'])
    if explicit: return explicit
    return [dep['id'] for dep in departments if any(contains(query,str(k).lower()) for k in dep.get('keywords',[]) if len(str(k))>3)]

def matched_districts(query,districts):
    return {d for d in districts if any(contains(query,t) for t in [d.lower()]+DISTRICT_ALIASES.get(d,[]))}

def report_text(report,lang='ru'):
    metrics=report.get('metrics')
    if not metrics: return report.get('text','')
    return text('report',lang,department=department_name(report['department_id'],report.get('department_name',''),lang),
        start=report['period_start'][:10],end=report['display_period_end'],count=metrics['count'],negative=metrics['negative'],high=metrics['high'],resolved=metrics['resolved'],
        topics='; '.join(f'{topic_name(name,lang)}: {count}' for name,count in metrics['topics']) or text('no_items',lang))
