#!/usr/bin/env python3
"""정적 검사 — esprima(ES2017) 파싱, HTML id 정합성, CSS 균형, 비밀키 스캔."""
import re
import sys
import json
import esprima

ROOT = __import__('os').path.dirname(__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
fail = 0


def read(name):
    with open(__import__('os').path.join(ROOT, name), encoding='utf-8') as f:
        return f.read()


def ok(msg):
    print('OK   ' + msg)


def bad(msg):
    global fail
    fail += 1
    print('FAIL ' + msg)


js_files = ['app.js', 'sw.js']
for name in js_files:
    src = read(name)
    try:
        esprima.parseScript(src, {'tolerant': False})
        ok('%s esprima(ES2017) 파싱' % name)
    except Exception as e:  # noqa: BLE001
        bad('%s esprima 파싱: %s' % (name, e))

html = read('index.html')
js = read('app.js')

ids = re.findall(r'\bid="([^"]+)"', html)
dup = sorted({i for i in ids if ids.count(i) > 1})
if dup:
    bad('HTML id 중복: %s' % ', '.join(dup))
else:
    ok('HTML id %d개 중복 없음' % len(ids))

refs = set(re.findall(r"\$\('#([A-Za-z0-9_\-]+)'\)", js))
refs |= set(re.findall(r"getElementById\('([A-Za-z0-9_\-]+)'\)", js))
missing = sorted(refs - set(ids))
if missing:
    bad('app.js가 참조하지만 HTML에 없는 id: %s' % ', '.join(missing))
else:
    ok('app.js 참조 id %d개 모두 HTML에 존재' % len(refs))

# 태그 균형 (주석·script/style 내부 제외한 단순 검사)
void = {'br', 'img', 'input', 'meta', 'link', 'hr', 'source', 'area', 'base', 'col', 'embed', 'param', 'track', 'wbr'}
body = re.sub(r'<!--.*?-->', '', html, flags=re.S)
body = re.sub(r'<script.*?</script>', '', body, flags=re.S)
body = re.sub(r'<style.*?</style>', '', body, flags=re.S)
stack = []
tag_err = []
for m in re.finditer(r'<(/?)([a-zA-Z][a-zA-Z0-9]*)([^>]*)>', body):
    closing, tag, rest = m.group(1), m.group(2).lower(), m.group(3)
    if tag in void or rest.rstrip().endswith('/'):
        continue
    if not closing:
        stack.append(tag)
    else:
        if not stack:
            tag_err.append('추가 닫힘 </%s>' % tag)
        elif stack[-1] != tag:
            tag_err.append('</%s> != <%s>' % (tag, stack[-1]))
            if tag in stack:
                while stack and stack.pop() != tag:
                    pass
        else:
            stack.pop()
if tag_err or stack:
    bad('HTML 태그 균형: %s %s' % ('; '.join(tag_err[:5]), '미닫힘 ' + ','.join(stack) if stack else ''))
else:
    ok('HTML 태그 균형 정상')

css = read('styles.css')
if css.count('{') != css.count('}'):
    bad('CSS 중괄호 불균형 %d/%d' % (css.count('{'), css.count('}')))
else:
    ok('CSS 중괄호 균형 %d/%d' % (css.count('{'), css.count('}')))

rules = re.findall(r'([^{}]+)\{([^{}]*)\}', css)
decl_err = []
for sel, block in rules:
    for decl in [d.strip() for d in block.split(';') if d.strip()]:
        if ':' not in decl:
            decl_err.append('%s → %s' % (sel.strip()[:30], decl[:40]))
if decl_err:
    bad('CSS 선언 형식 오류: %s' % '; '.join(decl_err[:5]))
else:
    ok('CSS 규칙 %d개 · 선언 형식 오류 0' % len(rules))

secret = re.compile(r'(sk-[A-Za-z0-9_\-]{16,}|AIza[0-9A-Za-z_\-]{30,}|ghp_[A-Za-z0-9]{30,})')
found = []
for name in ['index.html', 'app.js', 'sw.js', 'styles.css', 'README.md', 'manifest.webmanifest']:
    if secret.search(read(name)):
        found.append(name)
if found:
    bad('비밀키 패턴 발견: %s' % ', '.join(found))
else:
    ok('저장소 내 비밀키 패턴 0건')

try:
    json.loads(read('manifest.webmanifest'))
    ok('manifest JSON 정상')
except Exception as e:  # noqa: BLE001
    bad('manifest JSON: %s' % e)

# 버전 일치
ver_app = re.search(r"const VERSION = '([^']+)'", js).group(1)
ver_sw = re.search(r"const CACHE = 'mld-shell-v([^']+)'", read('sw.js')).group(1)
ver_html = set(re.findall(r'\?v=([0-9.]+)', html))
ver_sw_shell = set(re.findall(r"\?v=([0-9.]+)", read('sw.js')))
if ver_app == ver_sw and ver_html == {ver_app} and ver_sw_shell == {ver_app}:
    ok('버전 일치: %s (app.js·sw.js·index.html)' % ver_app)
else:
    bad('버전 불일치: app=%s sw=%s html=%s swSHELL=%s' % (ver_app, ver_sw, sorted(ver_html), sorted(ver_sw_shell)))

# Gemini 모델 기본값
default = re.search(r'geminiModel: ([^,\n]+)', js).group(1).strip()
if default == 'GEMINI_PREFERRED':
    ok('Gemini 기본 모델 = GEMINI_PREFERRED 상수')
else:
    bad('Gemini 기본 모델 = %s' % default)

sys.exit(1 if fail else 0)
