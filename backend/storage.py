"""SQLite persistence. Direct content is Fernet-encrypted at rest."""
from __future__ import annotations
import json, os, sqlite3, threading, secrets
from pathlib import Path
from contextlib import contextmanager
from cryptography.fernet import Fernet

class Store:
    def __init__(self, path, key, demo=True):
        self.path = str(path)
        Path(self.path).parent.mkdir(parents=True, exist_ok=True)
        self.fernet = Fernet(key.encode() if isinstance(key, str) else key)
        self.lock = threading.RLock()
        with self.connect() as db:
            db.executescript('''
            PRAGMA journal_mode=WAL;
            CREATE TABLE IF NOT EXISTS records (kind TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY(kind,id));
            CREATE TABLE IF NOT EXISTS items (id TEXT PRIMARY KEY, fingerprint TEXT UNIQUE NOT NULL, data TEXT NOT NULL, private INTEGER NOT NULL DEFAULT 0, published_at TEXT NOT NULL);
            CREATE INDEX IF NOT EXISTS item_date ON items(published_at);
            CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires REAL NOT NULL);
            CREATE TABLE IF NOT EXISTS audit (id INTEGER PRIMARY KEY AUTOINCREMENT, actor TEXT, action TEXT, target TEXT, at TEXT);
            CREATE TABLE IF NOT EXISTS resident_requests (id TEXT PRIMARY KEY, data TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS rate_limits (key TEXT PRIMARY KEY, count INTEGER NOT NULL, until REAL NOT NULL);
            ''')

    @contextmanager
    def connect(self):
        db = sqlite3.connect(self.path, timeout=30)
        db.row_factory = sqlite3.Row
        db.execute('PRAGMA secure_delete=ON')
        try:
            yield db
            db.commit()
        except Exception:
            db.rollback()
            raise
        finally:
            db.close()

    def list(self, kind):
        with self.connect() as db:
            return [json.loads(r['data']) for r in db.execute('SELECT data FROM records WHERE kind=? ORDER BY rowid', (kind,))]

    def get(self, kind, ident):
        with self.connect() as db:
            row = db.execute('SELECT data FROM records WHERE kind=? AND id=?', (kind, str(ident))).fetchone()
            return json.loads(row['data']) if row else None

    def put(self, kind, obj):
        with self.connect() as db:
            db.execute('INSERT INTO records VALUES (?,?,?) ON CONFLICT(kind,id) DO UPDATE SET data=excluded.data', (kind, str(obj['id']), json.dumps(obj, ensure_ascii=False)))

    def remove(self, kind, ident):
        with self.connect() as db:
            db.execute('DELETE FROM records WHERE kind=? AND id=?', (kind, ident))

    def compare_and_put_profile(self, user_id, profile, expected_revision):
        """Compare and save one private profile atomically, including its first write."""
        with self.lock, self.connect() as db:
            db.execute('BEGIN IMMEDIATE')
            row = db.execute('SELECT data FROM records WHERE kind=? AND id=?', ('user_profile', str(user_id))).fetchone()
            previous = json.loads(row['data']) if row else {}
            if previous.get('_revision', 0) != expected_revision:
                return None
            record = {**profile, 'id': str(user_id), '_revision': expected_revision + 1}
            db.execute('INSERT INTO records VALUES (?,?,?) ON CONFLICT(kind,id) DO UPDATE SET data=excluded.data',
                       ('user_profile', str(user_id), json.dumps(record, ensure_ascii=False)))
            return record

    def encode(self, item):
        value = json.dumps(item, ensure_ascii=False)
        return self.fernet.encrypt(value.encode()).decode() if item.get('is_private') else value

    def decode(self, row):
        value = self.fernet.decrypt(row['data'].encode()).decode() if row['private'] else row['data']
        return json.loads(value)

    def items(self):
        with self.connect() as db:
            return [self.decode(r) for r in db.execute('SELECT * FROM items ORDER BY published_at DESC')]

    def item(self, ident):
        with self.connect() as db:
            row = db.execute('SELECT * FROM items WHERE id=?', (str(ident),)).fetchone()
            return self.decode(row) if row else None

    def find_fingerprint(self, fingerprint):
        with self.connect() as db:
            row = db.execute('SELECT * FROM items WHERE fingerprint=?', (fingerprint,)).fetchone()
            return self.decode(row) if row else None

    def insert_item(self, item, fingerprint):
        with self.connect() as db:
            db.execute('INSERT INTO items VALUES (?,?,?,?,?)', (str(item['id']), fingerprint, self.encode(item), int(bool(item.get('is_private'))), item['published_at']))

    def update_item(self, item):
        with self.connect() as db:
            db.execute('UPDATE items SET data=?,private=?,published_at=? WHERE id=?', (self.encode(item), int(bool(item.get('is_private'))), item['published_at'], str(item['id'])))

    def delete_item(self, ident):
        with self.connect() as db:
            db.execute('DELETE FROM items WHERE id=?', (str(ident),))
            db.execute('DELETE FROM records WHERE kind=? AND id=?', ('correction',str(ident)))

    def audit(self, actor, action, target, at):
        with self.connect() as db:
            db.execute('INSERT INTO audit(actor,action,target,at) VALUES (?,?,?,?)', (str(actor), action, str(target), at))

    def logs(self, limit=150):
        with self.connect() as db:
            return [dict(r) for r in db.execute('SELECT * FROM audit ORDER BY id DESC LIMIT ?', (limit,))]

    def add_session(self, token_hash, user_id, expires):
        with self.connect() as db:
            db.execute('INSERT INTO sessions VALUES (?,?,?)', (token_hash, str(user_id), expires))

    def session(self, token_hash, now):
        with self.connect() as db:
            db.execute('DELETE FROM sessions WHERE expires<?', (now,))
            row = db.execute('SELECT user_id FROM sessions WHERE token_hash=? AND expires>?', (token_hash, now)).fetchone()
        return self.get('user', row['user_id']) if row else None

    def delete_session(self, token_hash):
        with self.connect() as db:
            db.execute('DELETE FROM sessions WHERE token_hash=?', (token_hash,))

    def delete_user_sessions(self, user_id):
        with self.connect() as db:
            db.execute('DELETE FROM sessions WHERE user_id=?', (str(user_id),))

    # Resident requests contain addresses and free text addressed to the akimat,
    # so they are always encrypted, like Direct.
    def _resident(self, row):
        return {**json.loads(self.fernet.decrypt(row['data'].encode()).decode()), '_revision': row['revision']} if row else None

    def resident_get(self, ident):
        with self.connect() as db:
            return self._resident(db.execute('SELECT * FROM resident_requests WHERE id=?', (str(ident),)).fetchone())

    def resident_all(self):
        with self.connect() as db:
            return [self._resident(r) for r in db.execute('SELECT * FROM resident_requests ORDER BY created_at DESC, id DESC')]

    def resident_insert(self, record, capacity):
        """Insert unless the ID exists or the capacity is reached; returns True when inserted."""
        data = {k: v for k, v in record.items() if k != '_revision'}
        with self.lock, self.connect() as db:
            db.execute('BEGIN IMMEDIATE')
            if db.execute('SELECT 1 FROM resident_requests WHERE id=?', (str(record['id']),)).fetchone(): return False
            if db.execute('SELECT count(*) FROM resident_requests').fetchone()[0] >= capacity: return False
            db.execute('INSERT INTO resident_requests VALUES (?,?,0,?)', (str(record['id']), self.fernet.encrypt(json.dumps(data, ensure_ascii=False).encode()).decode(), record['created_at']))
            return True

    def resident_update(self, record, expected_revision):
        """Compare-and-save; returns False when another writer changed the record first."""
        data = {k: v for k, v in record.items() if k != '_revision'}
        with self.connect() as db:
            cursor = db.execute('UPDATE resident_requests SET data=?, revision=revision+1 WHERE id=? AND revision=?',
                                (self.fernet.encrypt(json.dumps(data, ensure_ascii=False).encode()).decode(), str(record['id']), int(expected_revision)))
            return cursor.rowcount == 1

    def rate_hit(self, key, limit, window_seconds, now):
        """Count one attempt in a fixed window; returns False when the limit is already reached."""
        with self.lock, self.connect() as db:
            db.execute('BEGIN IMMEDIATE')
            db.execute('DELETE FROM rate_limits WHERE until<=?', (now,))
            row = db.execute('SELECT count FROM rate_limits WHERE key=?', (key,)).fetchone()
            if row and row['count'] >= limit: return False
            if row: db.execute('UPDATE rate_limits SET count=count+1 WHERE key=?', (key,))
            else: db.execute('INSERT INTO rate_limits VALUES (?,1,?)', (key, now + window_seconds))
            return True
