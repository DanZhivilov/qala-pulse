"""One-command system check before a demo: all automated tests plus a live request lifecycle.

Run from the project root:  .venv/bin/python tools/check_system.py
It starts a fresh demo server in test-results/ (synthetic data, deleted afterwards),
walks one resident request through every role and status, and prints a plain report.
Your own data/ directory is never touched.
"""
import http.cookiejar
import json
import os
from pathlib import Path
import secrets
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
import uuid

ROOT = Path(__file__).resolve().parents[1]
RESULTS = []


def report(name, ok, detail=''):
    RESULTS.append(ok)
    print(('  ✅ ' if ok else '  ❌ ') + name + (f' — {detail}' if detail else ''), flush=True)


def run(title, command, env=None):
    started = time.time()
    done = subprocess.run(command, cwd=ROOT, env=env, capture_output=True, text=True)
    tail = (done.stdout + done.stderr).strip().splitlines()[-1:] or ['']
    report(title, done.returncode == 0, f'{tail[0][:110]} ({time.time() - started:.0f} с)')


class Client:
    def __init__(self, base):
        self.base = base
        self.opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))

    def __call__(self, path, method='GET', data=None):
        request = urllib.request.Request(self.base + path, None if data is None else json.dumps(data).encode(),
                                         {'Content-Type': 'application/json', 'Origin': self.base}, method=method)
        try:
            with self.opener.open(request, timeout=30) as response:
                return response.status, json.loads(response.read())
        except urllib.error.HTTPError as error:
            return error.code, json.loads(error.read() or b'{}')


def lifecycle(base):
    resident, admin = Client(base), Client(base)
    request_id, code = str(uuid.uuid4()), secrets.token_hex(32)
    track = lambda: resident('/api/resident/track', 'POST', {'request_id': request_id, 'access_code': code})[1]['request']
    status, _ = resident('/api/resident/submit', 'POST', {'request_id': request_id, 'access_code': code, 'district': '',
                                                          'text': 'Во дворе дома не горят фонари, на детской площадке темно и опасно вечером.',
                                                          'address': 'ул. Академика Бектурова, 115'})
    report('Житель подал обращение и получил номер', status == 201)
    report('Житель видит статус «Получено»', track()['status'] == 'new')
    admin('/api/login', 'POST', {'username': 'admin', 'password': 'demo-2026'})
    item = next((i for i in admin('/api/bootstrap')[1]['items'] if i.get('resident_request_id') == request_id), None)
    report('Обращение попало в ленту с анализом ИИ', bool(item), f"подразделение {item['department_id']}, уверенность {item['confidence']}" if item else '')
    if not item:
        return
    if item['department_id'] != 'improvement':
        admin('/api/items/' + item['id'], 'PATCH', {'department_id': 'improvement'})
    password = 'Check-' + secrets.token_hex(8)
    status, created = admin('/api/users', 'POST', {'username': 'check' + secrets.token_hex(3), 'password': password, 'name': 'Сотрудник благоустройства',
                                                   'role': 'department', 'department_id': 'improvement'})
    report('Администратор создал сотрудника подразделения', status == 201)
    staff_id = created['user']['id']
    status, saved = admin('/api/items/' + item['id'], 'PATCH', {'assignee_id': staff_id})
    report('Назначение исполнителя → «Передано»', status == 200 and saved['item']['status'] == 'assigned')
    report('Житель видит «Передано»', track()['status'] == 'assigned')
    staff = Client(base)
    report('Сотрудник вошёл в систему', staff('/api/login', 'POST', {'username': created['user']['username'], 'password': password})[0] == 200)
    visible = staff('/api/bootstrap')[1]['items']
    report('Сотрудник видит только свою сферу', bool(visible) and all('improvement' in i['departments'] for i in visible), f'{len(visible)} записей')
    foreign = next(i for i in admin('/api/bootstrap')[1]['items'] if 'improvement' not in i['departments'])
    report('Чужое обращение сотруднику недоступно', staff('/api/items/' + foreign['id'])[0] == 404)
    report('Сотрудник взял «В работу»', staff('/api/items/' + item['id'], 'PATCH', {'status': 'in_progress'})[0] == 200)
    report('Житель видит «В работе»', track()['status'] == 'in_progress')
    report('Внутренний комментарий сохранён', staff('/api/items/' + item['id'] + '/comments', 'POST', {'text': 'Выезд электрика в 14:00'})[0] == 201)
    report('«Решено» без результата запрещено', staff('/api/items/' + item['id'], 'PATCH', {'status': 'resolved'})[0] == 400)
    answer = 'Заменены 4 светильника, освещение площадки восстановлено.'
    report('Сотрудник: «Решено» с результатом', staff('/api/items/' + item['id'], 'PATCH', {'status': 'resolved', 'resolution_summary': answer})[0] == 200)
    seen = track()
    report('Житель видит «Решено» и ответ', seen['status'] == 'resolved' and seen['public_response'] == answer)
    report('Внутренний комментарий жителю не показан', 'электрика' not in json.dumps(seen, ensure_ascii=False))
    report('Сотрудник не может перекинуть в чужой отдел', staff('/api/items/' + item['id'], 'PATCH', {'department_id': 'utilities'})[0] == 403)
    report('Администратор закрыл обращение', admin('/api/items/' + item['id'], 'PATCH', {'status': 'closed'})[0] == 200)
    report('Житель видит «Закрыто»', track()['status'] == 'closed')
    history = admin('/api/items/' + item['id'] + '/history')[1]['history']
    report('История действий записана', len(history) >= 5, f'{len(history)} событий')
    demo_staff = Client(base)
    report('Демо-сотрудники есть у каждого подразделения (логин = код)', demo_staff('/api/login', 'POST', {'username': 'improvement', 'password': 'demo-2026'})[0] == 200)
    viewer = Client(base); viewer('/api/login', 'POST', {'username': 'viewer', 'password': 'demo-2026'})
    report('Наблюдатель не видит приватное обращение', viewer('/api/items/' + item['id'])[0] == 404)
    report('Наблюдатель не может ничего менять', viewer('/api/items/' + foreign['id'], 'PATCH', {'status': 'assigned'})[0] == 403)
    for fmt in ('csv', 'xlsx', 'docx', 'pdf'):
        request = urllib.request.Request(base + '/api/export?format=' + fmt)
        with admin.opener.open(request, timeout=60) as response:
            report(f'Экспорт {fmt.upper()}', response.status == 200 and len(response.read()) > 500)


def live_server():
    results = ROOT / 'test-results'; results.mkdir(exist_ok=True)
    temp = tempfile.mkdtemp(prefix='qala-check-', dir=results)
    sock = socket.socket(); sock.bind(('127.0.0.1', 0)); port = sock.getsockname()[1]; sock.close()
    env = dict(os.environ, APP_DATA_DIR=temp, PORT=str(port), HOST='127.0.0.1', DEMO_MODE='true', PYTHONDONTWRITEBYTECODE='1')
    for name in ('TELEGRAM_ENABLED', 'ENABLE_LLM_PROVIDER'):
        env.pop(name, None)
    log = open(Path(temp) / 'server.log', 'w', encoding='utf-8')
    process = subprocess.Popen([sys.executable, str(ROOT / 'backend' / 'app.py')], cwd=ROOT, env=env, stdout=log, stderr=log)
    base = f'http://127.0.0.1:{port}'
    try:
        for _ in range(150):
            try:
                if Client(base)('/api/health')[0] == 200: break
            except OSError: pass
            if process.poll() is not None: break
            time.sleep(.1)
        up = process.poll() is None
        report('Сервер запустился', up)
        if up:
            for page in ('/', '/workspace/', '/resident/', '/demo/'):
                with urllib.request.urlopen(base + page, timeout=10) as response:
                    report(f'Страница {page} открывается', response.status == 200)
            lifecycle(base)
    finally:
        process.terminate(); process.wait(timeout=10); log.close()
        if Path(temp).resolve().is_relative_to(results.resolve()):
            shutil.rmtree(temp, ignore_errors=True)


def main():
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8')
    env = dict(os.environ, PYTHONDONTWRITEBYTECODE='1')
    print('\n1. Автотесты сервера')
    run('Python-тесты (сервер, права, приватность, приёмная, бот)', [sys.executable, '-m', 'unittest', 'discover', '-s', 'tests', '-p', 'test_*.py'], env)
    node = shutil.which('node') or str(Path.home() / '.local' / 'node' / 'bin' / 'node')
    print('\n2. Автотесты интерфейса')
    if Path(node).exists() or shutil.which('node'):
        for name in ('test_lifecycle_ui', 'test_i18n', 'test_roles', 'test_workflow', 'test_resident_portal', 'test_admin_residents', 'test_landing', 'test_landing_routes',
                     'test_admin_guides', 'test_profile_ui', 'test_map', 'test_map_controller'):
            run(name, [node, f'tests/{name}.js'])
    else:
        report('Node.js не найден — тесты интерфейса пропущены', False)
    print('\n3. Живой путь обращения на чистом сервере')
    live_server()
    failed = RESULTS.count(False)
    print(f'\nИтог: {len(RESULTS) - failed} из {len(RESULTS)} проверок прошли.' + (' Всё работает.' if not failed else f' Не прошло: {failed}.'))
    sys.exit(1 if failed else 0)


if __name__ == '__main__':
    main()
