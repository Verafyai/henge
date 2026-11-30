import asyncio, pathlib, sys
from playwright.async_api import async_playwright
here=pathlib.Path(__file__).parent; out=here.parent
names=sys.argv[1:]
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    for f in sorted(here.glob('*.html')):
      if names and f.stem not in names: continue
      mob='mobile' in f.name
      c=await b.new_context(viewport={'width':390,'height':844} if mob else {'width':1440,'height':900})
      pg=await c.new_page(); await pg.goto(f.as_uri(),wait_until='networkidle'); await pg.evaluate('document.fonts.ready'); await pg.wait_for_timeout(400)
      await pg.screenshot(path=str(out/(f.stem+'.png')))
      if 'landing' in f.stem and not mob: await pg.screenshot(path=str(out/(f.stem+'-full.png')),full_page=True)
      await c.close()
    await b.close()
asyncio.run(main())
