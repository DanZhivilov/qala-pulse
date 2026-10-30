'use strict';
/* Contextual help: plain text only. No network access or application state changes. */
(() => {
  const guide = (title, intro, steps, note) => ({
    title, intro, steps: steps.map(([stepTitle, text]) => ({title: stepTitle, text})), note
  });

  const guides = {
    overview: {
      ru: guide('Как пользоваться обзором', 'Начните с рабочих очередей и проблем, которые требуют действий.', [
        ['Выберите период', 'Задайте период над сводкой. В «Фильтрах» можно уточнить подразделение, источник, район и рабочее состояние.'],
        ['Откройте нужную очередь', 'Три показателя ведут к записям на проверку классификации, без исполнителя и с просроченным сроком. Эти группы могут пересекаться.'],
        ['Перейдите к проблеме', 'Нажмите на приоритетную проблему, чтобы увидеть её обращения. В «Последних изменениях» можно открыть запись из истории работы команды.'],
        ['Посмотрите подробности', '«Подробная аналитика» открывает графики и сравнения. Ниже также доступны дайджест, экспорт и загрузка сохранённых фильтров.']
      ], 'В браузерной демонстрации события вымышлены, изменения сохраняются в этом браузере. Общая база Павлодара содержит открытые новости, а не выборку обращений жителей.'),
      kk: guide('Шолуды пайдалану', 'Алдымен жұмыс кезектері мен әрекет етуді қажет ететін мәселелерді қараңыз.', [
        ['Кезеңді таңдаңыз', 'Шолудың үстінен кезеңді таңдаңыз. «Сүзгілер» арқылы бөлімді, дереккөзді, ауданды және жұмыс күйін нақтылауға болады.'],
        ['Қажетті кезекті ашыңыз', 'Үш көрсеткіш жіктеуді тексеруді қажет ететін, орындаушысы жоқ және мерзімі өткен жазбаларға апарады. Бір жазба бірнеше топқа кіруі мүмкін.'],
        ['Мәселеге өтіңіз', 'Басым мәселені басып, оған қатысты өтініштерді ашыңыз. «Соңғы өзгерістер» бөлімінен команда жұмыс істеген жазбаны ашуға болады.'],
        ['Толық мәліметті қараңыз', '«Толық талдау» графиктер мен салыстыруларды ашады. Төменде дайджест, экспорт және сақталған сүзгілерді жүктеу әрекеттері бар.']
      ], 'Браузердегі демонстрацияда оқиғалар ойдан шығарылған, өзгерістер осы браузерде сақталады. Павлодардың ортақ базасында тұрғындар өтініштерінің іріктемесі емес, ашық жаңалықтар бар.'),
      en: guide('Using the overview', 'Start with the work queues and issues that need action.', [
        ['Choose a period', 'Set the period above the overview. Open Filters to narrow the department, source, district or operational state.'],
        ['Open a work queue', 'The three metrics lead to classification reviews, unassigned records and overdue records. These groups can overlap.'],
        ['Inspect an issue', 'Select a priority issue to open its requests. Recent changes lets you open a record from the team’s activity history.'],
        ['Explore the details', 'Detailed analytics opens charts and comparisons. The actions below also provide a digest, export and saved filters.']
      ], 'Browser demo events are fictional and changes stay in this browser. The shared Pavlodar workspace contains public news, not a sample of resident requests.')
    },

    resident: {
      ru: guide('Демонстрация для жителя', 'Попробуйте создать обращение и проследить, как оно появляется в работе команды.', [
        ['Выберите роль жителя', 'В настройках профиля выберите демонстрационную роль «Житель». Откроется страница ваших обращений.'],
        ['Заполните обращение', 'Нажмите «Оставить обращение». Опишите проблему, укажите адрес и район, если он известен, затем отправьте форму.'],
        ['Следите за статусом', 'В списке своих обращений откройте созданную запись и посмотрите текущий статус. Служебные комментарии и администрирование жителю недоступны.'],
        ['Проверьте путь обращения', 'Через профиль переключитесь на администратора и найдите эту запись в ленте. После изменения статуса вернитесь к роли жителя, чтобы увидеть результат.']
      ], 'Это браузерная демонстрация. Отправка сохраняет учебную запись только в этом браузере и не передаёт её в акимат. Переключение ролей имитирует работу пользователей, а не создаёт реальные учётные записи.'),
      kk: guide('Тұрғынға арналған демонстрация', 'Өтініш жасап, оның команда жұмысында қалай пайда болатынын байқап көріңіз.', [
        ['Тұрғын рөлін таңдаңыз', 'Профиль баптауларынан «Тұрғын» демонстрациялық рөлін таңдаңыз. Өз өтініштеріңіздің беті ашылады.'],
        ['Өтінішті толтырыңыз', '«Өтініш қалдыру» түймесін басыңыз. Мәселені сипаттап, мекенжайын және белгілі болса ауданын көрсетіңіз, содан кейін пішінді жіберіңіз.'],
        ['Мәртебені қадағалаңыз', 'Өз өтініштеріңіз тізімінен жаңа жазбаны ашып, ағымдағы мәртебесін қараңыз. Тұрғынға қызметтік пікірлер мен әкімшілендіру қолжетімсіз.'],
        ['Өтініштің жолын тексеріңіз', 'Профиль арқылы әкімші рөліне ауысып, осы жазбаны тізімнен табыңыз. Мәртебесін өзгерткен соң, нәтижені көру үшін тұрғын рөліне оралыңыз.']
      ], 'Бұл — браузерлік демонстрация. Жіберу оқу жазбасын тек осы браузерде сақтайды, әкімдікке жолдамайды. Рөлдерді ауыстыру пайдаланушылардың жұмысын көрсетеді, нақты тіркелгілерді жасамайды.'),
      en: guide('Resident demonstration', 'Try submitting a request and follow how it enters the team’s workflow.', [
        ['Choose the resident role', 'In profile settings, select the Resident demo role. Your requests page will open.'],
        ['Complete the request', 'Select Submit a request. Describe the problem, enter its address and district if known, then submit the form.'],
        ['Track its status', 'Open the new record in your requests list and check its current status. Internal comments and administration are unavailable to residents.'],
        ['Follow the request through', 'Switch to Administrator through the profile and find the same record in the feed. After changing its status, return to Resident to see the result.']
      ], 'This is a browser demo. Submission saves a sample record only in this browser and does not send it to the akimat. Switching roles simulates users; it does not create real accounts.')
    },

    items: {
      ru: guide('Работа с лентой', 'Найдите запись, проверьте анализ и зафиксируйте решение сотрудника.', [
        ['Найдите нужное', 'Используйте поиск по тексту, период и фильтры. Сортировка по приоритету или уверенности помогает выбрать порядок проверки.'],
        ['Проверьте исходные данные', 'Откройте строку. Сравните текст и источник с предложенными подразделением, тональностью и объяснением системы. Кнопка «На проверку» оставляет очередь ручной проверки.'],
        ['Назначьте следующий шаг', 'При наличии прав выберите исполнителя, срок и статус. Статусы продвигаются последовательно; при завершении укажите результат работы.'],
        ['Сохраните и обсудите', 'Нажмите «Сохранить изменения». Комментарии команды добавляются отдельно; предыдущие действия видны в истории обращения.']
      ], 'Массовое добавление и импорт доступны только администратору; в общей базе импорт файлов недоступен. Экспорт учитывает фильтры и исключает Direct. В демо есть CSV и печать в PDF; XLSX и DOCX требуют локального сервера.'),
      kk: guide('Өтініштер тізімімен жұмыс', 'Жазбаны тауып, талдауды тексеріңіз және қызметкердің шешімін сақтаңыз.', [
        ['Қажетті жазбаны табыңыз', 'Мәтін бойынша іздеуді, кезеңді және сүзгілерді пайдаланыңыз. Басымдық не сенімділік бойынша сұрыптау тексеру ретін таңдауға көмектеседі.'],
        ['Бастапқы деректерді тексеріңіз', 'Жолды ашыңыз. Мәтін мен дереккөзді ұсынылған бөліммен, эмоциялық реңкпен және жүйе түсіндірмесімен салыстырыңыз. «Тексеруге» түймесі қолмен тексерілетін жазбаларды көрсетеді.'],
        ['Келесі әрекетті белгілеңіз', 'Құқығыңыз болса, орындаушыны, мерзімді және мәртебені таңдаңыз. Мәртебелер ретімен өзгереді; аяқтаған кезде жұмыс нәтижесін жазыңыз.'],
        ['Сақтап, пікір қосыңыз', '«Өзгерістерді сақтау» түймесін басыңыз. Команда пікірлері бөлек қосылады; бұрынғы әрекеттер өтініш тарихында көрінеді.']
      ], 'Жаппай қосу мен импорт тек әкімшіге қолжетімді; ортақ базада файл импорттау қолжетімсіз. Экспорт сүзгілерді ескереді және Direct мәтіндерін қоспайды. Демода CSV мен PDF-ке басып шығару бар; XLSX пен DOCX үшін жергілікті сервер қажет.'),
      en: guide('Working with the feed', 'Find a record, check the analysis and save the staff decision.', [
        ['Find a record', 'Use text search, the period and filters. Sort by priority or model confidence to choose what to review first.'],
        ['Check the evidence', 'Open a row. Compare its text and source with the suggested department, sentiment and explanation. Needs review narrows the feed to the manual review queue.'],
        ['Set the next action', 'With editing rights, choose an assignee, deadline and status. Statuses advance in sequence; record the outcome when completing the work.'],
        ['Save and discuss', 'Select Save changes. Team comments are added separately, and earlier actions appear in the request history.']
      ], 'Only administrators can add records in bulk or import files; file import is unavailable in the shared workspace. Exports use current filters and exclude Direct text. The demo supports CSV and print to PDF; XLSX and DOCX require the local server.')
    },

    problems: {
      ru: guide('Проблемы и карта', 'Здесь связанные записи объединены в проблемы, которые можно открыть списком или на карте.', [
        ['Выберите представление', 'Переключайтесь между карточками и картой. Период и фильтры действуют в обоих видах; записи без координат остаются доступны.'],
        ['Откройте точку', 'На карте выберите маркер, прочитайте карточку и откройте обращения. «Показать все точки» возвращает общий вид отмеченных мест.'],
        ['Проверьте локацию', 'В карточке точки посмотрите адрес и ссылку на источник координат. В списке «Без точной локации» доступны проблемы, для которых точка не подтверждена.'],
        ['Уточните группировку', 'Администратор или аналитик может выбрать несколько проблем для объединения либо выделить часть обращений через «Разделить». Статусы и история записей сохраняются.']
      ], 'На карту попадают только публичные записи с подтверждёнными координатами. В демо используются реальные места Павлодара, но сами события вымышлены. Приватные обращения Direct на карте не показываются.'),
      kk: guide('Мәселелер мен карта', 'Өзара байланысты жазбалар мәселелерге біріктірілген. Оларды карточкалардан немесе картадан ашуға болады.', [
        ['Көріністі таңдаңыз', 'Карточкалар мен карта арасында ауысыңыз. Кезең мен сүзгілер екі көріністе де қолданылады; координаттары жоқ жазбалар қолжетімді болып қалады.'],
        ['Нүктені ашыңыз', 'Картадан маркерді таңдап, карточканы оқыңыз және өтініштерді ашыңыз. «Барлық нүктелерді көрсету» белгіленген орындардың жалпы көрінісін қайтарады.'],
        ['Орнын тексеріңіз', 'Нүкте карточкасындағы мекенжай мен координаттар дереккөзіне сілтемені қараңыз. «Нақты орны жоқ» тізімінде нүктесі расталмаған мәселелер бар.'],
        ['Топтастыруды нақтылаңыз', 'Әкімші немесе талдаушы бірнеше мәселені біріктіре алады не «Бөлу» арқылы өтініштердің бір бөлігін бөлек шығара алады. Жазбалардың мәртебелері мен тарихы сақталады.']
      ], 'Картада координаттары расталған ашық жазбалар ғана көрсетіледі. Демода Павлодардың нақты орындары қолданылады, бірақ оқиғалар ойдан шығарылған. Жеке Direct өтініштері картада көрсетілмейді.'),
      en: guide('Issues and the map', 'Related records are grouped into issues that you can explore as cards or on a map.', [
        ['Choose a view', 'Switch between Cards and Map. The period and filters apply to both views, and records without coordinates remain available.'],
        ['Open a point', 'Select a map marker, read its card and open the requests. Show all points returns to an overview of the marked locations.'],
        ['Check the location', 'Read the address and follow the coordinate source link in the selected card. Without an exact location lists issues whose positions are unconfirmed.'],
        ['Refine the grouping', 'An administrator or analyst can select issues to merge, or use Split to move selected requests into another issue. Record statuses and history are preserved.']
      ], 'Only public records with confirmed coordinates appear on the map. Demo locations in Pavlodar are real, but the events are fictional. Private Direct requests are excluded from the map.')
    },

    departments: {
      ru: guide('Работа подразделений', 'Список помогает сравнить нагрузку и перейти к работе конкретной команды.', [
        ['Оцените очереди', 'Сверху показаны число подразделений, открытые и просроченные обращения. В строках видно, где остаётся больше незавершённой работы.'],
        ['Сравните показатели', 'Для каждой команды указаны общий объём, открытые записи, просрочка, доля негатива, время до передачи и доля обработанных обращений.'],
        ['Откройте обращения', 'Нажмите «Открыть обращения» у подразделения. В ленте можно назначить исполнителей и сроки, проверить классификацию и обновить статусы.']
      ], 'Запись с несколькими тематиками учитывается в каждом профильном подразделении. Общая сводка считает записи без такого повторения. Имя ответственного в справочнике отличается от исполнителя отдельного обращения.'),
      kk: guide('Бөлімдердің жұмысы', 'Бұл тізім жүктемені салыстырып, нақты команданың жұмысына өтуге көмектеседі.', [
        ['Кезектерді бағалаңыз', 'Жоғарыда бөлімдер саны, ашық және мерзімі өткен өтініштер көрсетілген. Жолдардан қай бөлімде аяқталмаған жұмыс көп екенін көруге болады.'],
        ['Көрсеткіштерді салыстырыңыз', 'Әр команда үшін жалпы көлем, ашық жазбалар, кешігулер, теріс реңк үлесі, тағайындауға дейінгі уақыт және өңделген өтініштер үлесі берілген.'],
        ['Өтініштерді ашыңыз', 'Бөлімнің «Өтініштерді ашу» түймесін басыңыз. Тізімде орындаушылар мен мерзімдерді тағайындап, жіктеуді тексеріп, мәртебелерді өзгертуге болады.']
      ], 'Бірнеше тақырыбы бар жазба әр тиісті бөлімде есептеледі. Жалпы шолуда жазбалар қайталанып саналмайды. Анықтамалықтағы жауапты адам мен жеке өтініштің орындаушысы — бөлек өрістер.'),
      en: guide('Department operations', 'Compare workloads and open the records assigned to a team.', [
        ['Review the queues', 'The summary shows the number of departments, open requests and overdue requests. Each row shows where unfinished work remains.'],
        ['Compare the metrics', 'Each team has a total count, open records, overdue records, negative share, time to assignment and processing outcome.'],
        ['Open the team’s records', 'Select Open requests for a department. In the feed you can assign people and deadlines, review classifications and change statuses.']
      ], 'A record with several topics counts in each relevant department. The overall summary counts each record once. The directory contact and the assignee of an individual request are separate fields.')
    },

    analytics: {
      ru: guide('Чтение аналитики', 'Переходите от общей динамики к районам, темам и рабочим очередям.', [
        ['Задайте выборку', 'Выберите период и нужные фильтры. Верхние показатели, графики и разрезы пересчитываются для этой выборки.'],
        ['Откройте данные графика', 'Нажмите точку временного графика, чтобы перейти к записям за день. Доли тональности и источники также ведут к соответствующим записям.'],
        ['Сравните районы и темы', 'Выберите район или слово темы для просмотра связанных записей. Доля негатива зависит от состава текущей выборки.'],
        ['Раскройте рабочие показатели', 'В блоке «Нагрузка и рабочие очереди» находятся подразделения, очереди по статусам, проверка классификации и недельный дайджест.']
      ], 'Блок районов показывает распределение по меткам районов, а не географическую карту. Тональность новостей в общей базе не измеряет доверие или настроение всего населения.'),
      kk: guide('Талдауды оқу', 'Жалпы динамикадан аудандарға, тақырыптарға және жұмыс кезектеріне өтіңіз.', [
        ['Іріктемені белгілеңіз', 'Кезең мен қажетті сүзгілерді таңдаңыз. Жоғарғы көрсеткіштер, графиктер және салыстырулар осы іріктеме бойынша есептеледі.'],
        ['График деректерін ашыңыз', 'Уақыт графигіндегі нүктені басып, сол күннің жазбаларына өтіңіз. Эмоциялық реңк үлестері мен дереккөздер де тиісті жазбаларды ашады.'],
        ['Аудандар мен тақырыптарды салыстырыңыз', 'Байланысты жазбаларды көру үшін ауданды немесе тақырып сөзін таңдаңыз. Теріс реңк үлесі ағымдағы іріктеменің құрамына байланысты.'],
        ['Жұмыс көрсеткіштерін ашыңыз', '«Жүктеме және жұмыс кезектері» блогында бөлімдер, мәртебе кезектері, жіктеуді тексеру және апталық дайджест бар.']
      ], 'Аудандар блогы жазбалардың аудан белгілері бойынша таралуын көрсетеді; бұл географиялық карта емес. Ортақ базадағы жаңалықтардың эмоциялық реңкі бүкіл халықтың сенімін не көңіл күйін өлшемейді.'),
      en: guide('Reading the analytics', 'Move from overall trends to districts, topics and work queues.', [
        ['Set the selection', 'Choose a period and filters. The top metrics, charts and comparisons are calculated for that selection.'],
        ['Open chart records', 'Select a timeline point to open that day’s records. Sentiment shares and sources also link to their matching records.'],
        ['Compare districts and topics', 'Select a district or topic word to inspect related records. The negative share depends on the records in the current selection.'],
        ['Expand operational metrics', 'Workload and work queues contains departments, status queues, classification review and the weekly digest.']
      ], 'The district display groups records by district labels; it is not a geographic map. Sentiment in the shared news dataset does not measure the trust or mood of the whole population.')
    },

    chat: {
      ru: guide('Вопросы ИИ-ассистенту', 'Ассистент ищет и кратко описывает сведения из доступных публичных записей.', [
        ['Проверьте контекст', 'Перед вопросом настройте период и фильтры в обзоре или ленте. «Открыть выборку» показывает записи, на которые может опираться ответ.'],
        ['Задайте конкретный вопрос', 'Укажите тему, подразделение, район или период. Можно начать с готового вопроса, например о просроченных обращениях.'],
        ['Откройте основания', 'Перейдите к цитируемым записям и проверьте текст. Выводы ассистента помогают анализу, а решение принимает сотрудник.'],
        ['Начните новый разговор', '«Новый диалог» очищает текущую переписку с ассистентом. Исходные записи при этом сохраняются.']
      ], 'Direct исключён из цитат и текстовых сводок. Ассистент не отправляет ответы жителям автоматически. В общей базе ответы относятся к открытым новостям.'),
      kk: guide('ЖИ көмекшісіне сұрақ қою', 'Көмекші қолжетімді ашық жазбалардан ақпарат іздеп, қысқаша сипаттайды.', [
        ['Контексті тексеріңіз', 'Сұрақ қоймас бұрын шолуда немесе тізімде кезең мен сүзгілерді баптаңыз. «Іріктемені ашу» жауапқа негіз болатын жазбаларды көрсетеді.'],
        ['Нақты сұрақ қойыңыз', 'Тақырыпты, бөлімді, ауданды немесе кезеңді атаңыз. Мысалы, мерзімі өткен өтініштер туралы дайын сұрақтан бастауға болады.'],
        ['Негіздерін ашыңыз', 'Сілтеме берілген жазбаларға өтіп, мәтінді тексеріңіз. Көмекшінің қорытындылары талдауға көмектеседі, ал шешімді қызметкер қабылдайды.'],
        ['Жаңа диалог бастаңыз', '«Жаңа диалог» көмекшімен ағымдағы хат алмасуды тазартады. Бастапқы жазбалар сақталады.']
      ], 'Direct дәйексөздер мен мәтіндік шолуларға қосылмайды. Көмекші тұрғындарға жауаптарды автоматты түрде жібермейді. Ортақ базадағы жауаптар ашық жаңалықтарға қатысты.'),
      en: guide('Asking the AI assistant', 'The assistant searches and summarises the public records available to you.', [
        ['Check the context', 'Set the period and filters in the overview or feed before asking. Open selection shows the records that can support the answer.'],
        ['Ask a specific question', 'Include a topic, department, district or period. You can start with a suggested question, such as which requests are overdue.'],
        ['Inspect the evidence', 'Open the cited records and check their text. The assistant supports analysis; staff make the decisions.'],
        ['Start a new conversation', 'New conversation clears the current assistant conversation. The original records remain stored.']
      ], 'Direct is excluded from citations and text summaries. The assistant does not automatically send replies to residents. Answers in the shared workspace concern public news.')
    },

    sources: {
      ru: guide('Источники и сбор данных', 'Проверьте, какие каналы включены, когда запускался сбор и были ли ошибки.', [
        ['Прочитайте карточку', 'Посмотрите тип канала, режим, интервал и время последнего сбора. Отметка демонстрации означает синтетический поток.'],
        ['Проверьте подключение', 'Администратору доступны настройка и проверка источника. Проверка подключения сама по себе не импортирует записи.'],
        ['Запустите сбор', 'Сотрудник может собрать один источник или использовать «Собрать сейчас». После завершения проверьте число добавленных записей и ошибки.'],
        ['Откройте журнал', 'Внизу показаны операции сбора и импорта. Нажмите «Обновить», чтобы получить свежие результаты с сервера.']
      ], 'Браузерное демо создаёт учебные записи. Реальные каналы собирает сервер; секреты задаются в его окружении. В общей базе доступны проверенные новостные RSS-ленты, дополнительные источники настраиваются в локальной версии.'),
      kk: guide('Дереккөздер және деректер жинау', 'Қай арналар қосылғанын, жинау қашан іске қосылғанын және қателер болғанын тексеріңіз.', [
        ['Карточканы оқыңыз', 'Арна түрін, режимін, аралығын және соңғы жинау уақытын қараңыз. Демонстрация белгісі синтетикалық ағынды білдіреді.'],
        ['Қосылымды тексеріңіз', 'Әкімші дереккөзді баптап, тексере алады. Қосылымды тексеру өздігінен жазбаларды импорттамайды.'],
        ['Жинауды іске қосыңыз', 'Қызметкер бір дереккөзді жинай алады немесе «Қазір жинау» түймесін пайдалана алады. Аяқталған соң қосылған жазбалар саны мен қателерді тексеріңіз.'],
        ['Журналды ашыңыз', 'Төменде жинау және импорт әрекеттері көрсетілген. Серверден соңғы нәтижелерді алу үшін «Жаңарту» түймесін басыңыз.']
      ], 'Браузерлік демо оқу жазбаларын жасайды. Нақты арналарды сервер жинайды; құпия мәндер оның ортасында беріледі. Ортақ базада тексерілген жаңалық RSS-арналары бар, қосымша дереккөздер жергілікті нұсқада бапталады.'),
      en: guide('Sources and collection', 'Check which channels are enabled, when collection ran and whether errors occurred.', [
        ['Read the source card', 'Check its channel type, mode, interval and last collection time. A demo label means a synthetic feed.'],
        ['Test the connection', 'Administrators can configure and test a source. A connection test does not import records by itself.'],
        ['Run collection', 'Staff can collect one source or use Collect now. Afterwards, check the number of added records and any errors.'],
        ['Read the log', 'Collection and import operations appear below. Select Refresh to retrieve the latest results from the server.']
      ], 'The browser demo creates sample records. Live channels are collected by the server, with secrets set in its environment. The shared workspace offers verified news RSS feeds; additional sources are configured in the local version.')
    },

    'admin.settings': {
      ru: guide('Настройки обработки', 'Здесь администратор задаёт основные параметры системы.', [
        ['Проверьте название города', 'Название отображается в рабочем пространстве. Его изменение не подключает источники другого города и не переносит точки карты.'],
        ['Настройте проверку и сроки', 'Порог уверенности используется для ручной проверки классификации. SLA задаёт срок реакции, когда у записи нет отдельного срока исполнения.'],
        ['Укажите сроки хранения', 'Заполните доступные сроки хранения. В локальной версии Direct должен храниться меньше публичных сообщений; в общей базе его поле недоступно.'],
        ['Сохраните или отмените', 'Черновик сохраняется при смене вкладки и языка. Нажмите «Сохранить настройки» или «Отменить изменения». Перезагрузка страницы удаляет несохранённый черновик.']
      ], 'В общей базе город закреплён за Павлодаром, управление Direct недоступно. В демо сохранённые настройки остаются в браузере, автоматическое удаление не выполняется. Серверные версии сохраняют настройки в своей базе.'),
      kk: guide('Өңдеу баптаулары', 'Мұнда әкімші жүйенің негізгі параметрлерін белгілейді.', [
        ['Қала атауын тексеріңіз', 'Атау жұмыс кеңістігінде көрсетіледі. Оны өзгерту басқа қаланың дереккөздерін қоспайды және карта нүктелерін жылжытпайды.'],
        ['Тексеру мен мерзімдерді баптаңыз', 'Сенімділік шегі жіктеуді қолмен тексеруге қолданылады. Жазбаға жеке орындау мерзімі қойылмаса, әрекет ету мерзімін SLA белгілейді.'],
        ['Сақтау мерзімдерін белгілеңіз', 'Қолжетімді сақтау мерзімдерін толтырыңыз. Жергілікті нұсқада Direct мерзімі ашық хабарламалардан қысқа болуы керек; ортақ базада оның өрісі қолжетімсіз.'],
        ['Сақтаңыз немесе бас тартыңыз', 'Нобай қойынды мен тілді ауыстырғанда сақталады. «Баптауларды сақтау» не «Өзгерістерден бас тарту» түймесін басыңыз. Бетті қайта жүктеу сақталмаған нобайды жояды.']
      ], 'Ортақ базада қала Павлодар болып бекітілген, Direct басқару қолжетімсіз. Демода сақталған баптаулар браузерде қалады, автоматты жою орындалмайды. Серверлік нұсқалар баптауларды өз базасында сақтайды.'),
      en: guide('Processing settings', 'Administrators set the system’s main processing parameters here.', [
        ['Check the city name', 'The name appears in the workspace. Changing it does not connect another city’s sources or move map points.'],
        ['Set review and deadline rules', 'The confidence threshold is used for manual classification review. SLA supplies the response deadline when a record has no custom due date.'],
        ['Set retention periods', 'Complete the available retention fields. In the local version, Direct must have a shorter period than public messages; its field is unavailable in the shared workspace.'],
        ['Save or discard', 'The draft survives tab and language changes. Select Save settings or Discard changes. Reloading the page removes the unsaved draft.']
      ], 'The shared workspace is fixed to Pavlodar and has no Direct controls. Saved demo settings stay in the browser, where automatic deletion does not run. Server versions save settings in their own database.')
    },

    'admin.departments': {
      ru: guide('Справочник подразделений', 'Настройте названия команд, тематические слова и справочные контакты.', [
        ['Найдите подразделение', 'Используйте поиск по названию или ответственному. В карточке показаны ключевые слова и контакт; нажмите «Изменить».'],
        ['Заполните поля', 'Укажите название, ключевые слова через запятую и ответственного. Новое подразделение добавляется кнопкой «Добавить подразделение».'],
        ['Сохраните справочник', 'Нажмите «Сохранить» и проверьте карточку. Названия и контакты сохраняются в исходном виде на всех языках интерфейса.']
      ], 'Поле «Ответственный» — справочное описание. Исполнителя конкретной записи назначают в карточке обращения. Редактирование справочника доступно администратору.'),
      kk: guide('Бөлімдер анықтамалығы', 'Команда атауларын, тақырыптық сөздерді және анықтамалықтағы жауапты адамдарды баптаңыз.', [
        ['Бөлімді табыңыз', 'Атау немесе жауапты адам бойынша іздеуді пайдаланыңыз. Карточкада кілт сөздер мен байланыс мәліметі бар; «Өзгерту» түймесін басыңыз.'],
        ['Өрістерді толтырыңыз', 'Атауды, үтірмен бөлінген кілт сөздерді және жауапты адамды енгізіңіз. Жаңа бөлім «Бөлім қосу» түймесімен қосылады.'],
        ['Анықтамалықты сақтаңыз', '«Сақтау» түймесін басып, карточканы тексеріңіз. Атаулар мен байланыс мәліметтері интерфейстің барлық тілінде бастапқы күйінде сақталады.']
      ], '«Жауапты» өрісі анықтамалық ақпаратқа арналған. Нақты жазбаның орындаушысы өтініш карточкасында тағайындалады. Анықтамалықты әкімші өзгерте алады.'),
      en: guide('Department directory', 'Set team names, topic keywords and directory contacts.', [
        ['Find a department', 'Search by name or contact. Each card shows its keywords and contact; select Edit to make changes.'],
        ['Complete the fields', 'Enter the name, comma-separated keywords and contact. Use Add department to create a new entry.'],
        ['Save the directory', 'Select Save and check the card. Names and contact details remain in their original form in every interface language.']
      ], 'The Responsible field is directory information. Assign the person handling a specific record in that request’s card. Only administrators can edit the directory.')
    },

    'admin.users': {
      ru: guide('Пользователи и права', 'Проверьте, кому доступна система и с каким объёмом полномочий.', [
        ['Посмотрите текущий доступ', 'Найдите человека по имени, логину или роли. В таблице указаны подразделение и активность; блок «Что разрешено каждой роли» объясняет полномочия.'],
        ['Создайте пользователя', 'Нажмите «Добавить пользователя», задайте имя, логин, пароль и роль. Требования к паролю указаны в форме.'],
        ['Ограничьте область работы', 'Для роли «Сотрудник отдела» обязательно выберите подразделение. Роль «Просмотр» предназначена для чтения. Аналитик и сотрудник отдела не выполняют массовое добавление и импорт.'],
        ['Обновите доступ', 'Через «Изменить» можно поменять имя, роль, подразделение или отключить учётную запись. Сохраните доступ после проверки полей.']
      ], 'В браузерном демо роли имитируются, а создание пользователя не создаёт серверный вход. В серверных версиях доступ проверяется на сервере; изменение роли или отключение завершает действующие сессии пользователя.'),
      kk: guide('Пайдаланушылар мен құқықтар', 'Жүйеге кімнің кіре алатынын және қандай өкілеттігі бар екенін тексеріңіз.', [
        ['Ағымдағы қолжетімділікті қараңыз', 'Аты, логині немесе рөлі бойынша іздеңіз. Кестеде бөлім мен белсенділік көрсетілген; «Әр рөлге не рұқсат етілген» блогы өкілеттіктерді түсіндіреді.'],
        ['Пайдаланушыны қосыңыз', '«Пайдаланушы қосу» түймесін басып, атын, логинін, құпиясөзін және рөлін енгізіңіз. Құпиясөз талаптары пішінде берілген.'],
        ['Жұмыс аясын белгілеңіз', '«Бөлім қызметкері» рөлі үшін бөлімді міндетті түрде таңдаңыз. «Қарау» рөлі оқуға арналған. Талдаушы мен бөлім қызметкері жаппай қосу мен импортты орындай алмайды.'],
        ['Қолжетімділікті жаңартыңыз', '«Өзгерту» арқылы атын, рөлін, бөлімін өзгертуге немесе тіркелгіні өшіруге болады. Өрістерді тексеріп, қолжетімділікті сақтаңыз.']
      ], 'Браузерлік демода рөлдер тек имитацияланады, пайдаланушы қосу серверге кіру тіркелгісін жасамайды. Серверлік нұсқаларда қолжетімділікті сервер тексереді; рөлді өзгерту немесе тіркелгіні өшіру пайдаланушының белсенді сеанстарын аяқтайды.'),
      en: guide('Users and permissions', 'Check who can access the system and what they are allowed to do.', [
        ['Review current access', 'Search by name, username or role. The table shows the department and account status; What each role can do explains the permissions.'],
        ['Create a user', 'Select Add user and enter a name, username, password and role. The form shows the password requirements.'],
        ['Set the working scope', 'Department staff must have a department selected. Viewer is for reading records. Analysts and department staff cannot add records in bulk or import files.'],
        ['Update access', 'Use Edit to change a name, role or department, or disable the account. Check the fields and save access.']
      ], 'The browser demo simulates roles; creating a user does not create a server login. Server versions enforce access on the server, and role changes or disabling an account end its active sessions.')
    },

    'admin.logs': {
      ru: guide('Журнал действий', 'Используйте журнал, чтобы проследить операции и доступ к системе.', [
        ['Найдите событие', 'Ищите событие или пользователя. Показаны последние 30 совпадений в загруженном журнале; в строке есть дата, пользователь и действие.'],
        ['Обновите список', 'Нажмите «Обновить», чтобы получить последние доступные события. Доступ к журналу есть у администратора и аналитика.'],
        ['Уточните детали', 'Историю изменений и комментарии конкретной записи смотрите в её карточке. Подробности сбора находятся в разделе «Источники».']
      ], 'В демонстрации журнал относится к текущему браузеру. В серверном режиме он содержит зарегистрированные сервером события. Для аналитика это единственная доступная вкладка администрирования.'),
      kk: guide('Әрекеттер журналы', 'Журнал арқылы операциялар мен жүйеге қолжетімділік әрекеттерін қадағалаңыз.', [
        ['Оқиғаны табыңыз', 'Оқиғаны немесе пайдаланушыны іздеңіз. Жүктелген журналдан соңғы 30 сәйкестік көрсетіледі; жолда күн, пайдаланушы және әрекет бар.'],
        ['Тізімді жаңартыңыз', 'Соңғы қолжетімді оқиғаларды алу үшін «Жаңарту» түймесін басыңыз. Журнал әкімші мен талдаушыға қолжетімді.'],
        ['Мәліметті нақтылаңыз', 'Нақты жазбаның өзгерістер тарихы мен пікірлерін оның карточкасынан қараңыз. Жинау туралы мәліметтер «Дереккөздер» бөлімінде бар.']
      ], 'Демонстрациядағы журнал осы браузерге қатысты. Серверлік режимде сервер тіркеген оқиғалар көрсетіледі. Талдаушы үшін әкімшілендірудің тек осы қойындысы қолжетімді.'),
      en: guide('Activity log', 'Use the log to trace operations and access to the system.', [
        ['Find an event', 'Search for an event or user. The latest 30 matches in the loaded log are shown, with a date, user and action in each row.'],
        ['Refresh the list', 'Select Refresh to retrieve the latest available events. Administrators and analysts can access this log.'],
        ['Inspect the details', 'Open a record’s card for its change history and comments. Collection details are available in Sources.']
      ], 'Demo logs belong to the current browser. Server mode shows events recorded by the server. This is the only administration tab available to analysts.')
    }
  };

  const has = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
  function get(page, lang = 'ru', adminTab = 'settings') {
    const language = ['ru', 'kk', 'en'].includes(lang) ? lang : 'ru';
    const tab = ['settings', 'departments', 'users', 'logs'].includes(adminTab) ? adminTab : 'settings';
    const requested = page === 'admin' ? 'admin.' + tab : page;
    const entry = guides[has(guides, requested) ? requested : 'overview'][language];
    return {title: entry.title, intro: entry.intro, steps: entry.steps.map(step => ({...step})), note: entry.note};
  }

  const api = Object.freeze({get});
  if (typeof window !== 'undefined') window.QalaGuides = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
