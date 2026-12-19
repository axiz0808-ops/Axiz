"""Genera HTML de un solo archivo (CSS y JS incrustados) en la carpeta indicada. Uso: python3 scripts/empaquetar.py ../out"""
import re, sys, os
out = sys.argv[1] if len(sys.argv) > 1 else 'dist'
os.makedirs(out, exist_ok=True)
R = lambda p: open(p, encoding='utf-8').read()
def js(*files):
    parts = []
    for f in files:
        s = R(f)
        s = re.sub(r"^import[^;]*?from\s+'[^']*';\s*$", '', s, flags=re.M | re.S) if f != 'js/nucleo.js' else s
        if f == 'js/nucleo.js':
            s = re.sub(r"^import \{ CONFIG \} from './config.js';\n", '', s, flags=re.M)
            s = s.replace("export { CONFIG };\n", '')
        s = re.sub(r'^export (const|function|async function)', r'\1', s, flags=re.M)
        parts.append(s)
    return '\n'.join(parts)
cfg = re.sub(r'^export ', '', R('js/config.js'), flags=re.M)
sb = "import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';\n"
def build(html, css, scripts):
    h = R(html)
    for c in css:
        h = h.replace(f'<link rel="stylesheet" href="{c}">', f'<style>{R(c)}</style>')
    body = sb + cfg + '\n' + js(*scripts)
    body = body.replace(sb.strip(), '', 1) if False else body
    h = re.sub(r'<script type="module" src="[^"]+"></script>', lambda m: '<script type="module">\n' + body.replace('</script', '<\\/script') + '\n</script>', h)
    return h
def nuc():
    s = R('js/nucleo.js')
    return s
# nucleo trae su propio import de supabase; evitamos duplicarlo
def js2(*files):
    t = js(*files)
    return t
for name, css, sc in [('index.html', ['css/axiz.css'], ['js/nucleo.js', 'js/temporadas.js', 'js/tienda.js']),
                      ('admin.html', ['css/axiz.css', 'css/admin.css'], ['js/nucleo.js', 'js/temporadas.js', 'js/admin.js']),
                      ('diagnostico.html', ['css/axiz.css', 'css/admin.css'], ['js/nucleo.js', 'js/diagnostico.js'])]:
    h = R(name)
    for c in css: h = h.replace(f'<link rel="stylesheet" href="{c}">', lambda m: '', 1) if False else h.replace(f'<link rel="stylesheet" href="{c}">', '<style>' + R(c) + '</style>')
    code = js(*sc)
    code = code.replace("import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';", sb.strip())
    # config.js inline antes del codigo (sin su export)
    code = cfg + '\n' + code
    # un unico import de supabase al principio
    code = code.replace(sb.strip(), '', 1) if code.count(sb.strip()) > 1 else code
    if sb.strip() not in code: code = sb + code
    h = re.sub(r'<script type="module" src="[^"]+"></script>', lambda m: '<script type="module">\n' + code.replace('</script', '<\\/script') + '\n</script>', h)
    open(os.path.join(out, name), 'w', encoding='utf-8').write(h)
    print(name, len(h) // 1024, 'KB')
