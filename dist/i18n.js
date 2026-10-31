'use strict';
/* Interface text only. Citizen messages, source names, personal names, addresses,
   imported keywords and generated server answers are marked data-original. */
(() => {
const entries = `
Учётная запись изменилась. Откройте профиль заново|Тіркелгі өзгерді. Профильді қайта ашыңыз|The signed-in account has changed. Reopen your profile
Обновить страницу|Бетті жаңарту|Reload page
Редактировать профиль|Профильді өңдеу|Edit profile
Фотография профиля|Профиль фотосуреті|Profile photo
JPEG, PNG или WebP до 5 МБ. Сохраним небольшую копию без метаданных|5 МБ-қа дейінгі JPEG, PNG немесе WebP. Метадерексіз шағын көшірме сақталады|JPEG, PNG or WebP up to 5 MB. A small copy without metadata will be saved
Выбрать фотографию|Фотосуретті таңдау|Choose photo
Удалить фотографию|Фотосуретті жою|Remove photo
Имя в интерфейсе|Интерфейстегі аты|Display name
Это имя для отображения. Логин и права доступа не изменятся|Бұл — көрсетілетін ат. Логин мен кіру құқықтары өзгермейді|This is a display name. Your login and access rights will stay the same
Телефон|Телефон|Phone
Необязательно|Міндетті емес|Optional
Телефон — контактная запись. Номер не подтверждается и не используется для входа или связи с обращениями из онлайн-приёмной|Телефон — байланыс дерегі. Нөмір расталмайды және кіру немесе онлайн қабылдау өтініштерімен байланыстыру үшін қолданылмайды|The phone is a contact record. It is not verified or used for sign-in or to link online reception requests
Профиль хранится в вашей учётной записи. Телефон и фотография не показываются другим пользователям.|Профиль тіркелгіңізде сақталады. Телефон мен фотосурет басқа пайдаланушыларға көрсетілмейді.|Your profile is saved to your account. Your phone and photo are not shown to other users.
Профиль этой демо-роли хранится только в этом браузере.|Осы демо-рөлдің профилі тек осы браузерде сақталады.|This demo role’s profile is saved only in this browser.
Сохранить профиль|Профильді сақтау|Save profile
Обновить профиль|Профильді жаңарту|Reload profile
Профиль сохранён|Профиль сақталды|Profile saved
Загружаем профиль…|Профиль жүктелуде…|Loading profile…
Подготавливаем фотографию…|Фотосурет дайындалуда…|Preparing photo…
Фотография готова. Сохраните профиль|Фотосурет дайын. Профильді сақтаңыз|Photo ready. Save your profile
Фотография будет удалена после сохранения|Фотосурет сақтағаннан кейін жойылады|The photo will be removed when you save
Сохраняем профиль. Если закроете окно, проверьте результат при повторном открытии|Профиль сақталуда. Терезені жапсаңыз, қайта ашқанда нәтижені тексеріңіз|Saving your profile. If you close this window, reopen it to check the result
Выберите фотографию JPEG, PNG или WebP размером до 5 МБ|5 МБ-қа дейінгі JPEG, PNG немесе WebP фотосуретін таңдаңыз|Choose a JPEG, PNG or WebP photo up to 5 MB
Не удалось прочитать фотографию. Выберите другой файл|Фотосуретті оқу мүмкін болмады. Басқа файлды таңдаңыз|Could not read the photo. Choose another file
Не удалось уменьшить фотографию до допустимого размера|Фотосуретті рұқсат етілген өлшемге дейін кішірейту мүмкін болмады|Could not reduce the photo to the permitted size
Не удалось сохранить профиль в браузере. Проверьте свободное место|Профильді браузерде сақтау мүмкін болмады. Бос орынды тексеріңіз|Could not save the profile in this browser. Check available storage
Не удалось загрузить профиль. Попробуйте ещё раз|Профильді жүктеу мүмкін болмады. Қайталап көріңіз|Could not load the profile. Try again
Не удалось подтвердить сохранение. Откройте профиль повторно и проверьте данные|Сақталғанын растау мүмкін болмады. Профильді қайта ашып, деректерді тексеріңіз|Could not confirm saving. Reopen your profile and check the details
Профиль содержит неподдерживаемые поля|Профильде қолдау көрсетілмейтін өрістер бар|The profile contains unsupported fields
Для сохранения нужна версия профиля|Сақтау үшін профиль нұсқасы қажет|A profile revision is required to save
Профиль изменён. Обновите данные|Профиль өзгертілді. Деректерді жаңартыңыз|The profile has changed. Reload the details
Имя профиля: от 1 до 100 символов|Профиль аты: 1–100 таңба|Display name: 1–100 characters
Телефон: укажите международный номер с + и 8–15 цифрами|Телефон: + белгісі және 8–15 цифры бар халықаралық нөмірді енгізіңіз|Phone: enter an international number with + and 8–15 digits
Фото профиля: только JPEG или PNG до 48 КБ и 256 × 256 пикселей|Профиль фотосуреті: тек 48 КБ және 256 × 256 пиксельге дейінгі JPEG немесе PNG|Profile photo: JPEG or PNG only, up to 48 KB and 256 × 256 pixels
Профиль превышает допустимый размер запроса|Профиль сұраудың рұқсат етілген көлемінен асады|The profile exceeds the permitted request size
Нет поддерживаемых изменений профиля|Профильде қолдау көрсетілетін өзгерістер жоқ|No supported profile changes were provided
Заголовок|Тақырып|Title
Категория|Санат|Category
Канал|Арна|Channel
Telegram-бот|Telegram-бот|Telegram bot
Telegram ID|Telegram ID|Telegram ID
Вода и канализация|Су және кәріз|Water and sewage
Электричество и газ|Электр және газ|Power and gas
Газоснабжение|Газбен жабдықтау|Gas supply
Лифт и подъезд|Лифт және кіреберіс|Elevator and entrance
Вывоз мусора|Қоқыс шығару|Waste collection
Уличное освещение|Көше жарығы|Street lighting
Двор и детские площадки|Аула және балалар алаңдары|Yard and playgrounds
Школы и детсады|Мектептер мен балабақшалар|Schools and kindergartens
Поликлиники и скорая|Емханалар және жедел жәрдем|Clinics and ambulance
Экология и шум|Экология және шу|Ecology and noise
Безопасность и бродячие животные|Қауіпсіздік және қаңғыбас жануарлар|Safety and stray animals
Социальная помощь|Әлеуметтік көмек|Social support
Другое|Басқа|Other
Инструкция к системе|Жүйе нұсқаулығы|System guide
ИИ|ЖИ|AI
Онлайн-приёмная|Онлайн қабылдау|Online reception
Житель может открыть онлайн-приёмную и отправить обращение в общую базу. Массовое добавление обращений доступно только администратору.|Тұрғын онлайн қабылдауды ашып, өтінішті ортақ базаға жібере алады. Өтініштерді жаппай қосу тек әкімшіге қолжетімді.|Residents can open online reception and submit a request to the shared database. Only administrators can add requests in bulk.
Обращения жителей|Тұрғындардың өтініштері|Resident requests
Подача, рассмотрение и ответы в общей базе|Ортақ базада өтініш беру, қарау және жауап беру|Submissions, review and responses in the shared database
Обращение увидит администратор|Өтінішті әкімші көреді|An administrator will receive your request
Отправьте обращение в общую базу и сохраните номер с личным кодом. Они понадобятся для проверки статуса с любого устройства.|Өтінішті ортақ базаға жіберіп, нөмірі мен жеке кодын сақтаңыз. Кез келген құрылғыдан мәртебесін тексеру үшін олар қажет болады.|Submit your request to the shared database and save its number and private code. You will need them to check its status from any device.
Проверить статус|Мәртебені тексеру|Check status
Обращения из прежней демонстрации остаются только в этом браузере и автоматически не отправляются.|Бұрынғы демонстрациядағы өтініштер тек осы браузерде қалады және автоматты түрде жіберілмейді.|Requests from the earlier demo remain in this browser and are not submitted automatically.
Нужен вход администратора|Әкімші ретінде кіру қажет|Administrator sign-in required
Обращения жителей доступны в рабочей базе после входа администратора.|Тұрғындардың өтініштері жұмыс базасына әкімші ретінде кіргеннен кейін қолжетімді.|Resident requests are available in the workspace after an administrator signs in.
Заявки из онлайн-приёмной|Онлайн қабылдаудан түскен өтініштер|Requests from online reception
Ответы и статусы видны заявителям по номеру и личному коду. Демонстрационные записи и новости в этот список не входят.|Өтініш берушілер нөмірі мен жеке коды арқылы жауаптар мен мәртебелерді көре алады. Бұл тізімге демонстрациялық жазбалар мен жаңалықтар кірмейді.|Applicants can view responses and statuses using their request number and private code. Demo records and news are excluded from this list.
Поиск по номеру, тексту или адресу|Нөмірі, мәтіні немесе мекенжайы бойынша іздеу|Search by number, text or address
Статус обращения|Өтініш мәртебесі|Request status
Все статусы|Барлық мәртебелер|All statuses
Найти|Табу|Search
В списке|Тізімде|Listed
Показаны до 100 последних подходящих обращений.|Сұрауға сәйкес соңғы 100 өтінішке дейін көрсетілген.|Showing up to 100 latest matching requests.
Загружаем обращения жителей…|Тұрғындардың өтініштері жүктелуде…|Loading resident requests…
Не удалось загрузить обращения|Өтініштерді жүктеу мүмкін болмады|Could not load requests
Подразделение не назначено|Бөлім тағайындалмаған|No department assigned
Обращений пока нет|Әзірге өтініш жоқ|No requests yet
Новые обращения появятся здесь после отправки через онлайн-приёмную.|Жаңа өтініштер онлайн қабылдау арқылы жіберілгеннен кейін осы жерде пайда болады.|New requests will appear here after they are submitted through online reception.
Обращение из онлайн-приёмной|Онлайн қабылдаудан түскен өтініш|Request from online reception
Последнее изменение|Соңғы өзгеріс|Last updated
Не назначено|Тағайындалмаған|Unassigned
Ответ заявителю|Өтініш берушіге жауап|Response to applicant
Этот текст увидит житель. Для завершения обращения укажите результат.|Бұл мәтінді тұрғын көреді. Өтінішті аяқтау үшін нәтижесін жазыңыз.|The resident will see this text. Include the outcome when completing the request.
Сохранить статус и ответ|Мәртебе мен жауапты сақтау|Save status and response
Статус и ответ сохранены|Мәртебе мен жауап сақталды|Status and response saved
Обращения жителей доступны только администратору|Тұрғындардың өтініштері тек әкімшіге қолжетімді|Only administrators can access resident requests
Некорректные фильтры|Сүзгілер дұрыс емес|Invalid filters
Для сохранения нужна версия обращения|Сақтау үшін өтініштің нұсқасы қажет|The request revision is required to save changes
Обращение изменено. Обновите данные|Өтініш өзгертілген. Деректерді жаңартыңыз|The request has changed. Refresh the data
Ответ жителю: до 3000 символов|Тұрғынға жауап: 3000 таңбаға дейін|Response to resident: up to 3000 characters
Добавьте ответ жителю перед завершением обращения|Өтінішті аяқтамас бұрын тұрғынға жауап жазыңыз|Add a response to the resident before completing the request
Номер обращения или код доступа неверен|Өтініш нөмірі немесе қолжетімділік коды дұрыс емес|The request number or access code is incorrect
Запрос превышает 16 КБ|Сұрау көлемі 16 КБ-тан асады|The request exceeds 16 KB
Требуется application/json|application/json қажет|application/json is required
Ожидается JSON-объект|JSON нысаны қажет|A JSON object is required
Некорректный JSON|JSON дұрыс емес|Invalid JSON
Укажите номер обращения|Өтініш нөмірін көрсетіңіз|Enter the request number
Некорректный номер обращения|Өтініш нөмірі дұрыс емес|Invalid request number
Слишком много запросов. Повторите позже|Сұрау тым көп. Кейінірек қайталаңыз|Too many requests. Try again later
Район: до 80 символов|Аудан: 80 таңбаға дейін|District: up to 80 characters
Номер уже использован для другого обращения|Бұл нөмір басқа өтінішке қолданылған|This number has already been used for another request
Приём обращений временно приостановлен: достигнут предел базы|База шегіне жеткендіктен, өтініш қабылдау уақытша тоқтатылды|Submissions are temporarily paused: the database limit has been reached
Используйте POST|POST қолданыңыз|Use POST
Недопустимый Origin|Origin рұқсат етілмеген|Origin is not allowed
Передавайте данные только в JSON-теле запроса|Деректерді тек сұраудың JSON денесінде жіберіңіз|Send data only in the JSON request body
Требуется вход|Кіру қажет|Sign-in required
Используйте GET|GET қолданыңыз|Use GET
Обращение не найдено|Өтініш табылмады|Request not found
Метод не поддерживается|Бұл әдіс қолдау таппайды|Method not supported
Неизвестное подразделение|Белгісіз бөлім|Unknown department
Нет поддерживаемых изменений|Қолдау көрсетілетін өзгерістер жоқ|No supported changes
Ошибка общей базы. Повторите запрос позднее.|Ортақ база қатесі. Сұрауды кейінірек қайталаңыз.|Shared database error. Try again later.
База обращений ещё не подключена|Өтініштер базасы әлі қосылмаған|The request database is not connected yet
Житель|Тұрғын|Resident
Демонстрация для жителя|Тұрғынға арналған демонстрация|Resident demonstration
Сообщите о проблеме в городе|Қаладағы мәселе туралы хабарлаңыз|Report a problem in your city
Опишите ситуацию и адрес. Здесь можно следить за статусом своих обращений.|Жағдайды сипаттап, мекенжайын көрсетіңіз. Мұнда өз өтініштеріңіздің мәртебесін қадағалай аласыз.|Describe the issue and its address. Track the status of your requests here.
Это учебная демонстрация. Обращение сохранится только в этом браузере и не будет отправлено в акимат.|Бұл — оқу демонстрациясы. Өтініш тек осы браузерде сақталады, әкімдікке жіберілмейді.|This is a demo. Your request stays in this browser and is not sent to the akimat.
Ожидают решения|Шешімін күтуде|Awaiting resolution
Адрес не указан|Мекенжай көрсетілмеген|No address provided
У вас пока нет обращений|Сізде әзірге өтініш жоқ|You have no requests yet
Нажмите «Оставить обращение», чтобы попробовать подачу.|Өтініш беруді байқап көру үшін «Өтініш қалдыру» түймесін басыңыз.|Select “Submit a request” to try the submission process.
Моё обращение|Менің өтінішім|My request
Адрес|Мекенжай|Address
Дата отправки|Жіберілген күні|Submitted on
Подача доступна в демонстрации для жителя|Өтініш беру тұрғынға арналған демонстрацияда қолжетімді|Submission is available in the resident demo
Опишите проблему: от 10 до 4000 символов|Мәселені 10–4000 таңбамен сипаттаңыз|Describe the problem in 10–4000 characters
Укажите адрес: от 3 до 200 символов|Мекенжайды 3–200 таңбамен көрсетіңіз|Enter an address in 3–200 characters
Название района слишком длинное|Аудан атауы тым ұзын|The district name is too long
Такое обращение уже есть в вашем списке|Мұндай өтініш тізіміңізде бар|This request is already in your list
Обращения жителей · демо|Тұрғындардың өтініштері · демо|Resident requests · demo
Создано обращение жителя|Тұрғынның өтініші жасалды|Resident request created
Оставить обращение|Өтініш қалдыру|Submit a request
Улица, дом или городской ориентир|Көше, үй немесе қаладағы бағдар|Street, building or landmark
Адрес хранится как текст. Точка на карте автоматически не создаётся.|Мекенжай мәтін ретінде сақталады. Картадағы нүкте автоматты түрде жасалмайды.|The address is stored as text. A map point is not created automatically.
Район, если известен|Ауданы, белгілі болса|District, if known
Что произошло?|Не болды?|What happened?
Опишите проблему и что нужно исправить|Мәселені және нені түзету керегін сипаттаңыз|Describe the problem and what needs fixing
Не указывайте ИИН, телефоны и другие личные данные.|ЖСН, телефон нөмірлерін және басқа жеке деректерді жазбаңыз.|Do not include ID numbers, phone numbers or other personal details.
Отправить демообращение|Демоөтінішті жіберу|Submit demo request
Демообращение добавлено в ваш список|Демоөтініш тізіміңізге қосылды|Demo request added to your list
Мои обращения|Менің өтініштерім|My requests
Ваши сообщения и ход их рассмотрения|Хабарламаларыңыз және олардың қаралу барысы|Your messages and their progress
Панель городской обратной связи|Қалалық кері байланыс панелі|City feedback dashboard
Добавление обращений доступно только администратору|Өтініштерді қосу тек әкімшіге қолжетімді|Only administrators can add requests
Житель может оставить демообращение и увидеть его статус. Массовое добавление обращений доступно только администратору.|Тұрғын демоөтініш қалдырып, оның мәртебесін көре алады. Өтініштерді жаппай қосу тек әкімшіге қолжетімді.|Residents can submit a demo request and view its status. Only administrators can add requests in bulk.
Город, обработка и сроки хранения|Қала, өңдеу және сақтау мерзімдері|City, processing and retention
Тематики и ответственные|Тақырыптар мен жауаптылар|Topics and contacts
Команда, роли и доступ|Команда, рөлдер және қолжетімділік|Team, roles and access
История изменений и доступа|Өзгерістер мен қолжетімділік тарихы|Change and access history
Управление рабочим пространством|Жұмыс кеңістігін басқару|Workspace management
Выберите задачу. У каждого раздела есть своя инструкция.|Міндетті таңдаңыз. Әр бөлімнің өз нұсқаулығы бар.|Choose a task. Each section has its own guide.
Вам доступен журнал. Настройки и учётные записи изменяет администратор.|Сізге журнал қолжетімді. Баптаулар мен тіркелгілерді әкімші өзгертеді.|You can access the log. Settings and accounts are managed by an administrator.
Серверная база|Серверлік база|Server database
Демонстрация в браузере|Браузердегі демонстрация|Browser demo
Разделы администрирования|Әкімшілендіру бөлімдері|Administration sections
Город и рабочее пространство|Қала және жұмыс кеңістігі|City and workspace
Название отображается в боковом меню.|Атау бүйірлік мәзірде көрсетіледі.|The name appears in the sidebar.
Общая база настроена для Павлодара.|Ортақ база Павлодарға бапталған.|The shared workspace is configured for Pavlodar.
Укажите город, с обращениями которого работает команда.|Команда өтініштерін қарайтын қаланы көрсетіңіз.|Enter the city whose requests the team handles.
Обработка обращений|Өтініштерді өңдеу|Request processing
Настройте ручную проверку и контроль сроков.|Қолмен тексеруді және мерзімдерді бақылауды баптаңыз.|Configure manual review and deadline tracking.
Например, 0,6 означает 60%. Ниже этого значения обращение попадает на ручную проверку.|Мысалы, 0,6 — 60% деген сөз. Сенімділігі осы мәннен төмен өтініш қолмен тексеруге жіберіледі.|For example, 0.6 means 60%. Requests below this confidence level go to manual review.
Срок по умолчанию, если для обращения не назначен отдельный дедлайн.|Өтінішке жеке мерзім қойылмаса, әдепкі мерзім қолданылады.|The default deadline when a request has no custom due date.
Хранение данных|Деректерді сақтау|Data retention
Сроки для публичных и приватных сообщений.|Ашық және жеке хабарламаларды сақтау мерзімдері.|Retention periods for public and private messages.
После этого срока серверный планировщик удаляет записи.|Осы мерзімнен кейін серверлік жоспарлаушы жазбаларды жояды.|The server scheduler deletes records after this period.
Приватные обращения Direct|Жеке Direct өтініштері|Private Direct requests
Direct недоступен в общей базе. Его параметры настраиваются в локальной серверной версии.|Ортақ базада Direct қолжетімсіз. Оның параметрлері жергілікті серверлік нұсқада бапталады.|Direct is unavailable in the shared workspace. Configure it in the local server version.
Срок должен быть короче, чем для публичных сообщений.|Мерзім ашық хабарламаларға қарағанда қысқарақ болуы керек.|This period must be shorter than for public messages.
Есть несохранённые изменения|Сақталмаған өзгерістер бар|Unsaved changes
Отменить изменения|Өзгерістерден бас тарту|Discard changes
Укажите название города|Қала атауын көрсетіңіз|Enter a city name
Проверьте диапазон числовых настроек|Сандық баптаулардың ауқымын тексеріңіз|Check the numeric setting ranges
Ключевые слова помогают распределять обращения.|Кілт сөздер өтініштерді бөлуге көмектеседі.|Keywords help route requests.
Добавить подразделение|Бөлім қосу|Add department
Найти подразделение или ответственного|Бөлімді немесе жауаптыны табу|Find a department or contact
Ключевые слова не заданы|Кілт сөздер берілмеген|No keywords set
Ничего не найдено. Измените запрос.|Ештеңе табылмады. Сұрауды өзгертіңіз.|No matches. Change your search.
Настройки, пользователи и работа со всеми обращениями.|Баптаулар, пайдаланушылар және барлық өтініштермен жұмыс.|Settings, users and work on all requests.
Аналитика, проверка обращений и журнал действий.|Талдау, өтініштерді тексеру және әрекеттер журналы.|Analytics, request review and the activity log.
Обращения своего подразделения и их исполнение.|Өз бөлімінің өтініштері және оларды орындау.|Requests for their department and their resolution.
Просмотр доступных данных без редактирования.|Қолжетімді деректерді өзгертпей қарау.|View available data without editing.
Назначайте сотрудникам роли в соответствии с их задачами.|Қызметкерлерге міндеттеріне сәйкес рөлдер беріңіз.|Assign staff roles that match their tasks.
Найти по имени, логину или роли|Аты, логині немесе рөлі бойынша табу|Find by name, username or role
Что разрешено каждой роли|Әр рөлге не рұқсат етілген|What each role can do
Пользователей пока нет|Әзірге пайдаланушылар жоқ|No users yet
Доступ к данным проверяется сервером.|Деректерге қолжетімділікті сервер тексереді.|Data access is checked by the server.
Демо-пользователи сохраняются в этом браузере. Серверный вход не создаётся.|Демо-пайдаланушылар осы браузерде сақталады. Серверге кіру тіркелгісі жасалмайды.|Demo users stay in this browser. No server login is created.
Показаны последние 30 подходящих событий из загруженного журнала.|Жүктелген журналдан сұрауға сәйкес соңғы 30 оқиға көрсетілген.|Showing the latest 30 matching events from the loaded log.
Найти событие или пользователя|Оқиғаны немесе пайдаланушыны табу|Find an event or user
Сохранение…|Сақталуда…|Saving…
Изменения не сохранены|Өзгерістер сақталмады|Changes not saved
Минимальный срок, дни|Ең қысқа мерзім, күн|Minimum period, days
Показать все точки|Барлық нүктелерді көрсету|Show all points
Создано обращение|Өтініш жасалды|Request created
Учебная классификация для демонстрации. Адрес и положение объекта проверены по открытому источнику|Демонстрацияға арналған оқу жіктеуі. Нысанның мекенжайы мен орны ашық дереккөз бойынша тексерілген|Sample classification for demonstration. The address and location were checked against a public source
ситуация вымышлена.|жағдай ойдан шығарылған.|the situation is fictional.
Учебный приоритет задан для показа рабочего процесса|Демонстрациялық басымдық жұмыс барысын көрсету үшін берілген|The demo priority illustrates the workflow
это не оценка реального состояния объекта.|бұл нысанның нақты жағдайын бағалау емес.|it does not assess the actual condition of the location.
Демообращения Павлодара|Павлодардың демонстрациялық өтініштері|Pavlodar demo requests
Демонстрационные обращения по реальным адресам Павлодара. События вымышлены.|Павлодардың нақты мекенжайларындағы демонстрациялық өтініштер. Оқиғалар ойдан шығарылған.|Demo requests at real Pavlodar addresses. The events are fictional.
Демонстрационное обращение|Демонстрациялық өтініш|Demo request
Реальный адрес · вымышленное событие|Нақты мекенжай · ойдан шығарылған оқиға|Real address · fictional event
Источник адреса и координат|Мекенжай мен координаттар дереккөзі|Address and coordinates source
Карточка проблемы|Мәселе карточкасы|Issue card
проблем|мәселе|issues
Карточки|Карточкалар|Cards
Карта|Карта|Map
Вид проблем|Мәселелер көрінісі|Issue view
Карта Павлодара|Павлодар картасы|Pavlodar map
Проблемы на карте города|Қала картасындағы мәселелер|Issues on the city map
На карте|Картада|On the map
Без точной локации|Нақты орны жоқ|Without an exact location
Учебные точки|Демонстрациялық нүктелер|Demo points
Показать учебные точки|Демонстрациялық нүктелерді көрсету|Show demo points
Учебные точки показывают работу карты. Их расположение условное и не подтверждает адреса обращений.|Демонстрациялық нүктелер картаның жұмысын көрсетеді. Олардың орны шартты түрде белгіленген және өтініштердегі мекенжайларды растамайды.|Demo points show how the map works. Their locations are illustrative and do not confirm request addresses.
Показать весь город|Бүкіл қаланы көрсету|Show the whole city
Выберите точку на карте|Картадан нүктені таңдаңыз|Select a point on the map
Нажмите на маркер, чтобы увидеть проблему и открыть обращения.|Мәселені көру және өтініштерді ашу үшін маркерді басыңыз.|Select a marker to view the issue and open its requests.
На рассмотрении|Қаралуда|Under review
На карте показаны только публичные записи с подтверждёнными координатами.|Картада координаттары расталған ашық жазбалар ғана көрсетілген.|The map shows only public records with confirmed coordinates.
Нет подтверждённых координат|Расталған координаттар жоқ|No confirmed coordinates
Обращения без точной локации доступны в списке ниже.|Нақты орны көрсетілмеген өтініштер төмендегі тізімде қолжетімді.|Requests without an exact location are available in the list below.
Карта временно недоступна. Карточки проблем продолжают работать.|Карта уақытша қолжетімсіз. Мәселе карточкалары жұмыс істей береді.|The map is temporarily unavailable. Issue cards still work.
Не удалось загрузить подложку карты. Проверьте соединение.|Картаның негізін жүктеу мүмкін болмады. Интернетке қосылымды тексеріңіз.|The base map could not be loaded. Check your connection.
Повторить загрузку карты|Картаны қайта жүктеу|Retry loading the map
Условная учебная точка|Шартты демонстрациялық нүкте|Illustrative demo point
Подтверждённая точка|Расталған нүкте|Confirmed point
Исходные тексты и адреса не отправляются в картографический сервис.|Бастапқы мәтіндер мен мекенжайлар карта сервисіне жіберілмейді.|Original texts and addresses are not sent to the map service.
Приблизьте карту, чтобы разделить близкие точки.|Жақын орналасқан нүктелерді ажырату үшін картаны үлкейтіңіз.|Zoom in to separate nearby points.
Проблем в этой точке|Осы нүктедегі мәселелер|Issues at this point
Показать карточки|Карточкаларды көрсету|Show cards
Увеличить карту|Картаны үлкейту|Zoom in
Уменьшить карту|Картаны кішірейту|Zoom out
Приватные обращения не отображаются на карте.|Жеке өтініштер картада көрсетілмейді.|Private requests are not displayed on the map.
Приватные обращения учитываются только в тепловой карте, с точностью до улицы.|Жеке өтініштер тек жылу картасында, көше дәлдігімен ескеріледі.|Private requests are counted only in the heat map, at street level.
Точки|Нүктелер|Points
Тепловая карта|Жылу картасы|Heat map
Слой карты|Карта қабаты|Map layer
негатив|негатив|negative
не решено|шешілмеген|unresolved
Точки на карте|Картадағы нүктелер|Map points
Выбрать проблему на карте|Картадан мәселені таңдау|Select an issue on the map
Масштаб и перемещение: кнопки +/− и стрелки клавиатуры.|Масштабтау және жылжыту: +/− түймелері мен пернетақтадағы бағыттауыштар.|Zoom and pan using the +/− buttons and keyboard arrows.
Работа подразделений|Бөлімдердің жұмысы|Department operations
Команды, ответственные и сроки — в одном списке.|Командалар, жауаптылар мен мерзімдер — бір тізімде.|Teams, owners and deadlines in one list.
Подразделений|Бөлімдер|Departments
Открытых обращений|Ашық өтініштер|Open requests
Просроченных|Мерзімі өткен|Overdue
Открыто|Ашық|Open
Срок нарушен|Мерзімі өтті|Deadline missed
Доля негатива|Теріс реңктің үлесі|Negative share
Среднее время до передачи|Тағайындауға дейінгі орташа уақыт|Average time to assignment
Результат обработки|Өңдеу нәтижесі|Processing outcome
Динамика и настроение|Динамика және эмоциялық реңк|Trends and sentiment
Как меняется поток обращений и его тональность.|Өтініштер ағыны мен олардың эмоциялық реңкі қалай өзгереді.|How request volume and sentiment change over time.
География обращений|Өтініштер географиясы|Request geography
Сравните районы по объёму и доле негатива.|Аудандарды өтініштер саны мен теріс реңк үлесі бойынша салыстырыңыз.|Compare districts by volume and negative share.
Темы и контекст|Тақырыптар мен контекст|Topics and context
Частые темы и дополнительные показатели работы.|Жиі кездесетін тақырыптар мен қосымша жұмыс көрсеткіштері.|Common topics and additional operational metrics.
Нагрузка и рабочие очереди|Жүктеме және жұмыс кезектері|Workload and work queues
Открыть показатели подразделений и команды|Бөлімдер мен команда көрсеткіштерін ашу|Show department and team metrics
01 / Динамика|01 / Динамика|01 / Trends
02 / Районы|02 / Аудандар|02 / Districts
03 / Темы|03 / Тақырыптар|03 / Topics
Главные задачи команды — в одном месте.|Команданың негізгі міндеттері бір жерде.|The team's key tasks in one place.
Проверка классификации|Жіктеуді тексеру|Classification review
Открытые обращения без исполнителя|Орындаушысы жоқ ашық өтініштер|Open requests without an assignee
Нарушен срок обработки|Өңдеу мерзімі өтіп кеткен|Processing deadline missed
Рабочие очереди|Жұмыс кезектері|Work queues
Последние изменения|Соңғы өзгерістер|Recent changes
По текущей выборке обращений|Ағымдағы өтініштер іріктемесі бойынша|For the current selection of requests
Изменения статусов и комментарии появятся здесь.|Мәртебе өзгерістері мен пікірлер осында көрсетіледі.|Status changes and comments will appear here.
Подробная аналитика|Толық талдау|Detailed analytics
Приоритетные проблемы|Басым мәселелер|Priority issues
Голос города|Қала үні|Voice of the city
От сообщения|Хабарламадан|From a message
к решению|шешімге дейін|to a solution
Находите главное, назначайте ответственных и следите за результатом.|Маңызды мәселелерді анықтап, жауаптыларды тағайындаңыз және нәтижені қадағалаңыз.|Find what matters, assign owners and track the outcome.
Посмотреть проблемы|Мәселелерді қарау|View issues
Темы города|Қала тақырыптары|City topics
Все темы|Барлық тақырыптар|All topics
Этап обработки|Өңдеу кезеңі|Processing stage
Обработка завершена|Өңдеу аяқталды|Processing complete
Обработано|Өңделді|Processed
Общая картина|Жалпы көрініс|Overview
Обзор|Шолу|Overview
Лента обращений|Өтініштер тізімі|Request feed
Обращения|Өтініштер|Requests
Проблемы и приоритеты|Мәселелер мен басымдықтар|Issues and priorities
Проблемы|Мәселелер|Issues
Подразделения|Бөлімдер|Departments
Районы и динамика|Аудандар мен динамика|Districts and trends
Аналитика|Талдау|Analytics
ИИ-ассистент|ЖИ көмекшісі|AI assistant
Источники данных|Дереккөздер|Data sources
Источники|Дереккөздер|Sources
Администрирование|Әкімшілендіру|Administration
Единая картина городской обратной связи|Қала тұрғындарының пікірлеріне ортақ шолу|A unified view of feedback across the city
Все сообщения жителей — в одном рабочем пространстве|Тұрғындардың барлық хабарламасы бір жұмыс кеңістігінде|All resident messages in one workspace
Схожие обращения объединены в городские проблемы|Ұқсас өтініштер қала мәселелері бойынша біріктірілген|Related requests grouped into city issues
Нагрузка, настроение и результаты работы|Жүктеме, көңіл күй және жұмыс нәтижелері|Workload, sentiment and results
Где возникают проблемы и как меняются настроения|Мәселелер қайда туындайды және көңіл күй қалай өзгереді|Where issues arise and how sentiment changes
Ответы на вопросы с опорой на собранные обращения|Жиналған өтініштерге негізделген жауаптар|Answers grounded in collected requests
Каналы поступления и состояние сбора данных|Дерек келу арналары және жинау күйі|Incoming channels and collection status
Справочники, доступ и настройки обработки|Анықтамалықтар, қолжетімділік және өңдеу баптаулары|Directories, access and processing settings
Городская обратная связь|Қала тұрғындарының кері байланысы|City feedback
ГОРОДСКАЯ ОБРАТНАЯ СВЯЗЬ|ҚАЛА ТҰРҒЫНДАРЫНЫҢ КЕРІ БАЙЛАНЫСЫ|CITY FEEDBACK
РАБОЧЕЕ ПРОСТРАНСТВО|ЖҰМЫС КЕҢІСТІГІ|WORKSPACE
Рабочее пространство|Жұмыс кеңістігі|Workspace
Пульс вашего города|Қалаңыздың тынысы|Your city's pulse
Аналитика на естественном языке|Табиғи тілдегі талдау|Analytics in everyday language
Основная навигация|Негізгі навигация|Main navigation
Открыть меню|Мәзірді ашу|Open menu
Настройки профиля|Профиль баптаулары|Profile settings
Переключить тему|Түс режимін ауыстыру|Switch theme
Уведомления|Хабарландырулар|Notifications
Язык интерфейса|Интерфейс тілі|Interface language
Локальная демонстрация|Жергілікті демонстрация|Local demonstration
Локальная система|Жергілікті жүйе|Local system
Интерактивная демонстрация|Интерактивті демонстрация|Interactive demonstration
Демонстрационный город|Демонстрациялық қала|Demo city
Демо-город|Демо-қала|Demo city
Сервер и база данных подключены|Сервер мен дерекқор қосылған|Server and database connected
Синтетические данные · MVP|Синтетикалық деректер · MVP|Synthetic data · MVP
Демонстрация на синтетических данных. Это не реальные обращения жителей.|Синтетикалық деректермен демонстрация. Бұл тұрғындардың нақты өтініштері емес.|Demonstration with synthetic data. These are not real resident requests.
Синтетические данные · локальная демонстрационная база|Синтетикалық деректер · жергілікті демо-дерекқор|Synthetic data · local demonstration database
Локальный сервер · данные сохраняются в базе|Жергілікті сервер · деректер базада сақталады|Local server · data saved in the database
Демонстрационные данные · изменения в этом браузере|Демонстрациялық деректер · өзгерістер осы браузерде сақталады|Demo data · changes saved in this browser
Решения системы проверяет сотрудник|Жүйе шешімдерін қызметкер тексереді|A staff member reviews system recommendations
Qala Pulse · Панель городской обратной связи|Qala Pulse · Қаламен кері байланыс панелі|Qala Pulse · City feedback dashboard
Русский и қазақша · MVP 1.0|Русский · Қазақша · English · MVP 1.0|Русский · Қазақша · English · MVP 1.0
Новый диалог|Жаңа диалог|New conversation
Источник|Дереккөз|Source
Собрать сейчас|Қазір жинау|Collect now
Инструкция|Нұсқаулық|Guide
Экспорт|Экспорт|Export
Добавить обращения|Өтініштер қосу|Add requests
Сформировать дайджест|Шолу дайындау|Create digest
Все подразделения|Барлық бөлімдер|All departments
Все источники|Барлық дереккөздер|All sources
Все районы|Барлық аудандар|All districts
Последние 7 дней|Соңғы 7 күн|Last 7 days
Последние 14 дней|Соңғы 14 күн|Last 14 days
Последние 30 дней|Соңғы 30 күн|Last 30 days
Последние 90 дней|Соңғы 90 күн|Last 90 days
Весь период|Барлық кезең|All time
Период|Кезең|Period
Фильтры|Сүзгілер|Filters
Сохранить фильтры|Сүзгілерді сақтау|Save filters
Загрузить сохранённые фильтры|Сақталған сүзгілерді жүктеу|Load saved filters
Любая тональность|Кез келген көңіл күй|Any sentiment
Любой приоритет|Кез келген басымдық|Any priority
Любой статус|Кез келген мәртебе|Any status
С|Бастап|From
По|Дейін|To
Сбросить|Қалпына келтіру|Reset
Положительные|Оң|Positive
Отрицательные|Теріс|Negative
Нейтральные|Бейтарап|Neutral
Высокий|Жоғары|High
Средний|Орташа|Medium
Низкий|Төмен|Low
Новое|Жаңа|New
Передано|Жіберілді|Assigned
В работе|Өңделуде|In progress
Решено|Шешілді|Resolved
Закрыто|Жабылды|Closed
Жалоба|Шағым|Complaint
Вопрос|Сұрақ|Question
Предложение|Ұсыныс|Suggestion
Благодарность|Алғыс|Thanks
Информация|Ақпарат|Information
Администратор|Әкімші|Administrator
Аналитик|Талдаушы|Analyst
Сотрудник отдела|Бөлім қызметкері|Department staff
Сотрудник подразделения|Бөлім қызметкері|Department staff
Наблюдатель|Бақылаушы|Viewer
Просмотр|Қарау|Viewer
Новости · RSS|Жаңалықтар · RSS|News · RSS
Городской портал|Қалалық портал|City portal
Direct · приватное|Direct · жеке|Direct · private
Образование|Білім беру|Education
Культура|Мәдениет|Culture
ЖКХ|ТКШ|Utilities
Дороги и транспорт|Жолдар және көлік|Roads and transport
Благоустройство|Абаттандыру|Public spaces
Здравоохранение|Денсаулық сақтау|Healthcare
Экология|Экология|Environment
Безопасность и порядок|Қауіпсіздік және тәртіп|Safety and public order
Социальная защита|Әлеуметтік қорғау|Social protection
Предпринимательство|Кәсіпкерлік|Business
Прочее|Өзге|Other
Всего обращений|Барлық өтініштер|Total requests
Индекс настроения|Көңіл күй индексі|Sentiment index
Высокий приоритет|Жоғары басымдық|High priority
Решено обращений|Шешілген өтініштер|Resolved requests
За период|Кезең ішінде|In this period
по выбранным фильтрам|таңдалған сүзгілер бойынша|with selected filters
к прошлому периоду|алдыңғы кезеңмен салыстырғанда|vs previous period
Позитив преобладает|Оң пікірлер басым|Positive sentiment leads
Есть над чем работать|Шешуді қажет ететін мәселелер бар|Room for improvement
от всех обращений|барлық өтініштің|of all requests
за период|кезең ішінде|in this period
Динамика обращений|Өтініштер динамикасы|Request trends
Как менялась активность жителей|Тұрғындар белсенділігі қалай өзгерді|How resident activity changed
Все обращения|Барлық өтініштер|All requests
Нажмите на точку графика, чтобы открыть обращения за день|Күннің өтініштерін ашу үшін график нүктесін басыңыз|Select a chart point to view that day's requests
Закрепить виджет|Виджетті бекіту|Pin widget
Настроение жителей|Тұрғындардың көңіл күйі|Resident sentiment
Тональность всех обращений за период|Кезеңдегі барлық өтініштердің көңіл күйі|Sentiment of all requests in this period
Индекс настроения: доля положительных минус доля отрицательных сообщений.|Көңіл күй индексі: оң хабарламалар үлесінен теріс хабарламалар үлесін шегеру.|Sentiment index: positive share minus negative share.
Проблемы, требующие внимания|Назар аударуды қажет ететін мәселелер|Issues needing attention
Приоритет с учётом срочности, охвата и массовости|Шұғылдық, қамту және жиілікке негізделген басымдық|Priority based on urgency, reach and volume
Все проблемы|Барлық мәселелер|All issues
Проблема / подразделение|Мәселе / бөлім|Issue / department
Динамика 24 ч|24 сағаттағы динамика|24-hour change
Нет проблем по выбранным фильтрам|Таңдалған сүзгілер бойынша мәселе жоқ|No issues match these filters
Классификация носит рекомендательный характер|Жіктеу ұсыным ретінде беріледі|Classification is advisory
Нагрузка по подразделениям|Бөлімдер жүктемесі|Department workload
Топ-5 по числу обращений|Өтініш саны бойынша үздік 5|Top 5 by request count
Аналитика подразделений|Бөлімдер бойынша талдау|Department analytics
Откуда поступают обращения|Өтініштер қайдан келеді|Where requests come from
В работе у команды|Команда жұмысында|Team operations
Ожидают рассмотрения|Қарауды күтуде|Awaiting review
Взяты в работу|Жұмысқа алынды|Work started
Решены за период|Кезең ішінде шешілді|Resolved in this period
Результат работы подразделений|Бөлімдер жұмысының нәтижесі|Department results
Операционная очередь|Жұмыс кезегі|Operational queue
Проверить классификацию|Жіктеуді тексеру|Review classification
Главное — в одном дайджесте|Маңызды ақпарат бір шолуда|The essentials in one digest
Соберите краткую сводку проблем по подразделениям. Каждая тема связана с исходными обращениями.|Бөлімдер бойынша мәселелердің қысқаша шолуын жасаңыз. Әр тақырып бастапқы өтініштермен байланысты.|Create a short issue summary by department. Each topic links to its original requests.
Сводка за неделю|Апталық шолу|Weekly summary
Поиск по тексту обращения…|Өтініш мәтінінен іздеу…|Search request text…
Поиск по тексту|Мәтіннен іздеу|Search text
Сортировка|Сұрыптау|Sort
Сначала новые|Алдымен жаңалары|Newest first
По приоритету|Басымдық бойынша|By priority
По уверенности ИИ|ЖИ сенімділігі бойынша|By AI confidence
На проверку|Тексеруге|Needs review
Сбросить проблему ×|Мәселе сүзгісін алып тастау ×|Clear issue ×
Найдено|Табылды|Found
Приватных|Жеке|Private
Обращение|Өтініш|Request
Подразделение|Бөлім|Department
Тональность|Көңіл күй|Sentiment
Приоритет|Басымдық|Priority
Статус|Мәртебе|Status
Уверенность|Сенімділік|Confidence
Район не указан|Аудан көрсетілмеген|District not specified
Проверить ИИ|ЖИ нәтижесін тексеру|Review AI
Обращения не найдены|Өтініштер табылмады|No requests found
Измените фильтры или добавьте новые данные.|Сүзгілерді өзгертіңіз немесе жаңа деректер қосыңыз.|Change the filters or add new data.
Сбросить фильтры|Сүзгілерді қалпына келтіру|Reset filters
Всего проблем|Барлық мәселелер|Total issues
Растут за 24 часа|Соңғы 24 сағатта өскен|Growing in the last 24 hours
Приватные обращения. Исходные тексты исключены из обзора.|Жеке өтініштер. Бастапқы мәтіндер шолуға кірмейді.|Private requests. Original text is excluded from the overview.
рост за 24 ч|24 сағаттағы өсім|24-hour growth
Открыть проблему|Мәселені ашу|Open issue
Передать|Жіберу|Assign
Нет проблем по этим фильтрам|Бұл сүзгілер бойынша мәселе жоқ|No issues match these filters
Расширьте период или выберите другое подразделение.|Кезеңді кеңейтіңіз немесе басқа бөлімді таңдаңыз.|Expand the period or choose another department.
Распределение нагрузки|Жүктеменің бөлінуі|Workload distribution
Нажмите на подразделение для детализации|Толық ақпарат үшін бөлімді таңдаңыз|Select a department to view details
При нескольких тематиках обращение учитывается в каждом профильном подразделении.|Бірнеше тақырып болса, өтініш әр тиісті бөлімде есепке алынады.|Requests with multiple topics count towards each relevant department.
негативных|теріс|negative
решено|шешілді|resolved
до передачи|жіберілгенге дейін|to assignment
Ответственный|Жауапты қызметкер|Responsible person
Не назначен|Тағайындалмаған|Unassigned
Открыть обращения|Өтініштерді ашу|Open requests
Тональность во времени|Көңіл күй динамикасы|Sentiment over time
Всплески негатива и общий поток|Теріс пікірлердің күрт өсуі және жалпы ағын|Negative spikes and overall volume
Все|Барлығы|All
Районы города|Қала аудандары|City districts
Схема интенсивности · без географических координат|Қарқындылық сызбасы · географиялық координаттарсыз|Intensity diagram · no geographic coordinates
Негатив по районам|Аудандардағы теріс пікірлер|Negative sentiment by district
Доля отрицательных обращений|Теріс өтініштердің үлесі|Share of negative requests
О чём говорят жители|Тұрғындар не туралы айтады|What residents are talking about
Частые темы публичных обращений|Ашық өтініштердің жиі кездесетін тақырыптары|Frequent topics in public requests
Недостаточно данных|Дерек жеткіліксіз|Not enough data
Что происходит в городе?|Қалада не болып жатыр?|What is happening in the city?
Задайте вопрос об обращениях, проблемах или настроении жителей. В ответе будут ссылки на сообщения из вашей выборки.|Өтініштер, мәселелер немесе тұрғындардың көңіл күйі туралы сұраңыз. Жауапта таңдалған хабарламаларға сілтемелер беріледі.|Ask about requests, issues or resident sentiment. Answers include links to messages in your selection.
Какие главные жалобы по ЖКХ за неделю?|Осы аптадағы ТКШ бойынша негізгі шағымдар қандай?|What are the main utilities complaints this week?
Покажи негатив по школам|Мектептер туралы теріс пікірлерді көрсет|Show negative feedback about schools
Какие проблемы требуют внимания?|Қандай мәселелер назар аударуды қажет етеді?|Which issues need attention?
Какие районы чаще жалуются?|Қай аудандардан шағымдар жиі түседі?|Which districts have the most complaints?
Спросите о городской обратной связи…|Қаламен кері байланыс туралы сұраңыз…|Ask about city feedback…
Вопрос ассистенту|Көмекшіге сұрақ|Question for the assistant
Отправить вопрос|Сұрақты жіберу|Send question
Поиск и сводка по локальным данным. Ответы проверяет сотрудник. Приватные тексты исключены.|Жергілікті деректерден іздеу және шолу. Жауаптарды қызметкер тексереді. Жеке мәтіндер қолданылмайды.|Search and summaries use local data. A staff member reviews answers. Private text is excluded.
Контекст ответа|Жауаптың мәнмәтіні|Answer context
Ассистент анализирует обращения, доступные вашей роли. Действуют текущие фильтры панели.|Көмекші рөліңізге қолжетімді өтініштерді талдайды. Панельдің ағымдағы сүзгілері қолданылады.|The assistant analyses requests available to your role. Current dashboard filters apply.
публичных сообщений|ашық хабарлама|public messages
Открыть выборку|Таңдалған деректерді ашу|Open selection
Как задавать вопросы|Сұрақтарды қалай қою керек|How to ask questions
Укажите тему или подразделение|Тақырыпты немесе бөлімді көрсетіңіз|Specify a topic or department
Добавьте район города|Қала ауданын қосыңыз|Add a city district
Задайте период: день или неделя|Кезеңді көрсетіңіз: күн немесе апта|Specify a period: day or week
Откройте источники в ответе|Жауаптағы дереккөздерді ашыңыз|Open the sources in the answer
Приватность по умолчанию|Әдепкі құпиялық|Privacy by default
Direct не используется в цитатах и текстовых сводках. Персональные данные маскируются.|Direct дәйексөздер мен мәтіндік шолуларда қолданылмайды. Дербес деректер бүркемеленеді.|Direct messages are excluded from quotations and text summaries. Personal data is masked.
Открыть обращение|Өтінішті ашу|Open request
Локальный поиск и шаблонная сводка · без внешней LLM|Жергілікті іздеу және үлгілік шолу · сыртқы LLM жоқ|Local search and template summary · no external LLM
Активны|Белсенді|Active
Приватных обращений|Жеке өтініштер|Private requests
Расписание|Кесте|Schedule
не реже 1 раза в час|сағатына кемінде 1 рет|at least once per hour
Настроен коннектор|Коннектор бапталған|Connector configured
Демонстрация|Демонстрация|Demo
Демонстрационный поток синтетических сообщений|Синтетикалық хабарламалардың демонстрациялық ағыны|Demo stream of synthetic messages
Тип канала|Арна түрі|Channel type
Обращений|Өтініштер|Requests
Интервал сбора|Жинау аралығы|Collection interval
Последний сбор|Соңғы жинау|Last collection
Ещё не запускался|Әлі іске қосылмады|Not run yet
Собрать|Жинау|Collect
Настроить|Баптау|Configure
Журнал сбора|Жинау журналы|Collection log
Результаты последних операций поступления данных|Соңғы дерек жинау операцияларының нәтижелері|Results of recent data collection operations
Обновить|Жаңарту|Refresh
Реальные каналы подключаются владельцем. Токены задаются в окружении сервера, а не в браузере.|Нақты арналарды иесі қосады. Токендер браузерде емес, сервер ортасында беріледі.|The account owner connects live channels. Tokens are set in the server environment, not in the browser.
Время|Уақыт|Time
Пользователь|Пайдаланушы|User
Событие|Оқиға|Event
Событий пока нет|Әзірге оқиға жоқ|No events yet
Система|Жүйе|System
Недостаточно прав|Құқықтар жеткіліксіз|Insufficient permissions
Настройки доступны администратору системы.|Баптаулар жүйе әкімшісіне қолжетімді.|Settings are available to the system administrator.
Настройки|Баптаулар|Settings
Пользователи|Пайдаланушылар|Users
Журнал действий|Әрекеттер журналы|Activity log
Справочник подразделений|Бөлімдер анықтамалығы|Department directory
Тематики и ключевые слова|Тақырыптар мен кілт сөздер|Topics and keywords
Изменить|Өзгерту|Edit
Журнал действий и доступа|Әрекеттер мен қолжетімділік журналы|Activity and access log
Название города|Қала атауы|City name
Порог уверенности классификации|Жіктеу сенімділігінің шегі|Classification confidence threshold
Ниже порога — в очередь ручной проверки.|Шектен төмен болса, қолмен тексеру кезегіне түседі.|Below the threshold, requests enter the manual review queue.
Срок реакции SLA, часы|SLA жауап беру мерзімі, сағат|SLA response time, hours
Хранение публичных сообщений, дни|Ашық хабарламаларды сақтау, күн|Public message retention, days
Хранение Direct, дни|Direct сақтау, күн|Direct retention, days
Более короткий срок для приватных обращений.|Жеке өтініштер үшін қысқалау мерзім.|A shorter retention period for private requests.
Сохранить настройки|Баптауларды сақтау|Save settings
Инструкция оператора|Оператор нұсқаулығы|Operator guide
Изменения сохраняются на сервере. Удаление по сроку хранения выполняет планировщик.|Өзгерістер серверде сақталады. Сақтау мерзімі өткен деректерді жоспарлаушы жояды.|Changes are saved on the server. The scheduler deletes records when their retention period expires.
В демонстрации настройки сохраняются в этом браузере. Планировщик доступен в серверной версии.|Демонстрацияда баптаулар осы браузерде сақталады. Жоспарлаушы серверлік нұсқада қолжетімді.|Demo settings are saved in this browser. The scheduler is available in the server version.
Пользователи и доступ|Пайдаланушылар және қолжетімділік|Users and access
Логин|Логин|Username
Роль|Рөл|Role
Весь город|Бүкіл қала|Entire city
Доступ|Қолжетімділік|Access
Активен|Белсенді|Active
Отключён|Өшірілген|Disabled
Загрузка…|Жүктелуде…|Loading…
Доступ к данным проверяется сервером. В браузерной демонстрации роли только имитируются.|Деректерге қолжетімділікті сервер тексереді. Браузерлік демонстрацияда рөлдер тек еліктеледі.|The server enforces data access. Roles are simulated in the browser demo.
Закрыть|Жабу|Close
Карточка обращения|Өтініш карточкасы|Request details
Нужна проверка|Тексеру қажет|Review needed
Следующий шаг|Келесі қадам|Next step
Проверьте подразделение и передайте обращение. Исполнителя можно выбрать сразу или оставить выбор подразделению.|Бөлімді тексеріп, өтінішті жіберіңіз. Орындаушыны бірден таңдауға немесе бөлімге қалдыруға болады.|Check the department and hand the request over. Choose an assignee now or leave it to the department.
Передать в подразделение|Бөлімге жіберу|Hand over to department
Обращение относится к вашему подразделению и ещё не распределено.|Өтініш сіздің бөліміңізге қатысты және әлі бөлінбеген.|This request belongs to your department and has not been distributed yet.
Принять в подразделение|Бөлімге қабылдау|Accept into department
Новая задача вашего подразделения.|Бөліміңіздің жаңа тапсырмасы.|A new task for your department.
Передано в подразделение. Ожидает, пока сотрудник возьмёт в работу.|Бөлімге жіберілді. Қызметкердің жұмысқа алуын күтуде.|Handed over to the department. Waiting for a staff member to start work.
Взять в работу|Жұмысқа алу|Start work
Результат решения — его увидит житель|Шешім нәтижесі — оны тұрғын көреді|Resolution — the resident will see it
Отметить решённым|Шешілді деп белгілеу|Mark as resolved
Подразделение отметило обращение решённым. Проверьте результат и закройте обращение.|Бөлім өтінішті шешілді деп белгіледі. Нәтижені тексеріп, өтінішті жабыңыз.|The department marked the request as resolved. Check the result and close the request.
Закрыть обращение|Өтінішті жабу|Close request
Вернуть в работу|Жұмысқа қайтару|Return to work
Решено. Ожидает проверки и закрытия администратором.|Шешілді. Әкімшінің тексеруі мен жабуын күтуде.|Resolved. Waiting for the administrator to check and close it.
Обращение закрыто.|Өтініш жабылды.|The request is closed.
Принято в подразделение|Бөлімге қабылданды|Accepted into the department
Взято в работу|Жұмысқа алынды|Work started
Отмечено решённым|Шешілді деп белгіленді|Marked as resolved
Обращение закрыто|Өтініш жабылды|Request closed
Возвращено в работу|Жұмысқа қайтарылды|Returned to work
Опишите результат решения: его увидит житель|Шешім нәтижесін сипаттаңыз: оны тұрғын көреді|Describe the resolution: the resident will see it
Задачи подразделения|Бөлім тапсырмалары|Department tasks
Распределение обращений|Өтініштерді бөлу|Request distribution
Переданы нам|Бізге жіберілді|Handed to us
Новые задачи подразделения|Бөлімнің жаңа тапсырмалары|New department tasks
Выполняются сейчас|Қазір орындалуда|Being worked on now
Ждут закрытия|Жабуды күтуде|Awaiting closure
Решены, проверяет администратор|Шешілді, әкімші тексереді|Resolved, the administrator is checking
Распределить|Бөлу|To distribute
Новые, ещё не переданы|Жаңа, әлі жіберілмеген|New, not yet handed over
Переданы|Жіберілді|Handed over
Ждут, пока возьмут в работу|Жұмысқа алуды күтуде|Waiting to be started
Выполняются подразделениями|Бөлімдер орындауда|Being handled by departments
Решены, проверьте и закройте|Шешілді, тексеріп жабыңыз|Resolved, check and close
Показать все статусы|Барлық мәртебелерді көрсету|Show all statuses
Заполните «Результат решения»: житель увидит его как ответ на своё обращение|«Шешім нәтижесін» толтырыңыз: тұрғын оны өз өтінішіне жауап ретінде көреді|Fill in the resolution: the resident will see it as the answer to their request
Приватное обращение Direct. Персональные данные скрыты. Доступ ограничен вашей ролью и записывается в журнал.|Жеке Direct өтініші. Дербес деректер жасырылған. Қолжетімділік рөліңізбен шектеледі және журналға жазылады.|Private Direct request. Personal data is hidden. Access is limited by your role and logged.
Источник и дата|Дереккөз және күн|Source and date
Район и объект|Аудан және нысан|District and location
Не указаны|Көрсетілмеген|Not specified
Не указан|Көрсетілмеген|Not specified
Язык и тип|Тіл және түр|Language and type
Русский|Орысша|Russian
Реакции и ответы|Реакциялар мен жауаптар|Reactions and replies
Уверенность модели|Модель сенімділігі|Model confidence
проверьте классификацию|жіктеуді тексеріңіз|review classification
рекомендация|ұсыным|recommendation
Почему система так решила|Жүйе неге осылай шешті|Why the system reached this result
Классификация по тематическим признакам текста.|Мәтіннің тақырыптық белгілері бойынша жіктеу.|Classification based on the text's topic indicators.
Приоритет учитывает тональность, срочность, охват и количество обращений.|Басымдық көңіл күйді, шұғылдықты, қамтуды және өтініш санын ескереді.|Priority considers sentiment, urgency, reach and request volume.
Решение сотрудника|Қызметкер шешімі|Staff decision
Классификация проверена|Жіктеу тексерілді|Classification reviewed
Сохранить изменения|Өзгерістерді сақтау|Save changes
Удалить запись|Жазбаны жою|Delete record
Исправление сохраняется как обратная связь для улучшения классификатора.|Түзету жіктегішті жақсарту үшін кері байланыс ретінде сақталады.|Corrections are saved as feedback to improve the classifier.
Открыть оригинал|Түпнұсқаны ашу|Open original
Демонстрационное сообщение · внешнего оригинала нет|Демонстрациялық хабарлама · сыртқы түпнұсқасы жоқ|Demo message · no external original
Приватное обращение · внешняя ссылка не публикуется|Жеке өтініш · сыртқы сілтеме жарияланбайды|Private request · external link not published
Ссылка на оригинал не указана|Түпнұсқаға сілтеме көрсетілмеген|Original link not provided
Экспорт выборки|Таңдалған деректерді экспорттау|Export selection
Будут экспортированы публичные обращения с текущими фильтрами. Приватные тексты Direct исключены.|Ағымдағы сүзгілерге сәйкес ашық өтініштер экспортталады. Жеке Direct мәтіндері қосылмайды.|Public requests matching the current filters will be exported. Private Direct text is excluded.
CSV · таблица данных|CSV · деректер кестесі|CSV · data table
XLSX · Excel|XLSX · Excel|XLSX · Excel
PDF · отчёт|PDF · есеп|PDF · report
PDF · печать панели|PDF · панельді басып шығару|PDF · print dashboard
DOCX · Word|DOCX · Word|DOCX · Word
XLSX и DOCX доступны при запуске локального сервера из комплекта. Для PDF выберите «Сохранить как PDF» в диалоге печати.|XLSX пен DOCX жинақтағы жергілікті сервер іске қосылғанда қолжетімді. PDF үшін басып шығару терезесінде «PDF ретінде сақтау» пәрменін таңдаңыз.|XLSX and DOCX are available when the included local server is running. For PDF, select “Save as PDF” in the print dialog.
Дата|Күн|Date
Район|Аудан|District
Ссылка|Сілтеме|Link
Текст обращения|Өтініш мәтіні|Request text
Например: На улице снова не работает освещение…|Мысалы: Көшедегі жарық қайтадан істемей тұр…|For example: The street lighting is out again…
Например: Центральный|Мысалы: Орталық|For example: Central
Ссылка на публикацию|Жарияланымға сілтеме|Publication link
Или загрузите файл|Немесе файл жүктеңіз|Or upload a file
CSV: text, source_id, published_at, district, url. JSON: массив записей. XLSX доступен с сервером.|CSV: text, source_id, published_at, district, url. JSON: жазбалар массиві. XLSX сервермен қолжетімді.|CSV: text, source_id, published_at, district, url. JSON: an array of records. XLSX requires the server.
Используйте синтетические или разрешённые данные. Выбор Direct включает маскирование персональных данных.|Синтетикалық немесе рұқсат етілген деректерді пайдаланыңыз. Direct таңдалса, дербес деректер бүркемеленеді.|Use synthetic or authorised data. Selecting Direct enables personal data masking.
Импортировать и обработать|Импорттау және өңдеу|Import and process
Шаблон CSV|CSV үлгісі|CSV template
Дайджест по подразделениям|Бөлімдер бойынша шолу|Department digest
За день|Бір күнге|Daily
За неделю|Бір аптаға|Weekly
Скачать TXT|TXT жүктеп алу|Download TXT
Готово|Дайын|Done
Настройка источника|Дереккөзді баптау|Source settings
Новый источник|Жаңа дереккөз|New source
Название|Атауы|Name
Тип|Түрі|Type
Режим|Режим|Mode
Демонстрационный|Демонстрациялық|Demo
Реальный коннектор|Нақты коннектор|Live connector
URL источника|Дереккөз URL мекенжайы|Source URL
Интервал, минуты|Аралық, минут|Interval, minutes
Ключевые слова|Кілт сөздер|Keywords
город, дороги, школа|қала, жолдар, мектеп|city, roads, school
Переменная окружения с токеном|Токен сақталған орта айнымалысы|Token environment variable
Только имя переменной, не сам токен.|Токеннің өзі емес, тек айнымалы атауы.|Variable name only, not the token itself.
Разрешённые chat ID|Рұқсат етілген chat ID|Allowed chat IDs
Владелец подтвердил подключение официального аккаунта|Иесі ресми аккаунтты қосуды растады|The owner confirmed connection of the official account
Токены официальных API задаются на сервере. Реальный сбор доступен после настройки владельцем аккаунта.|Ресми API токендері серверде беріледі. Нақты жинау аккаунт иесі баптағаннан кейін қолжетімді.|Official API tokens are set on the server. Live collection is available after configuration by the account owner.
Сохранить источник|Дереккөзді сақтау|Save source
Редактировать подразделение|Бөлімді өзгерту|Edit department
Новое подразделение|Жаңа бөлім|New department
Ключевые слова через запятую|Үтірмен бөлінген кілт сөздер|Comma-separated keywords
Сохранить|Сақтау|Save
Добавить пользователя|Пайдаланушы қосу|Add user
Имя и фамилия|Аты-жөні|Full name
Пароль|Құпиясөз|Password
Для городских ролей — любое|Қалалық рөлдер үшін — кез келгені|Any department for city-wide roles
Не менее 12 символов в пароле. Сотруднику отдела назначьте подразделение.|Құпиясөз кемінде 12 таңбадан тұруы керек. Қызметкерге тиісті бөлімді тағайындаңыз.|Use at least 12 characters for the password. Assign a department to department staff.
Создать пользователя|Пайдаланушы жасау|Create user
Ваш профиль|Сіздің профиліңіз|Your profile
Доступ в рамках назначенной роли|Тағайындалған рөл аясындағы қолжетімділік|Access within the assigned role
Выйти|Шығу|Sign out
Выйти и сменить пользователя|Шығу және пайдаланушыны ауыстыру|Sign out and switch user
ИИ-анализ обращений|Өтініштерді ЖИ-талдау|AI analysis of requests
Языковая модель уточняет подразделение, тональность, тип, адрес и срочность. Без ключа, сверх лимита и при ошибках работает локальный анализ.|Тілдік модель бөлімді, көңіл-күйді, түрін, мекенжай мен шұғылдықты нақтылайды. Кілт болмаса, лимиттен асса немесе қате болса, жергілікті талдау жұмыс істейді.|A language model refines the department, sentiment, type, address and urgency. Without a key, above the limit or on errors the local analysis works.
Ключ не настроен — работает локальный анализ|Кілт бапталмаған — жергілікті талдау жұмыс істейді|No key configured — local analysis is used
Выключено — работает локальный анализ|Өшірулі — жергілікті талдау жұмыс істейді|Off — local analysis is used
Суточный лимит исчерпан — до конца суток работает локальный анализ|Тәуліктік лимит таусылды — тәулік соңына дейін жергілікті талдау жұмыс істейді|Daily limit reached — local analysis until the end of the day
Пауза: Google ограничил частоту запросов|Үзіліс: Google сұраныс жиілігін шектеді|Paused: Google limited the request rate
Работает|Жұмыс істейді|Active
Включить ИИ-анализ|ЖИ-талдауды қосу|Enable AI analysis
Новые обращения уточняются в фоне.|Жаңа өтініштер фондық режимде нақтыланады.|New requests are refined in the background.
Задайте ключ ИИ на сервере (GEMINI_API_KEY или ANTHROPIC_API_KEY с AI_PROVIDER=claude), затем включите.|Серверде ЖИ кілтін орнатыңыз (GEMINI_API_KEY немесе AI_PROVIDER=claude бар ANTHROPIC_API_KEY), содан кейін қосыңыз.|Set an AI key on the server (GEMINI_API_KEY, or ANTHROPIC_API_KEY with AI_PROVIDER=claude), then enable.
Лимит анализов в сутки|Тәулігіне талдау лимиті|Analyses per day
После лимита до конца суток работает локальный анализ.|Лимиттен кейін тәулік соңына дейін жергілікті талдау жұмыс істейді.|After the limit, local analysis is used until the end of the day.
Анализировать приватные обращения (персональные данные скрываются)|Жеке өтініштерді талдау (дербес деректер жасырылады)|Analyse private requests (personal data is hidden)
Платный тариф: Google не использует тексты для обучения.|Ақылы тариф: Google мәтіндерді оқыту үшін пайдаланбайды.|Paid tier: Google does not use the texts for training.
Недоступно на бесплатном тарифе: Google использует отправленные тексты для улучшения своих моделей.|Тегін тарифте қолжетімсіз: Google жіберілген мәтіндерді өз модельдерін жақсарту үшін пайдаланады.|Not available on the free tier: Google uses submitted texts to improve its models.
Сохранить ИИ-настройки|ЖИ баптауларын сақтау|Save AI settings
Проанализировать новые обращения|Жаңа өтініштерді талдау|Analyse new requests
ИИ-настройки сохранены|ЖИ баптаулары сақталды|AI settings saved
В очередь ИИ-анализа добавлено|ЖИ-талдау кезегіне қосылды|Added to the AI analysis queue
Очистить очередь|Кезекті тазалау|Clear queue
Очередь ИИ очищена|ЖИ кезегі тазаланды|AI queue cleared
Анализ: ИИ ·|Талдау: ЖИ ·|Analysis: AI ·
Анализ: локальный классификатор · ИИ-уточнение в очереди|Талдау: жергілікті классификатор · ЖИ-нақтылау кезекте|Analysis: local classifier · AI refinement queued
Подсказка ИИ (заявка уже в работе или проверена сотрудником, поэтому не изменена):|ЖИ ұсынысы (өтініш жұмыста немесе қызметкер тексерген, сондықтан өзгертілмеді):|AI suggestion (the request is already in work or checked by staff, so it was not changed):
Приватные обращения можно отправлять в ИИ только при платном ключе (GEMINI_PAID_TIER=true): на бесплатном тарифе Google использует тексты для улучшения своих моделей|Жеке өтініштерді ЖИ-ге тек ақылы кілтпен жіберуге болады (GEMINI_PAID_TIER=true): тегін тарифте Google мәтіндерді өз модельдерін жақсарту үшін пайдаланады|Private requests can be sent to the AI only with a paid key (GEMINI_PAID_TIER=true): on the free tier Google uses the texts to improve its models
Изменение роли, пароля или отключение завершает действующие серверные сессии пользователя.|Рөлді, құпиясөзді өзгерту немесе өшіру пайдаланушының ағымдағы сервер сессияларын аяқтайды.|Changing the role or password, or disabling the account, ends the user's active server sessions.
Новый пароль|Жаңа құпиясөз|New password
Оставьте пустым, чтобы не менять|Өзгертпеу үшін бос қалдырыңыз|Leave empty to keep the current one
Демонстрация ролей|Рөлдер демонстрациясы|Role demonstration
Переключение имитирует ограничения интерфейса. Реальная аутентификация и проверка доступа работают в серверной версии.|Ауыстыру интерфейс шектеулерін еліктейді. Нақты аутентификация мен қолжетімділікті тексеру серверлік нұсқада жұмыс істейді.|Switching simulates interface restrictions. Real authentication and access checks run in the server version.
Подразделение сотрудника|Қызметкердің бөлімі|Staff department
Применить роль|Рөлді қолдану|Apply role
Доступ пользователя|Пайдаланушы қолжетімділігі|User access
Имя|Аты|Name
Учётная запись активна|Тіркелгі белсенді|Account is active
Изменение роли или отключение завершает действующие серверные сессии пользователя.|Рөлді өзгерту немесе өшіру пайдаланушының белсенді серверлік сеанстарын аяқтайды.|Changing a role or disabling the account ends the user's active server sessions.
Сохранить доступ|Қолжетімділікті сақтау|Save access
Требуют внимания|Назар аударуды қажет етеді|Needs attention
Открытых обращений высокого приоритета|Ашық жоғары басымдықты өтініштер|Open high-priority requests
Внешние уведомления не подключены.|Сыртқы хабарландырулар қосылмаған.|External notifications are not connected.
Приватное обращение|Жеке өтініш|Private request
Критических открытых обращений нет.|Шұғыл назар аударуды қажет ететін ашық өтініштер жоқ.|No critical requests are open.
Сигналы системы|Жүйе сигналдары|System alerts
Обнаружен сигнал|Сигнал анықталды|Alert detected
Краткая инструкция оператора|Операторға қысқаша нұсқаулық|Quick operator guide
С возвращением|Қош келдіңіз|Welcome back
Войдите в рабочее пространство вашего города.|Қалаңыздың жұмыс кеңістігіне кіріңіз.|Sign in to your city's workspace.
Войти в систему|Жүйеге кіру|Sign in
ГОРОД НА СВЯЗИ|ҚАЛА БАЙЛАНЫСТА|A CONNECTED CITY
Слышать жителей.|Тұрғындарды тыңдау.|Hear your residents.
Видеть главное.|Маңыздыны көру.|See what matters.
Обращения, городские проблемы и работа подразделений — в одной панели.|Өтініштер, қала мәселелері және бөлімдер жұмысы бір панельде.|Requests, city issues and department operations in one dashboard.
Система поддержки решений акимата|Әкімдіктің шешім қабылдауын қолдау жүйесі|Decision support for the city administration
Роли: admin, analyst, department, viewer.|Рөлдер: admin, analyst, department, viewer.|Roles: admin, analyst, department, viewer.
Сотрудник подразделения: логин — код подразделения, например improvement.|Бөлім қызметкері: логин — бөлім коды, мысалы improvement.|Department staff: the login is the department code, for example improvement.
Демо-доступ действует только при включённом DEMO_MODE.|Демо-қолжетімділік DEMO_MODE қосылғанда ғана жұмыс істейді.|Demo access is available only when DEMO_MODE is enabled.
Подготавливаем городскую панель…|Қала панелін дайындап жатырмыз…|Preparing the city dashboard…
Не удалось открыть панель|Панельді ашу мүмкін болмады|Unable to open the dashboard
Повторить|Қайталау|Try again
Не удалось загрузить демонстрационные данные|Демонстрациялық деректерді жүктеу мүмкін болмады|Unable to load demo data
Сервер вернул неожиданный ответ|Сервер күтпеген жауап қайтарды|The server returned an unexpected response
Сессия завершена. Войдите снова.|Сеанс аяқталды. Қайта кіріңіз.|Your session has ended. Please sign in again.
Обращение недоступно для вашей роли|Бұл өтініш рөліңізге қолжетімсіз|This request is not available to your role
Нет изменений для сохранения|Сақталатын өзгерістер жоқ|No changes to save
Изменения сохранены|Өзгерістер сақталды|Changes saved
Этот формат доступен в серверной версии|Бұл пішім серверлік нұсқада қолжетімді|This format is available in the server version
Экспортировано публичных обращений|Экспортталған ашық өтініштер|Public requests exported
Добавление доступно сотрудникам|Қосу қызметкерлерге қолжетімді|Only staff can add requests
XLSX импортируется в серверной версии. В демонстрации используйте CSV или JSON.|XLSX серверлік нұсқада импортталады. Демонстрацияда CSV немесе JSON пайдаланыңыз.|XLSX import requires the server version. Use CSV or JSON in the demo.
JSON должен содержать массив записей|JSON жазбалар массивін қамтуы керек|JSON must contain an array of records
Введите текст обращения или выберите файл|Өтініш мәтінін енгізіңіз немесе файл таңдаңыз|Enter request text or select a file
Пустой текст|Бос мәтін|Empty text
Сбор доступен сотрудникам|Жинау қызметкерлерге қолжетімді|Only staff can collect data
Запускаем сбор…|Жинау іске қосылуда…|Starting collection…
Реальные источники собирает сервер. Запустите локальную версию.|Нақты дереккөздерді сервер жинайды. Жергілікті нұсқаны іске қосыңыз.|The server collects live sources. Start the local version.
Требуется роль администратора|Әкімші рөлі қажет|Administrator role required
Источник сохранён|Дереккөз сақталды|Source saved
Подразделение сохранено|Бөлім сақталды|Department saved
Укажите подразделение сотрудника|Қызметкердің бөлімін көрсетіңіз|Specify the staff member's department
Пользователь создан|Пайдаланушы жасалды|User created
Демо-пользователь добавлен; серверный вход не создаётся|Демо-пайдаланушы қосылды; серверлік кіру жасалмайды|Demo user added; no server account is created
Демонстрационная роль изменена|Демонстрациялық рөл өзгерді|Demo role changed
Откройте список пользователей после обновления данных|Деректер жаңарғаннан кейін пайдаланушылар тізімін ашыңыз|Open the user list after refreshing data
Выберите подразделение|Бөлімді таңдаңыз|Choose a department
Доступ обновлён|Қолжетімділік жаңартылды|Access updated
Срок хранения Direct должен быть короче публичных сообщений|Direct сақтау мерзімі ашық хабарламалардан қысқа болуы керек|Direct retention must be shorter than public message retention
Настройки сохранены|Баптаулар сақталды|Settings saved
Виджет закреплён в ваших настройках|Виджет баптауларыңызда бекітілді|Widget pinned in your preferences
Виджет откреплён|Виджет бекітуден алынды|Widget unpinned
Запись будет удалена из базы и аналитики. Это действие нельзя отменить.|Жазба дерекқордан және талдаудан жойылады. Бұл әрекетті қайтару мүмкін емес.|The record will be deleted from the database and analytics. This cannot be undone.
Отмена|Бас тарту|Cancel
Запись удалена|Жазба жойылды|Record deleted
Текущие фильтры сохранены|Ағымдағы сүзгілер сақталды|Current filters saved
Сохранённые фильтры применены|Сақталған сүзгілер қолданылды|Saved filters applied
Сначала сохраните фильтры кнопкой закрепления|Алдымен бекіту батырмасымен сүзгілерді сақтаңыз|Save the filters using the pin button first
Данные обновлены|Деректер жаңартылды|Data refreshed
Не удалось получить ответ|Жауап алу мүмкін болмады|Unable to get an answer
Добавлено|Қосылды|Added
дубликатов|қайталанған|duplicates
спама|спам|spam
ошибок|қателер|errors
Ошибки|Қателер|Errors
Сбор завершён.|Жинау аяқталды.|Collection complete.
Передано в подразделение|Бөлімге жіберілді|Assigned to department
реакций|реакция|reactions
ответов|жауап|replies
открытых|ашық|open
обращений|өтініш|requests
негатива|теріс пікір|negative
проблем в выбранном периоде|таңдалған кезеңдегі мәселе|issues in the selected period
приоритет|басымдық|priority
мин|мин|min
п.п.|п.т.|pp
ч|сағ|h
из|ішінен|of
Ручная загрузка|Қолмен жүктеу|Manual upload
Ссылка на оригинал|Түпнұсқаға сілтеме|Original link
Неверный логин или пароль|Логин немесе құпиясөз қате|Invalid username or password
Необходима авторизация|Кіру қажет|Sign-in required
Название обязательно|Атауы міндетті|Name is required
Логин уже существует|Логин бұрыннан бар|Username already exists
Пароль должен содержать не менее 12 символов|Құпиясөз кемінде 12 таңбадан тұруы керек|Password must contain at least 12 characters
Нельзя отключить собственную учётную запись|Өз тіркелгіңізді өшіруге болмайды|You cannot disable your own account
Нельзя отключить или понизить роль последнего администратора|Соңғы әкімшіні өшіруге немесе рөлін төмендетуге болмайды|You cannot disable or demote the last administrator
Отопление|Жылыту|Heating
Водоснабжение|Сумен жабдықтау|Water supply
Вывоз отходов|Қоқыс шығару|Waste collection
Работа лифтов|Лифтілердің жұмысы|Elevator service
Ремонт дорог|Жол жөндеу|Road repairs
Общественный транспорт|Қоғамдық көлік|Public transport
Дорожная безопасность|Жол қауіпсіздігі|Road safety
Освещение|Жарықтандыру|Street lighting
Детские площадки|Балалар ойын алаңдары|Playgrounds
Школы и обучение|Мектептер және білім беру|Schools and education
Дошкольное образование|Мектепке дейінгі білім беру|Preschool education
Медицинская помощь|Медициналық көмек|Medical care
Качество воздуха|Ауа сапасы|Air quality
Свалки|Қоқыс үйінділері|Dumping sites
Бродячие животные|Қаңғыбас жануарлар|Stray animals
Социальные выплаты|Әлеуметтік төлемдер|Social benefits
Жилищная очередь|Тұрғын үй кезегі|Housing waiting list
Культурные учреждения|Мәдениет мекемелері|Cultural institutions
Поддержка бизнеса|Бизнесті қолдау|Business support
Северный|Солтүстік|North
Южный|Оңтүстік|South
Восточный|Шығыс|East
Западный|Батыс|West
Центральный|Орталық|Central
Новый|Жаңа|New
за 7 дней|7 күн бойынша|over 7 days
за 14 дней|14 күн бойынша|over 14 days
за 30 дней|30 күн бойынша|over 30 days
за 90 дней|90 күн бойынша|over 90 days
Включить|Қосу|Enable
Отключить|Өшіру|Disable
Модель Naive Bayes на учебных RU/KZ-примерах|RU/KZ оқу мысалдарымен үйретілген Naive Bayes моделі|Naive Bayes model trained on RU/KZ examples
оценка уверенности не калибрована|сенімділік бағасы калибрленбеген|confidence estimate is not calibrated
Признаки|Белгілер|Features
признаки|белгілер|features
Срочность|Шұғылдық|Urgency
срочность|шұғылдық|urgency
Тональность и интенсивность|Эмоциялық реңк және оның қарқындылығы|Sentiment and intensity
повторные обращения и рост за 24 часа|қайталанған өтініштер және 24 сағаттағы өсім|repeated requests and growth over 24 hours
уязвимые группы|осал топтар|vulnerable groups
Классификация подтверждена сотрудником|Жіктеуді қызметкер растады|Classification confirmed by staff
Демонстрационная классификация по ключевым словам. Для серверной версии используется обученный базовый классификатор.|Кілт сөздерге негізделген демонстрациялық жіктеу. Серверлік нұсқада үйретілген базалық жіктегіш қолданылады.|Demo classification based on keywords. The server version uses a trained baseline classifier.
Локальная демонстрация: учитываются маркеры срочности и эмоциональная окраска.|Жергілікті демонстрация: шұғылдық белгілері мен эмоциялық реңк ескеріледі.|Local demo: urgency markers and sentiment are considered.
учтено похожее исправление оператора|оператордың ұқсас түзетуі ескерілді|a similar operator correction was considered
Базовая срочность|Базалық шұғылдық|Base urgency
в проблеме|мәселе бойынша|in this issue
за 24 ч|24 сағатта|over 24 hours
нерешено|шешілмеген|unresolved
дн.|күн|days
Итог|Қорытынды|Total
Заполните это поле|Бұл өрісті толтырыңыз|Fill in this field
Введите корректный адрес сайта|Сайттың дұрыс мекенжайын енгізіңіз|Enter a valid website address
Проверьте формат значения|Мәннің пішімін тексеріңіз|Check the value format
Значение слишком короткое|Мән тым қысқа|The value is too short
Значение меньше допустимого|Мән рұқсат етілген шектен төмен|The value is below the allowed minimum
Значение больше допустимого|Мән рұқсат етілген шектен жоғары|The value exceeds the allowed maximum
Введите допустимое значение|Жарамды мәнді енгізіңіз|Enter a valid value
Қазақша|Қазақша|Kazakh
Исполнитель|Орындаушы|Assignee
Не назначен исполнитель|Орындаушы тағайындалмаған|No assignee
Срок исполнения|Орындау мерзімі|Due date
Срок по SLA|SLA бойынша мерзім|SLA deadline
Просрочено|Мерзімі өткен|Overdue
Без исполнителя|Орындаушысыз|Unassigned
Мои открытые|Менің ашық өтініштерім|My open requests
Рабочая очередь|Жұмыс кезегі|Work queue
Все рабочие состояния|Барлық жұмыс күйлері|All operational states
Результат решения|Шешім нәтижесі|Resolution summary
Опишите, что сделано для решения обращения|Өтінішті шешу үшін не істелгенін сипаттаңыз|Describe what was done to resolve the request
Причина просрочки|Кешігу себебі|Reason for delay
Укажите причину задержки и следующий шаг|Кешігу себебін және келесі қадамды көрсетіңіз|State the reason for the delay and the next step
При решении обращения рекомендуется указать результат работы.|Өтініш шешілгенде жұмыс нәтижесін көрсету ұсынылады.|When resolving a request, record what was done.
Комментарии команды|Команда пікірлері|Team comments
Комментариев пока нет|Әзірге пікір жоқ|No comments yet
Внутренний комментарий|Ішкі пікір|Internal comment
Добавить комментарий|Пікір қосу|Add comment
Комментарий добавлен|Пікір қосылды|Comment added
Комментарий должен содержать от 1 до 4000 символов|Пікір 1–4000 таңбадан тұруы керек|A comment must contain 1–4,000 characters
История обращения|Өтініш тарихы|Request history
История изменений пока пуста|Әзірге өзгерістер тарихы жоқ|No changes recorded yet
Обновлено обращение|Өтініш жаңартылды|Request updated
Добавлен комментарий|Пікір қосылды|Comment added
Проблемы объединены|Мәселелер біріктірілді|Issues merged
Проблема разделена|Мәселе бөлінді|Issue split
Изменённые поля|Өзгертілген өрістер|Changed fields
Выберите исполнителя из нужного подразделения|Тиісті бөлімнен орындаушыны таңдаңыз|Choose an assignee from the relevant department
Статусы меняются последовательно|Мәртебелер ретімен өзгереді|Statuses must follow the workflow sequence
Некорректная дата|Күн қате көрсетілген|Invalid date
Объединить выбранные|Таңдалғандарды біріктіру|Merge selected
Выбрано проблем|Таңдалған мәселелер|Selected issues
Снять выбор|Таңдауды алып тастау|Clear selection
Объединение проблем|Мәселелерді біріктіру|Merge issues
Название объединённой проблемы|Біріктірілген мәселенің атауы|Merged issue title
Объединить проблемы|Мәселелерді біріктіру|Merge issues
Выберите не менее двух проблем|Кемінде екі мәселені таңдаңыз|Select at least two issues
Проблема не найдена|Мәселе табылмады|Issue not found
Публичные и приватные проблемы объединяются отдельно|Ашық және жеке мәселелер бөлек біріктіріледі|Public and private issues must be merged separately
Обращения сохранят свои статусы, исполнителей и историю.|Өтініштердің мәртебелері, орындаушылары және тарихы сақталады.|Requests keep their statuses, assignees and history.
Разделить|Бөлу|Split
Разделение проблемы|Мәселені бөлу|Split issue
Название новой проблемы|Жаңа мәселенің атауы|New issue title
Выделить в новую проблему|Жаңа мәселеге бөлу|Move to a new issue
Выберите часть обращений для выделения|Бөлу үшін өтініштердің бір бөлігін таңдаңыз|Select some of the requests to split off
Остальные обращения останутся в исходной проблеме.|Қалған өтініштер бастапқы мәселеде қалады.|The remaining requests stay in the original issue.
Выбрать проблему|Мәселені таңдау|Select issue
Выбрать обращение|Өтінішті таңдау|Select request
Настроенный срок|Бапталған мерзім|Custom deadline
Автоматический срок по SLA|SLA бойынша автоматты мерзім|Automatic SLA deadline
Сроки и исполнители|Мерзімдер мен орындаушылар|Deadlines and assignees
Проверить подключение|Қосылымды тексеру|Test connection
Проверка источника|Дереккөзді тексеру|Source test
Тест не импортирует данные.|Тест деректерді импорттамайды.|This test does not import data.
В демонстрации реальное подключение проверяет сервер.|Демонстрацияда нақты қосылымды сервер тексереді.|Live connections are tested by the server.
Рабочая база Павлодара|Павлодардың жұмыс базасы|Pavlodar workspace
Открыть рабочую базу|Жұмыс базасын ашу|Open shared workspace
Открыть демонстрацию|Демонстрацияны ашу|Open demo
Войдите под учётной записью команды. ChatGPT не требуется.|Команда тіркелгісімен кіріңіз. ChatGPT қажет емес.|Sign in with your team account. ChatGPT is not required.
Общая база команды|Команданың ортақ базасы|Shared team database
В рабочей базе доступны только публичные обращения.|Жұмыс базасында тек ашық өтініштер қолжетімді.|The shared workspace accepts public requests only.
XLSX и DOCX доступны в локальной версии. PDF можно сохранить через печать браузера.|XLSX пен DOCX жергілікті нұсқада қолжетімді. PDF браузердің басып шығару терезесі арқылы сақталады.|XLSX and DOCX are available in the local version. Save PDF through browser printing.
Исполнитель и срок|Орындаушы және мерзім|Assignee and deadline
Рабочая база временно недоступна|Жұмыс базасы уақытша қолжетімсіз|The shared workspace is temporarily unavailable
Открытые новости Павлодара и области. Это публикации СМИ и ведомств, не выборка обращений жителей.|Павлодар қаласы мен облысының ашық жаңалықтары. Бұл БАҚ пен ведомстволардың жарияланымдары, тұрғындар өтініштерінің іріктемесі емес.|Public news from Pavlodar and the region. These are media and government publications, not a sample of resident requests.
Импорт файлов доступен в локальной версии|Файлдарды импорттау жергілікті нұсқада қолжетімді|File import is available in the local version
Найдено записей|Табылған жазбалар|Records found
Пример данных|Деректер мысалы|Data sample
Синтетический источник работает в этом браузере.|Синтетикалық дереккөз осы браузерде жұмыс істейді.|This synthetic source runs in this browser.
Сравни жалобы по ЖКХ за неделю|ТКШ бойынша апталық шағымдарды салыстыр|Compare utilities complaints over the last week
Какие обращения просрочены?|Қай өтініштердің мерзімі өткен?|Which requests are overdue?
Не менее 16 символов в пароле. Сотруднику отдела назначьте подразделение.|Құпиясөз кемінде 16 таңбадан тұруы керек. Бөлім қызметкеріне бөлім тағайындаңыз.|Use at least 16 characters for the password. Assign a department to department staff.
В общей базе доступны четыре проверенные ленты; дополнительные источники подключаются в локальной версии.|Ортақ базада тексерілген төрт жаңалықтар арнасы бар; қосымша дереккөздер жергілікті нұсқада қосылады.|The shared workspace offers four verified feeds; additional sources can be connected in the local version.
Поиск и сводка по источникам|Дереккөздер бойынша іздеу және шолу|Search and summary based on sources
Нейтральный баланс|Бейтарап теңгерім|Neutral balance
`;
const dictionary = {};
for (const row of entries.trim().split('\n')) { const parts=row.split('|'); if(parts.length===3)dictionary[parts[0]]={kk:parts[1],en:parts[2]}; }
const originalText = new WeakMap(), originalAttributes = new WeakMap();
const localeMap={ru:'ru-RU',kk:'kk-KZ',en:'en-GB'};
let lang='ru';
try { const stored=JSON.parse(localStorage.getItem('qala-pulse-preferences-v3')||'{}'); if(localeMap[stored.lang])lang=stored.lang; } catch {}
const fragmentKeys=Object.keys(dictionary).sort((a,b)=>b.length-a.length);
function text(input,target=lang){const value=String(input??'');if(target==='ru')return value;const leading=value.match(/^\s*/)[0],trailing=value.match(/\s*$/)[0],trimmed=value.trim();if(dictionary[trimmed])return leading+dictionary[trimmed][target]+trailing;let output='',cursor=0;while(cursor<value.length){let found=null;for(const key of fragmentKeys){if(value.startsWith(key,cursor)){const before=value[cursor-1]||'',after=value[cursor+key.length]||'';if((!/[\p{L}\p{N}]/u.test(key[0])||!/[\p{L}\p{N}]/u.test(before))&&(!/[\p{L}\p{N}]/u.test(key.at(-1))||!/[\p{L}\p{N}]/u.test(after))){found=key;break}}}if(found){output+=dictionary[found][target];cursor+=found.length}else output+=value[cursor++]}return output}
function apply(root=document.body){document.documentElement.lang=lang;document.title='Qala Pulse — '+text('Городская обратная связь');const nodes=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let node;while((node=nodes.nextNode())){const parent=node.parentElement;if(!parent||parent.closest('[data-original],script,style,[data-language-select]'))continue;if(!originalText.has(node))originalText.set(node,node.nodeValue);node.nodeValue=text(originalText.get(node));}root.querySelectorAll('[aria-label],[title],[placeholder]').forEach(el=>{if(el.closest('[data-original]'))return;let attrs=originalAttributes.get(el);if(!attrs){attrs={};for(const name of ['aria-label','title','placeholder'])if(el.hasAttribute(name))attrs[name]=el.getAttribute(name);originalAttributes.set(el,attrs)}for(const [name,value]of Object.entries(attrs))el.setAttribute(name,text(value))});root.querySelectorAll('[data-language-select]').forEach(el=>el.value=lang);}
function set(value){if(!localeMap[value])return;lang=value;document.documentElement.lang=value;document.title='Qala Pulse — '+text('Городская обратная связь')}
window.QalaI18n={text,apply,set,get lang(){return lang},get locale(){return localeMap[lang]},dictionary};
})();
