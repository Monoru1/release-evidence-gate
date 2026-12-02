"""Browser smoke test of the explicitly synthetic lab; it is not Jira Cloud."""
import functools
import http.server
from pathlib import Path
import shutil
import threading
from playwright.sync_api import sync_playwright, expect
root=Path(__file__).resolve().parents[1]
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),
       functools.partial(http.server.SimpleHTTPRequestHandler,directory=root))
threading.Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/demo/'
chrome=Path('/tmp/chromium')
binary=str(chrome) if chrome.is_file() else shutil.which('chromium')
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=binary,headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
    for width,height in [(1320,900),(390,844)]:
        page=browser.new_page(viewport={'width':width,'height':height})
        errors=[]
        page.on('pageerror',lambda error: errors.append(str(error)))
        page.goto(url)
        expect(page.get_by_text('Offline demonstration.')).to_be_visible()
        expect(page.locator('.banner strong')).to_have_text('Release blocked')
        expect(page.get_by_text('DEMO-24 · Remove unresolved dependency · In progress')).to_be_visible()
        if width>500:
            page.locator('summary').nth(2).click()
            page.screenshot(path=root/'screenshots/01-blocked.png',full_page=True)
        page.get_by_role('button',name='Stale evidence').click()
        expect(page.locator('.banner strong')).to_have_text('Evidence incomplete')
        expect(page.get_by_text('DEMO-22 · Stale')).to_be_visible()
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        if width<500:
            page.get_by_text('DEMO-22 · Stale').click()
            page.screenshot(path=root/'screenshots/02-stale-mobile.png',full_page=True)
        page.get_by_role('button',name='Ready for review').click()
        expect(page.locator('.banner strong')).to_have_text('Evidence ready for review')
        assert page.locator('.pill.passes').count()==3
        assert not errors,errors
        if width>500:
            page.locator('summary').first.click()
            page.screenshot(path=root/'screenshots/03-ready.png',full_page=True)
        page.close()
    browser.close()
server.shutdown()
print('Synthetic lab passed in desktop and mobile: blocked/stale/ready, evidence details and no overflow.')
