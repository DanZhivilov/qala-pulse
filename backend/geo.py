"""Address → map point for Pavlodar via OpenStreetMap Nominatim (TZ 3.2.4, dashboard 4).

Only an address string leaves the server: never message text or author data.
For private requests only the street name is sent (no house number), and the
stored point is rounded to roughly a hundred metres, so the map can show
density without pinpointing a resident. Results, including misses, are cached
and requests are spaced at least a second apart, as the Nominatim usage
policy requires. Off unless GEOCODER_ENABLED=true.
"""
from __future__ import annotations
import hashlib
import json
import os
import re
import threading
import time
from urllib.parse import urlencode, urlparse
from urllib.request import Request, urlopen

CITY = 'Павлодар'
# Pavlodar city limits (south, west, north, east); points outside are rejected.
BOUNDS = (52.20, 76.85, 52.36, 77.06)
USER_AGENT = 'QalaPulse/1.0 (+https://github.com/AIFESTHackathon2026/team-legion)'
_LOCK = threading.Lock()
_last = [0.0]

_KIND = re.compile(r'(?i)(?<!\w)(?:ул\.|улица|пр-т|пр\.|проспект|мкр\.?|микрорайон|пер\.|переулок|б-р|бульвар|наб\.)\s*')
_HIDDEN = re.compile(r'скрыт|не указан', re.I)


def configuration(demo=False):
    base = os.environ.get('GEOCODER_URL', 'https://nominatim.openstreetmap.org').rstrip('/')
    parsed = urlparse(base)
    # A local fake service is accepted only in demo mode (tests).
    if not (parsed.scheme == 'https' or (demo and parsed.scheme == 'http' and parsed.hostname == '127.0.0.1')):
        base = 'https://nominatim.openstreetmap.org'
    return {'enabled': os.environ.get('GEOCODER_ENABLED', 'false').lower() == 'true', 'base': base}


def query(address, street_only=False):
    """«ул. Ломова, 45» → «Ломова 45»; None when there is nothing to look up."""
    value = str(address or '').strip()
    if len(value) < 3 or _HIDDEN.search(value):
        return None
    value = _KIND.sub('', value)
    value = re.sub(r'\s*,\s*', ' ', value)
    value = re.sub(r'(?i)(?<!\w)(?:д\.|дом)\s*', '', value)
    if street_only:
        value = re.sub(r'\d+\S*', '', value)
    value = re.sub(r'\s+', ' ', value).strip(' ,.')
    return value if re.search(r'[A-Za-zА-Яа-яЁёӘәІіҢңҒғҮүҰұҚқӨөҺһ]{3}', value) else None


def cache_key(text):
    return 'geo-' + hashlib.sha256(text.lower().encode()).hexdigest()[:24]


def lookup(text, config):
    """One Nominatim request; returns {'lat','lng','precision'} or None. Raises on network failure."""
    with _LOCK:
        wait = 1.1 - (time.time() - _last[0])
        if wait > 0:
            time.sleep(wait)
        _last[0] = time.time()
    south, west, north, east = BOUNDS
    url = config['base'] + '/search?' + urlencode({'q': text + ', ' + CITY, 'format': 'jsonv2', 'limit': 1, 'countrycodes': 'kz',
                                                    'viewbox': f'{west},{north},{east},{south}', 'bounded': 1, 'accept-language': 'ru'})
    with urlopen(Request(url, headers={'User-Agent': USER_AGENT}), timeout=15) as response:
        rows = json.loads(response.read(512 * 1024))
    if not rows:
        return None
    lat, lng = float(rows[0]['lat']), float(rows[0]['lon'])
    if not (south <= lat <= north and west <= lng <= east):
        return None
    kind = rows[0].get('addresstype') or rows[0].get('type') or ''
    precision = 'building' if kind in ('building', 'house', 'amenity', 'tourism', 'shop', 'office') else 'street'
    return {'lat': round(lat, 6), 'lng': round(lng, 6), 'precision': precision}


def locate(store, text, config):
    """Cached lookup. A cached miss is retried after a week; network errors are not cached."""
    key = cache_key(text)
    cached = store.get('geocache', key)
    if cached and (cached.get('hit') or time.time() - cached.get('at', 0) < 7 * 86400):
        return cached.get('hit')
    hit = lookup(text, config)
    store.put('geocache', {'id': key, 'hit': hit, 'at': time.time()})
    return hit
