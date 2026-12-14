"""Проверка переводов демо-вакансий: python tool/validate_demo.py"""
import json, re, glob, os, collections
from pathlib import Path

HERE = Path(__file__).resolve().parent
src = {r['job_id']: r for r in json.loads((HERE / 'demo_source.json').read_text(encoding='utf-8'))}
F = ['title', 'description', 'requirements', 'benefits', 'company_profile']
KK = re.compile('[әғқңөұүһіӘҒҚҢӨҰҮҺІ]')
RU_ONLY = re.compile('[ёъщЁЪЩ]')
OPTIONAL = {'location'}  # город переведён только у вакансий для показа на защите
PH = re.compile(r'#[A-Z_]+_?[A-Z]*#')

files = sorted(glob.glob(str(HERE / 'demo_translations' / '*.json')))
ids = [int(os.path.basename(f).replace('.json', '')) for f in files]
print('файлов:', len(files))
print('без файла:', sorted(set(src) - set(ids)))
problems = collections.defaultdict(list)
for f in files:
    d = json.loads(Path(f).read_text(encoding='utf-8'))
    jid = d['job_id']
    s = src.get(jid)
    if s is None:
        problems[jid].append('нет в исходнике'); continue
    if d.get('kind') != s['kind']: problems[jid].append('kind не совпадает')
    expected = {k for k in F if s[k]}
    got = set(d['fields'])
    if expected - got: problems[jid].append(f'нет полей {sorted(expected - got)}')
    if got - expected - OPTIONAL: problems[jid].append(f'лишние поля {sorted(got - expected - OPTIONAL)}')
    for k, v in d['fields'].items():
        if k not in OPTIONAL and v['en'] != s[k]: problems[jid].append(f'en != оригинал в {k}')
        for lang in ('ru', 'kk'):
            if not v.get(lang, '').strip(): problems[jid].append(f'пусто {lang}.{k}')
        orig = v['en'] if k in OPTIONAL else s[k]
        ph_src = sorted(PH.findall(orig))
        for lang in ('ru', 'kk'):
            if sorted(PH.findall(v.get(lang, ''))) != ph_src: problems[jid].append(f'плейсхолдеры {lang}.{k}')
        if len(orig) > 150 and not KK.search(v.get('kk', '')): problems[jid].append(f'в kk нет казахских букв: {k}')
        if KK.search(v.get('ru', '')): problems[jid].append(f'в ru казахские буквы: {k}')
        if RU_ONLY.search(v.get('kk', '')): problems[jid].append(f'в kk русские буквы ёъщ: {k}')
        if len(orig) > 100:
            ratio = len(v.get('ru', '')) / len(orig)
            if not 0.4 < ratio < 2.2: problems[jid].append(f'длина ru {ratio:.2f} в {k}')
print('вакансий с замечаниями:', len(problems))
for jid, p in sorted(problems.items()):
    print(jid, '; '.join(p))
