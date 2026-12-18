"""QA: load each page headless, fail on console errors, page errors or HTTP >= 400; save screenshots.
Usage: browser_check.py <base_url> <out_dir>"""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

base, out = sys.argv[1].rstrip('/'), Path(sys.argv[2]); out.mkdir(parents=True, exist_ok=True)
pages = ['index.html', 'calculator.html', 'calculator.html?c=hazira&v=p12', 'calculator.html?c=jamnagar&v=ef150&opp_charge=0',
         'calculator.html?c=andaman&v=f100&charge_both=0&hull_ops=0', 'methods.html']
bad = 0
with sync_playwright() as p:
    import glob, os
    exe = os.environ.get('CHROME') or (glob.glob(os.path.expanduser('~/.cache/ms-playwright/chromium_headless_shell-*/*/chrome-headless-shell')) or [None])[0]
    b = p.chromium.launch(executable_path=exe)
    for w, tag in ((1440, 'desk'), (390, 'mob')):
        pg = b.new_page(viewport={'width': w, 'height': 900})
        errs = []
        pg.on('console', lambda m: errs.append(f'console {m.type}: {m.text}') if m.type in ('error', 'warning') else None)
        pg.on('pageerror', lambda e: errs.append(f'pageerror: {e}'))
        pg.on('response', lambda r: errs.append(f'http {r.status} {r.url}') if r.status >= 400 else None)
        for u in pages:
            errs.clear()
            pg.goto(f'{base}/{u}', wait_until='networkidle'); pg.wait_for_timeout(600)
            name = u.replace('.html', '').replace('?', '_').replace('&', '_').replace('=', '-')
            pg.screenshot(path=str(out / f'{tag}_{name}.png'), full_page=True)
            svgs = pg.locator('svg').count()
            print(f'{tag} {u:60s} svgs={svgs:3d} errors={len(errs)}')
            for e in errs: print('   ', e)
            bad += len(errs)
        if w == 1440:  # interact: move a slider and switch corridor
            pg.goto(f'{base}/calculator.html', wait_until='networkidle')
            pg.select_option('#c', 'nmia'); pg.fill('#p-headway_min', '15'); pg.dispatch_event('#p-headway_min', 'input')
            pg.wait_for_timeout(300); print('   interact url:', pg.url.split('?')[1][:120], 'kpi0:', pg.locator('.kpi b').first.inner_text())
    b.close()
print('TOTAL ERRORS', bad); sys.exit(1 if bad else 0)
