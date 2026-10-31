"""Create one staff account per department on a running server and print the passwords once.

    .venv/bin/python tools/create_department_accounts.py --url https://pulse.example.kz

The administrator password is asked interactively (or read from ADMIN_PASSWORD);
it is never passed on the command line. The login is the department code
(education, utilities, improvement, ...). Existing logins are left untouched.
Generated passwords are printed only here and stored only as hashes on the server:
hand them to the staff and do not save this output in the repository.
"""
import argparse
import getpass
import http.cookiejar
import json
import os
import secrets
import sys
import urllib.error
import urllib.request


def client(base, origin):
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))

    def call(path, method='GET', data=None):
        request = urllib.request.Request(base + path, None if data is None else json.dumps(data).encode(),
                                         {'Content-Type': 'application/json', 'Origin': origin}, method=method)
        try:
            with opener.open(request, timeout=30) as response:
                return response.status, json.loads(response.read())
        except urllib.error.HTTPError as error:
            return error.code, json.loads(error.read() or b'{}')
    return call


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('--url', default='http://127.0.0.1:8765', help='public address of the server (PUBLIC_ORIGIN)')
    parser.add_argument('--origin', help='PUBLIC_ORIGIN when connecting from the server itself, e.g. --url http://127.0.0.1:8765 --origin https://pulse.example.kz')
    parser.add_argument('--admin', default='admin', help='administrator login')
    args = parser.parse_args()
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8')
    base = args.url.rstrip('/')
    call = client(base, (args.origin or base).rstrip('/'))
    password = os.environ.get('ADMIN_PASSWORD') or getpass.getpass(f'Пароль администратора {args.admin}: ')
    status, data = call('/api/login', 'POST', {'username': args.admin, 'password': password})
    if status != 200:
        sys.exit(f'Вход не выполнен ({status}): {data.get("error", "")}')
    departments = call('/api/bootstrap')[1]['departments']
    taken = {u['username'] for u in call('/api/users')[1]['users']}
    rows = []
    for dep in departments:
        if dep['id'] in taken:
            rows.append((dep['name'], dep['id'], '— уже существует'))
            continue
        new_password = secrets.token_urlsafe(12)
        status, data = call('/api/users', 'POST', {'username': dep['id'], 'password': new_password, 'name': 'Сотрудник · ' + dep['name'],
                                                    'role': 'department', 'department_id': dep['id']})
        rows.append((dep['name'], dep['id'], new_password if status == 201 else f'ошибка {status}: {data.get("error", "")}'))
    width = max(len(name) for name, _, _ in rows)
    print(f'\n{"Подразделение":<{width}}  {"Логин":<12}  Пароль')
    for name, login, value in rows:
        print(f'{name:<{width}}  {login:<12}  {value}')
    print(f'\nВход: {(args.origin or base).rstrip("/")}/workspace/ . Пароли показаны один раз; при утере администратор задаёт новый в «Пользователи → Изменить».')


if __name__ == '__main__':
    main()
