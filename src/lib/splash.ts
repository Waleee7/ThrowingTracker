// Launch splash gating. This runs as a plain inline <script> in <head>, before
// first paint and long before React, so it has to be a self-contained ES5 string.
//
// The splash is visible by default (it is in the server HTML, so the app can't
// flash first) and CSS alone removes it — see `.launch` in globals.css. This
// script only *suppresses* it (seen this session / not an app route) and wires
// tap-to-skip. If it never runs, or storage throws, nobody gets stuck.
import { APP_ROUTES } from './routes';

export const SPLASH_SEEN_KEY = 'ttSplashSeen';
/** Must match the `tt-splash-out` duration in globals.css. */
export const SPLASH_MS = 1450;
const SKIP_MS = 200;

export const SPLASH_SCRIPT = `(function(){
var h=document.documentElement;
function done(){h.classList.add('no-splash')}
try{
if(${JSON.stringify(APP_ROUTES)}.indexOf(location.pathname)<0||sessionStorage.getItem('${SPLASH_SEEN_KEY}')){done();return}
sessionStorage.setItem('${SPLASH_SEEN_KEY}','1')
}catch(e){done();return}
var skipped=false;
function skip(){if(skipped||h.classList.contains('no-splash'))return;skipped=true;h.classList.add('splash-skip');setTimeout(done,${SKIP_MS})}
document.addEventListener('click',function(e){if(e.target&&e.target.closest&&e.target.closest('.launch'))skip()},true);
document.addEventListener('keydown',function(e){if(e.key==='Escape'||e.key==='Enter'||e.key===' ')skip()});
setTimeout(done,${SPLASH_MS + 100})
})();`;
