export const pavlodarSources = [
 {id:'pavlodarnews-ru',name:'PavlodarNews · русский',url:'https://pavlodarnews.kz/ru/rss/latest-posts',content_kind:'news'},
 {id:'pavlodarnews-kk',name:'PavlodarNews · қазақша',url:'https://pavlodarnews.kz/rss/latest-posts',content_kind:'news'},
 {id:'pavlodar-akimat',name:'Акимат Павлодарской области',url:'https://www.gov.kz/api/v1/public/rss/pavlodar/news/ru',content_kind:'official_news'},
 {id:'irstar',name:'Звезда Прииртышья',url:'https://irstar.kz/feed/',content_kind:'news'},
].map(s=>({...s,type:'rss',mode:'live',enabled:true,interval_minutes:60,keywords:[],last_collected:null,last_error:null,city:'Павлодар',data_scope:'public_news',description:'Открытые публикации СМИ/ведомства; не обращения жителей.'}));
export const departmentCatalog=[
 ['education','Образование'],['culture','Культура'],['utilities','ЖКХ'],['transport','Дороги и транспорт'],['improvement','Благоустройство'],['health','Здравоохранение'],['ecology','Экология'],['safety','Безопасность и порядок'],['social','Социальная защита'],['business','Предпринимательство'],['other','Прочее'],
].map(([id,name])=>({id,name,keywords:[],responsible:''}));
