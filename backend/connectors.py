"""Read-only public RSS/JSON and owner-authorized Telegram Bot API connectors.

No scraping behind logins, credential collection, or outgoing messaging.
RSS: https://www.rssboard.org/rss-specification
Telegram: https://core.telegram.org/bots/api#getupdates
"""
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
import html
import http.client
import ipaddress
import json
import os
import re
import socket
import ssl
from urllib.parse import urlsplit, urlencode
import xml.etree.ElementTree as ET

MAX_BYTES = 2 * 1024 * 1024
TIMEOUT = 12

class ConnectorError(ValueError):
    pass

def _public_addresses(host):
    if not host or host.lower() in ('localhost','metadata.google.internal'):
        raise ConnectorError('Источник должен использовать публичный HTTPS-адрес')
    try:
        entries=socket.getaddrinfo(host,443,type=socket.SOCK_STREAM)
    except OSError:
        raise ConnectorError('Не удалось разрешить имя источника') from None
    addresses=list(dict.fromkeys(e[4][0] for e in entries))
    if not addresses or any(not ipaddress.ip_address(a).is_global for a in addresses):
        raise ConnectorError('Локальные, служебные и частные адреса источников запрещены')
    return addresses

class _PinnedHTTPS(http.client.HTTPSConnection):
    def __init__(self,hostname,address):
        super().__init__(hostname,443,timeout=TIMEOUT,context=ssl.create_default_context())
        self.address=address
    def connect(self):
        raw=socket.create_connection((self.address,443),self.timeout)
        try:
            self.sock=self._context.wrap_socket(raw,server_hostname=self.host)
        except Exception:
            raw.close()
            raise

def safe_fetch(url, headers=None):
    """Pin validated public DNS resolution, verify TLS and never follow redirects."""
    parts=urlsplit(str(url))
    try:
        port=parts.port
    except ValueError:
        raise ConnectorError('Некорректный порт источника') from None
    if parts.scheme!='https' or parts.username or parts.password or port not in (None,443):
        raise ConnectorError('Разрешены только публичные HTTPS-источники на порту 443 без пароля в URL')
    addresses=_public_addresses(parts.hostname)
    request_headers={'User-Agent':'QalaPulse-MVP/1.0 (public-feed-reader)','Accept':'application/rss+xml,application/atom+xml,application/json,application/xml','Accept-Encoding':'identity'}
    request_headers.update(headers or {})
    connection=_PinnedHTTPS(parts.hostname,addresses[0])
    try:
        path=(parts.path or '/')+('?' + parts.query if parts.query else '')
        connection.request('GET',path,headers=request_headers)
        response=connection.getresponse()
        if 300<=response.status<400:
            raise ConnectorError('Источник перенаправляет запрос; укажите конечный публичный HTTPS-URL')
        if response.status!=200:
            raise ConnectorError(f'Источник вернул HTTP {response.status}')
        length=response.getheader('Content-Length')
        if length and int(length)>MAX_BYTES:
            raise ConnectorError('Ответ источника превышает 2 МБ')
        if response.getheader('Content-Encoding','identity') not in ('','identity'):
            raise ConnectorError('Сжатый ответ источника не поддерживается')
        data=response.read(MAX_BYTES+1)
        if len(data)>MAX_BYTES:
            raise ConnectorError('Ответ источника превышает 2 МБ')
        return data
    except (OSError,ValueError,http.client.HTTPException) as exc:
        if isinstance(exc,ConnectorError): raise
        raise ConnectorError('Ошибка защищённого соединения с источником') from None
    finally:
        connection.close()

def _clean(text):
    return re.sub(r'\s+',' ',html.unescape(re.sub(r'<[^>]+>',' ',str(text or '')))).strip()[:15000]

def _date(value):
    if not value: return datetime.now(timezone.utc).isoformat()
    try:
        dt=datetime.fromisoformat(str(value).replace('Z','+00:00'))
    except (ValueError,TypeError):
        try: dt=parsedate_to_datetime(str(value))
        except (ValueError,TypeError): raise ConnectorError('Не удалось прочитать дату публикации') from None
    if dt.tzinfo is None: dt=dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc).isoformat()

def _url(value):
    parts=urlsplit(str(value or ''))
    return str(value) if parts.scheme in ('http','https') and parts.hostname and not parts.username else ''

def _rss(source,secrets):
    data=safe_fetch(source.get('url',''))
    if b'<!DOCTYPE' in data.upper() or b'<!ENTITY' in data.upper():
        raise ConnectorError('DTD и XML-сущности в RSS запрещены')
    try: root=ET.fromstring(data)
    except ET.ParseError: raise ConnectorError('Некорректный RSS/Atom XML') from None
    rows=[]
    atom='{http://www.w3.org/2005/Atom}'
    entries=root.findall('./channel/item') or root.findall(atom+'entry')
    if not entries and root.tag not in ('rss',atom+'feed'):
        raise ConnectorError('Источник не является RSS или Atom-лентой')
    for entry in entries[:500]:
        if entry.tag==atom+'entry':
            title=entry.findtext(atom+'title') or ''
            desc=entry.findtext(atom+'summary') or entry.findtext(atom+'content') or ''
            link=entry.find(atom+'link')
            url=link.get('href','') if link is not None else ''
            when=entry.findtext(atom+'published') or entry.findtext(atom+'updated')
            author=entry.findtext(atom+'author/'+atom+'name') or ''
        else:
            title=entry.findtext('title') or ''
            desc=entry.findtext('description') or ''
            url=entry.findtext('link') or ''
            when=entry.findtext('pubDate')
            author=entry.findtext('author') or ''
        text=_clean(title+' '+desc)
        if text:
            rows.append({'text':text,'source_id':source['id'],'url':_url(url),'published_at':_date(when),'author':author,'is_private':False})
    return rows

def _portal(source,secrets):
    try: data=json.loads(safe_fetch(source.get('url','')).decode('utf-8-sig'))
    except (ValueError,UnicodeError): raise ConnectorError('Источник должен вернуть UTF-8 JSON') from None
    rows=data.get('items') if isinstance(data,dict) else data
    if not isinstance(rows,list): raise ConnectorError('Ожидается JSON-массив или объект с массивом items')
    result=[]
    for record in rows[:1000]:
        if not isinstance(record,dict) or not isinstance(record.get('text'),str):
            raise ConnectorError('Каждая запись JSON должна иметь строковое поле text')
        result.append({'text':_clean(record['text']),'source_id':source['id'],'url':_url(record.get('url')),
                       'published_at':_date(record.get('published_at') or record.get('date')),
                       'author':str(record.get('author_id','')),'district':str(record.get('district','')),
                       'reactions':max(0,int(record.get('reactions',0))), 'replies':max(0,int(record.get('replies',0))), 'is_private':False})
    return result

def _telegram(source,secrets):
    if not source.get('official_account_confirmed'):
        raise ConnectorError('Подтвердите подключение официального бота владельцем аккаунта')
    env_name=str(source.get('token_env') or 'TELEGRAM_BOT_TOKEN')
    if not re.fullmatch(r'[A-Z][A-Z0-9_]{0,100}',env_name):
        raise ConnectorError('token_env должен быть именем переменной окружения')
    token=(secrets or {}).get(env_name) or (secrets or {}).get('telegram_token') or os.getenv(env_name,'')
    if not re.fullmatch(r'\d+:[A-Za-z0-9_-]{20,}',token):
        raise ConnectorError('Настройте TELEGRAM_BOT_TOKEN официального бота на сервере')
    params={'timeout':0,'limit':100,'offset':int(source.get('cursor') or 0), 'allowed_updates':json.dumps(['message','channel_post'])}
    # URL contains a secret; safe_fetch and this module never log request URLs.
    url='https://api.telegram.org/bot'+token+'/getUpdates?'+urlencode(params)
    try: payload=json.loads(safe_fetch(url).decode('utf-8'))
    except (ValueError,UnicodeError): raise ConnectorError('Некорректный ответ Telegram API') from None
    if not payload.get('ok'): raise ConnectorError('Telegram API отклонил запрос; проверьте токен и отсутствие webhook')
    result=[]
    cursor=int(source.get('cursor') or 0)
    direct=source.get('type')=='direct'
    parts=urlsplit(source.get('url',''))
    username=parts.path.strip('/').split('/')[0].lower() if parts.hostname in ('t.me','telegram.me') else str(source.get('channel_username','')).lstrip('@').lower()
    if not direct and not username:
        raise ConnectorError('Укажите публичный Telegram-канал https://t.me/channel; бот должен быть подключён к нему')
    for update in payload.get('result',[]):
        cursor=max(cursor,int(update['update_id'])+1)
        message=update.get('message') if direct else update.get('channel_post')
        if not message: continue
        chat=message.get('chat',{})
        if direct and chat.get('type')!='private': continue
        if not direct and (chat.get('type')!='channel' or str(chat.get('username','')).lower()!=username): continue
        text=message.get('text') or message.get('caption') or ''
        if not text: continue
        result.append({'text':text[:15000],'source_id':source['id'],'is_private':direct,
                       'url':'' if direct else f"https://t.me/{username}/{message['message_id']}",
                       'published_at':datetime.fromtimestamp(message['date'],timezone.utc).isoformat(),
                       'author':str(message.get('from',{}).get('id') or message.get('sender_chat',{}).get('id') or ''),
                       'reactions':0,'replies':0})
    source['cursor']=cursor
    return result

CONNECTORS={'rss':_rss,'portal':_portal,'telegram':_telegram,'direct':_telegram}

def register_connector(kind,collector):
    if not callable(collector): raise TypeError('collector must be callable')
    CONNECTORS[str(kind)]=collector

def collect_source(source,secrets=None):
    if source.get('mode')!='live':
        raise ConnectorError('Сетевой сбор доступен только для источника в режиме live')
    collector=CONNECTORS.get(source.get('type'))
    if not collector: raise ConnectorError('Для этого типа источника нет зарегистрированного коннектора')
    rows=collector(source,secrets or {})
    keywords=source.get('keywords') or []
    if isinstance(keywords,str): keywords=[s.strip() for s in keywords.split(',') if s.strip()]
    return [row for row in rows if not keywords or any(k.lower() in row['text'].lower() for k in keywords)]
