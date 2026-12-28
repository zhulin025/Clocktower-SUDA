#if (DEBUG && targetEnvironment(simulator)) || CLOCK_QA
import WebKit

// Simulator Debug or explicit QA build only. Exercise the same lobby controls as a player.
@MainActor func runSmokeTest(_ web: WKWebView) {
    let args = ProcessInfo.processInfo.arguments
    guard let idx = args.firstIndex(of:"--smoke"), idx+1 < args.count else { return }
    let name = args[idx+1]
    var steps = ""
    if ["control","survival","explore"].contains(name) {
        steps = "click('modes');document.querySelector('[data-a=choose][data-v=\(name)]').click();click('applyMode');click('quick');"
    } else if name == "rooms" { steps = "click('rooms');" }
    else if name == "public" { steps = "click('public');" }
    else if name == "public-create" {
        steps = """
        click('public');click('create');click('submitCreate');
        const checkRoom=setInterval(()=>{
          const code=document.querySelector('.roomCode')?.textContent;
          if(code){clearInterval(checkRoom);window.webkit.messageHandlers.clock.postMessage({op:'report',phase:'qaRoom',detail:code})}
        },300);
        setTimeout(()=>clearInterval(checkRoom),20000);
        """
    }
    else if name.range(of:"^public-[A-F0-9]{6}$",options:.regularExpression) != nil {
        steps = "click('public');let code=document.querySelector('#code');code.value='\(name.suffix(6))';code.dispatchEvent(new Event('input'));click('join');"
    }
    else if name.range(of:"^[A-F0-9]{6}$",options:.regularExpression) != nil {
        steps = "click('rooms');let code=document.querySelector('#code');code.value='\(name)';code.dispatchEvent(new Event('input'));click('join');"
    } else { return }
    if args.contains("--fail-once") {
        steps = """
        const gl=document.getElementById('gl');
        Object.defineProperty(gl,'getContext',{configurable:true,get(){
          delete gl.getContext;
          throw Error('QA simulated renderer failure');
        }});
        const retry=setInterval(()=>{
          const b=document.querySelector('[data-a=retryPlay]');
          if(b){clearInterval(retry);b.click()}
        },500);
        """ + "\n" + steps
    }
    if args.contains("--no-local-http") {
        steps = """
        const originalFetch=window.fetch;
        window.fetch=function(url,...args){
          if(!/^(blob:|data:)/.test(url?.url||String(url)))throw new TypeError('Load failed');
          return originalFetch.call(this,url,...args);
        };
        """ + "\n" + steps
    }
    web.evaluateJavaScript("""
        setTimeout(()=>{
          const click=a=>document.querySelector('[data-a='+a+']').click();
          \(steps)
        },500)
        """)
}
#endif
