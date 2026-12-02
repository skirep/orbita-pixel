"""Check the real game and all baked cells using Chromium.

Requires Playwright; set CHROMIUM_PATH for a separately installed Chromium.
"""
import functools
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
import threading

from playwright.sync_api import sync_playwright


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def test(page, url):
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(url + "/?character=bruna", wait_until="domcontentloaded")
    page.wait_for_function("Bruna.ready()")
    page.evaluate("""() => {
        window.drawn = [];
        const draw = BrunaBaked.draw;
        BrunaBaked.draw = (...args) => {
            const success = draw(...args);
            window.drawn.push([args[1],args[2],args[3],success]);
            return success;
        };
    }""")
    page.keyboard.down("Shift")
    page.keyboard.down("w")
    page.wait_for_function("drawn.some(x => x[0]==='run' && x[3])")
    page.keyboard.up("w")
    page.keyboard.up("Shift")
    page.locator("#warriorCombo").select_option("combo-01")
    page.keyboard.press("f")
    page.wait_for_function("drawn.some(x => x[0]==='combo-01' && x[3])")
    page.wait_for_function("!Bruna.attacking")
    page.locator("#warriorCombo").select_option("combo-02")
    page.keyboard.press("f")
    page.wait_for_function("Bruna.attacking")
    assert page.evaluate("!drawn.some(x => x[0]==='combo-02')")

    compared = page.evaluate("""async () => {
        const make = () => {
            const c = document.createElement('canvas');
            c.width = c.height = 512;
            return c.getContext('2d',{willReadFrequently:true});
        };
        const before = make(), after = make();
        const get = c => c.getImageData(0,0,512,512).data;
        let compared = 0;
        for (const [clip,sheets] of Object.entries(brunaBakedFrames)) {
            for (let d=0; d<sheets.length; d++) {
                const {file,frames} = sheets[d];
                const image = new Image();
                image.src = './characters/bruna-baked/'+file+'?v=1';
                await image.decode();
                for (let i=0; i<frames.length; i++) {
                    before.clearRect(0,0,512,512);
                    after.clearRect(0,0,512,512);
                    const [x,y,w,h,dx,dy] = frames[i];
                    Bruna.draw(before,clip,i,d*45,256,445,1);
                    after.drawImage(image,x,y,w,h,256+dx,445+dy,w,h);
                    const a=get(before), b=get(after);
                    for (let k=3; k<a.length; k+=4) {
                        if (a[k]!==b[k] || (a[k]===255 &&
                            (a[k-1]!==b[k-1] || a[k-2]!==b[k-2] || a[k-3]!==b[k-3]))) {
                            throw Error([clip,d,i,k,a[k],b[k]].join(' '));
                        }
                    }
                    compared++;
                }
            }
        }
        return compared;
    }""")
    assert compared == 768, compared
    assert not errors, errors
    print(f"PASS: in-game run, combo 01 and legacy combo 02; {compared} frame silhouettes and opaque colors match.")


def main():
    directory = Path(__file__).resolve().parents[1]
    with ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(QuietHandler, directory=directory)) as server:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as pw:
                browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"), args=["--no-sandbox"])
                try:
                    test(browser.new_page(), f"http://127.0.0.1:{server.server_port}")
                finally:
                    browser.close()
        finally:
            server.shutdown()


if __name__ == "__main__":
    main()
