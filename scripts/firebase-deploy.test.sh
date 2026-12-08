#!/usr/bin/env bash
# Exercise the real workflow commands without contacting Firebase.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
python3 - "${ROOT_DIR}" <<'PY'
import json
import os
from pathlib import Path
import stat
import subprocess
import sys
import tempfile
import textwrap

root = Path(sys.argv[1])
workflow = (root / '.github/workflows/firebase-hosting.yml').read_text()

def command(name):
    section = workflow.split(f'      - name: {name}\n', 1)[1]
    section = section.split('\n      - ', 1)[0]
    if '        run: |\n' in section:
        return textwrap.dedent(section.split('        run: |\n', 1)[1])
    return section.split('        run: ', 1)[1].strip()

checks = 0

def check(condition, message):
    global checks
    assert condition, message
    checks += 1

def run(script, cwd, env):
    return subprocess.run(['bash', '--noprofile', '--norc', '-e', '-o', 'pipefail', '-c', script], cwd=cwd, env=env, capture_output=True, text=True)

def git(cwd, *args):
    return subprocess.check_output(['git', '-C', str(cwd), *args], stderr=subprocess.DEVNULL, text=True).strip()

with tempfile.TemporaryDirectory(prefix='firebase-deploy-test-') as directory:
    work = Path(directory)
    repo = work / 'repo'
    repo.mkdir()
    git(repo, 'init', '-b', 'main')
    git(repo, 'config', 'user.name', 'Workflow Test')
    git(repo, 'config', 'user.email', 'workflow@example.invalid')
    git(repo, 'commit', '--allow-empty', '-m', 'baseline')
    git(repo, 'remote', 'add', 'origin', str(repo))
    env = dict(os.environ)
    for tag, accepted in [('1.2.3', True), ('0.10.0', True), ('v1.2.3', False), ('01.2.3', False), ('1.2.3-rc.1', False), ('1.2', False)]:
        env['GITHUB_REF_NAME'] = tag
        result = run(command('Validate release tag'), repo, env)
        check((result.returncode == 0) == accepted, f'tag policy: {tag}')
    git(repo, 'checkout', '-b', 'unmerged')
    git(repo, 'commit', '--allow-empty', '-m', 'unmerged work')
    env['GITHUB_REF_NAME'] = '1.2.3'
    check(run(command('Validate release tag'), repo, env).returncode != 0, 'unmerged revision must not deploy')

    tools = work / 'bin'
    tools.mkdir()
    log = work / 'commands.log'
    for name in ('pnpm', 'firebase'):
        stub = tools / name
        stub.write_text('#!/usr/bin/env python3\nimport os,sys\nfrom pathlib import Path\nwith open(os.environ["TEST_COMMAND_LOG"], "a") as log:\n log.write(Path(sys.argv[0]).name + " " + " ".join(sys.argv[1:]) + "\\n")\n')
        stub.chmod(0o755)
    env.update(PATH=str(tools) + os.pathsep + env['PATH'], TEST_COMMAND_LOG=str(log))
    for key in ('VITE_FIREBASE_API_KEY', 'VITE_FIREBASE_AUTH_DOMAIN', 'VITE_FIREBASE_PROJECT_ID', 'VITE_FIREBASE_STORAGE_BUCKET', 'VITE_FIREBASE_MESSAGING_SENDER_ID', 'VITE_FIREBASE_APP_ID', 'VITE_FIREBASE_FIRESTORE_DATABASE_ID'):
        env.pop(key, None)
    check(run(command('Build'), work, env).returncode != 0 and not log.exists(), 'missing Web config must stop before build')
    env.update(VITE_FIREBASE_API_KEY='public-key', VITE_FIREBASE_AUTH_DOMAIN='christmas-secret-mission.firebaseapp.com', VITE_FIREBASE_PROJECT_ID='christmas-secret-mission', VITE_FIREBASE_STORAGE_BUCKET='configured-bucket', VITE_FIREBASE_MESSAGING_SENDER_ID='405895430583', VITE_FIREBASE_APP_ID='configured-app', VITE_FIREBASE_FIRESTORE_DATABASE_ID='xmas-secret-mission')
    check(run(command('Build'), work, env).returncode == 0, 'configured production build')
    check(log.read_text().splitlines() == ['pnpm run build'], 'build uses pnpm')
    log.unlink()
    env['VITE_FIREBASE_PROJECT_ID'] = 'wrong-project'
    check(run(command('Build'), work, env).returncode != 0 and not log.exists(), 'wrong build project must stop')

    credential = work / 'firebase-service-account.json'
    env['GOOGLE_APPLICATION_CREDENTIALS'] = str(credential)
    env.pop('FIREBASE_SERVICE_ACCOUNT', None)
    check(run(command('Deploy Firestore Rules'), work, env).returncode != 0 and not credential.exists() and not log.exists(), 'missing credential must not deploy')
    env['FIREBASE_SERVICE_ACCOUNT'] = 'not-json'
    check(run(command('Deploy Firestore Rules'), work, env).returncode != 0 and not credential.exists() and not log.exists(), 'invalid JSON must not deploy')
    account = dict(type='service_account', project_id='wrong-project', client_email='deploy@example.invalid', private_key='fake-test-key')
    env['FIREBASE_SERVICE_ACCOUNT'] = json.dumps(account)
    check(run(command('Deploy Firestore Rules'), work, env).returncode != 0 and not credential.exists() and not log.exists(), 'wrong credential project must not deploy')
    account['project_id'] = 'christmas-secret-mission'
    env['FIREBASE_SERVICE_ACCOUNT'] = json.dumps(account)
    result = run(command('Deploy Firestore Rules'), work, env)
    check(result.returncode == 0, 'valid deployment credential')
    check(json.loads(credential.read_text()) == account, 'ADC file contains supplied account')
    check(stat.S_IMODE(credential.stat().st_mode) == 0o600, 'credential permissions')
    check(log.read_text().strip() == 'firebase deploy --only firestore:rules --project christmas-secret-mission --non-interactive', 'scope Rules deployment to the configured project')
    check('fake-test-key' not in result.stdout + result.stderr, 'do not print credentials')
    check(run(command('Remove temporary credentials'), work, env).returncode == 0 and not credential.exists(), 'credential cleanup')

print(f'All {checks} Firebase deployment checks passed')
PY
