/* EqImage mascot "Eqi": an ORIGINAL character drawn in code (no photo, no third-party art).
 * Self-contained SVG: its own <style> carries the expressions, blink, gaze, head turn and hair sway.
 * Expressions are set with  svg.dataset.expr = 'neutral'|'happy'|'surprised'|'shy'|'annoyed'|'sleepy'
 * Gaze / head turn are driven by CSS variables --gx --gy (gaze, -1..1) and --hx --hr (head shift px, tilt deg).
 */
const eyeOpen = (cx, s) => `
  <ellipse cx="${cx}" cy="352" rx="29" ry="33" fill="#fff"/>
  <g clip-path="url(#clip${s < 0 ? 'L' : 'R'})"><g class="gaze">
    <ellipse cx="${cx}" cy="357" rx="21" ry="26" fill="url(#iris)"/>
    <ellipse cx="${cx}" cy="358" rx="10" ry="14" fill="#12102a"/>
    <circle cx="${cx - 8}" cy="346" r="7" fill="#fff"/><circle cx="${cx + 10}" cy="368" r="3.4" fill="#fff" opacity=".9"/>
  </g></g>
  <path d="M ${cx - 31} 344 Q ${cx} 306 ${cx + 31} 344" fill="none" stroke="#1a1433" stroke-width="7" stroke-linecap="round"/>
  <path d="M ${cx + s * 30} 342 l ${s * 11} -7" stroke="#1a1433" stroke-width="5" stroke-linecap="round"/>`;
const eyeWide = (cx, s) => `
  <ellipse cx="${cx}" cy="350" rx="32" ry="38" fill="#fff" stroke="#1a1433" stroke-width="4"/>
  <g clip-path="url(#clipW${s < 0 ? 'L' : 'R'})"><g class="gaze">
    <ellipse cx="${cx}" cy="352" rx="16" ry="21" fill="url(#iris)"/><ellipse cx="${cx}" cy="353" rx="7" ry="10" fill="#12102a"/>
    <circle cx="${cx - 6}" cy="344" r="5.5" fill="#fff"/><circle cx="${cx + 7}" cy="361" r="2.6" fill="#fff" opacity=".9"/>
  </g></g>
  <path d="M ${cx + s * 30} 330 l ${s * 11} -8" stroke="#1a1433" stroke-width="5" stroke-linecap="round"/>`;
const eyeHappy = (cx, s) => `
  <path d="M ${cx - 27} 360 Q ${cx} 320 ${cx + 27} 360" fill="none" stroke="#1a1433" stroke-width="8" stroke-linecap="round"/>
  <path d="M ${cx + s * 26} 357 l ${s * 9} -6" stroke="#1a1433" stroke-width="5" stroke-linecap="round"/>`;
const eyeClosed = (cx, s) => `
  <path d="M ${cx - 27} 346 Q ${cx} 374 ${cx + 27} 346" fill="none" stroke="#1a1433" stroke-width="7" stroke-linecap="round"/>
  <path d="M ${cx + s * 26} 350 l ${s * 9} 6" stroke="#1a1433" stroke-width="4.5" stroke-linecap="round"/>`;
const lidHalf = (cx) => `
  <path d="M ${cx - 34} 318 L ${cx + 34} 318 L ${cx + 34} 347 Q ${cx} 337 ${cx - 34} 347 Z" fill="#f8d9c3"/>
  <path d="M ${cx - 31} 347 Q ${cx} 337 ${cx + 31} 347" fill="none" stroke="#1a1433" stroke-width="7" stroke-linecap="round"/>`;
const lidAngry = (cx, s) => `
  <path d="M ${cx + s * 34} 316 L ${cx - s * 34} 316 L ${cx - s * 34} 358 L ${cx + s * 34} 338 Z" fill="#f8d9c3"/>
  <path d="M ${cx + s * 33} 338 L ${cx - s * 33} 357" fill="none" stroke="#1a1433" stroke-width="7" stroke-linecap="round"/>`;
const brow = (cx, s, kind) => ({
  n: `M ${cx - 30} 304 Q ${cx} 290 ${cx + 30} 302`,
  up: `M ${cx - 30} 286 Q ${cx} 270 ${cx + 30} 284`,
  ang: `M ${cx + s * 32} 290 L ${cx - s * 32} 318`,
  shy: `M ${cx + s * 30} 310 Q ${cx} 302 ${cx - s * 30} 290`,
}[kind]);
const browPath = (kind) => [301, 407].map((cx, i) => `<path d="${brow(cx, i ? 1 : -1, kind)}" fill="none" stroke="#2a2347" stroke-width="${kind === 'ang' ? 8 : 6}" stroke-linecap="round"/>`).join('');

export const CHARACTER_SVG = `
<svg class="eqc" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 708 1069" preserveAspectRatio="xMidYMax meet" data-expr="neutral">
<style>
.eqc{--gx:0;--gy:0;--hx:0;--hr:0;--gox:0;--goy:0;--blush:.3;overflow:visible}
.eqc *{transition:opacity .14s}
.eqc .eye-open,.eqc .eye-wide,.eqc .eye-happy,.eqc .eye-closed,.eqc .lid-half,.eqc .lid-angry,.eqc .brow-n,.eqc .brow-up,.eqc .brow-ang,.eqc .brow-shy,
.eqc .m-n,.eqc .m-happy,.eqc .m-o,.eqc .m-shy,.eqc .m-flat,.eqc .m-sleep,.eqc .vein{opacity:0}
.eqc[data-expr="neutral"] :is(.eye-open,.brow-n,.m-n){opacity:1}
.eqc[data-expr="happy"] :is(.eye-happy,.brow-n,.m-happy){opacity:1}
.eqc[data-expr="happy"]{--blush:.5}
.eqc[data-expr="surprised"] :is(.eye-wide,.brow-up,.m-o){opacity:1}
.eqc[data-expr="shy"] :is(.eye-open,.lid-half,.brow-shy,.m-shy){opacity:1}
.eqc[data-expr="shy"]{--gox:-1.2;--goy:1;--blush:.9}
.eqc[data-expr="annoyed"] :is(.eye-open,.lid-angry,.brow-ang,.m-flat,.vein){opacity:1}
.eqc[data-expr="annoyed"]{--gox:.4;--goy:.2;--blush:.1}
.eqc[data-expr="sleepy"] :is(.eye-closed,.brow-n,.m-sleep){opacity:1}
.eqc .gaze{transform:translate(calc((var(--gx) + var(--gox)) * 6px),calc((var(--gy) + var(--goy)) * 4px));transition:transform .12s}
.eqc .head{transform:translate(calc(var(--hx) * 1px),0) rotate(calc(var(--hr) * 1deg));transform-origin:354px 480px}
.eqc .blush{opacity:var(--blush)}
.eqc .blink{animation:eqc-blink 5.2s infinite;transform-box:fill-box;transform-origin:50% 55%}
@keyframes eqc-blink{0%,93%,100%{transform:scaleY(1)}95.5%{transform:scaleY(.07)}}
.eqc .hair-back{animation:eqc-sway 7s ease-in-out infinite alternate;transform-origin:354px 130px}
.eqc .hair-front{animation:eqc-sway2 5.5s ease-in-out infinite alternate;transform-origin:354px 150px}
@keyframes eqc-sway{from{transform:rotate(-1.1deg)}to{transform:rotate(1.3deg)}}
@keyframes eqc-sway2{from{transform:rotate(.5deg)}to{transform:rotate(-.6deg)}}
.eqc.still *{animation:none!important}
@media (prefers-reduced-motion:reduce){.eqc *{animation:none!important}}
</style>
<defs>
  <radialGradient id="iris" cx=".5" cy=".35" r=".75"><stop offset="0" stop-color="#8ff3e6"/><stop offset=".55" stop-color="#2bb0bf"/><stop offset="1" stop-color="#14547a"/></radialGradient>
  <linearGradient id="hairG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a49b8"/><stop offset=".5" stop-color="#352b78"/><stop offset="1" stop-color="#1f1850"/></linearGradient>
  <linearGradient id="hoodG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbf6ee"/><stop offset="1" stop-color="#e3d9ca"/></linearGradient>
  <linearGradient id="skinG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fadcc7"/><stop offset="1" stop-color="#f3c7ac"/></linearGradient>
  <clipPath id="clipL"><ellipse cx="301" cy="352" rx="29" ry="33"/></clipPath><clipPath id="clipR"><ellipse cx="407" cy="352" rx="29" ry="33"/></clipPath>
  <clipPath id="clipWL"><ellipse cx="301" cy="350" rx="32" ry="38"/></clipPath><clipPath id="clipWR"><ellipse cx="407" cy="350" rx="32" ry="38"/></clipPath>
  <filter id="soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="7"/></filter>
</defs>

<!-- back hair -->
<g class="hair-back">
  <path d="M354 112 C190 112 138 250 148 420 C153 520 118 600 140 706 C176 752 236 716 252 640 L456 640 C472 716 532 752 568 706 C590 600 555 520 560 420 C570 250 518 112 354 112 Z" fill="url(#hairG)"/>
  <path d="M170 560 C176 620 160 670 168 710 M538 560 C532 620 548 670 540 710" stroke="#6b5ad0" stroke-width="5" fill="none" stroke-linecap="round" opacity=".5"/>
</g>

<!-- body: hoodie, headphones, neck -->
<g class="body">
  <path d="M52 1069 L66 800 Q78 690 200 632 Q292 590 322 560 L386 560 Q416 590 508 632 Q630 690 642 800 L656 1069 Z" fill="url(#hoodG)"/>
  <path d="M322 540 L322 580 Q354 612 386 580 L386 540 Z" fill="#efc3a6"/>
  <path d="M296 552 Q354 618 412 552 L428 590 Q354 664 280 590 Z" fill="#e8dece"/>
  <path d="M322 570 Q354 600 386 570 L386 520 L322 520 Z" fill="#efc3a6" opacity=".0"/>
  <path d="M334 640 L330 760 M374 640 L378 760" stroke="#cfc3b0" stroke-width="7" stroke-linecap="round"/>
  <circle cx="330" cy="764" r="7" fill="#cfc3b0"/><circle cx="378" cy="764" r="7" fill="#cfc3b0"/>
  <path d="M120 930 q34 -64 68 0 t68 0 t68 0 t68 0 t68 0 t68 0" fill="none" stroke="#e5383b" stroke-width="9" stroke-linecap="round" opacity=".92"/>
  <path d="M262 566 Q354 722 446 566" fill="none" stroke="#1d2030" stroke-width="15" stroke-linecap="round"/>
  <rect x="226" y="584" width="44" height="78" rx="20" fill="#1d2030"/><rect x="438" y="584" width="44" height="78" rx="20" fill="#1d2030"/>
  <rect x="236" y="598" width="14" height="50" rx="7" fill="#e5383b"/><rect x="458" y="598" width="14" height="50" rx="7" fill="#e5383b"/>
  <path d="M66 800 Q120 770 200 810 M642 800 Q588 770 508 810" fill="none" stroke="#d6cbb9" stroke-width="5" opacity=".7"/>
</g>

<g class="head">
  <!-- ears -->
  <ellipse cx="228" cy="352" rx="14" ry="22" fill="#f3c7ac"/><ellipse cx="480" cy="352" rx="14" ry="22" fill="#f3c7ac"/>
  <!-- face -->
  <path d="M229 330 C229 235 285 188 354 188 C423 188 479 235 479 330 C479 400 450 462 354 480 C258 462 229 400 229 330 Z" fill="url(#skinG)"/>
  <path d="M262 440 Q354 500 446 440 Q420 478 354 482 Q288 478 262 440 Z" fill="#eab99b" opacity=".35"/>
  <!-- blush -->
  <g class="blush" filter="url(#soft)"><ellipse cx="268" cy="402" rx="30" ry="14" fill="#ff7a90"/><ellipse cx="440" cy="402" rx="30" ry="14" fill="#ff7a90"/></g>
  <!-- eyes -->
  <g class="eye-open blink">${eyeOpen(301, -1)}${eyeOpen(407, 1)}</g>
  <g class="eye-wide">${eyeWide(301, -1)}${eyeWide(407, 1)}</g>
  <g class="eye-happy">${eyeHappy(301, -1)}${eyeHappy(407, 1)}</g>
  <g class="eye-closed">${eyeClosed(301, -1)}${eyeClosed(407, 1)}</g>
  <g class="lid-half">${lidHalf(301)}${lidHalf(407)}</g>
  <g class="lid-angry">${lidAngry(301, -1)}${lidAngry(407, 1)}</g>
  <!-- nose + mouths -->
  <path d="M351 394 q3 6 6 0" fill="none" stroke="#d49a82" stroke-width="3" stroke-linecap="round"/>
  <path class="m-n" d="M334 428 Q354 442 374 428" fill="none" stroke="#b4574f" stroke-width="5" stroke-linecap="round"/>
  <g class="m-happy"><path d="M326 418 Q354 468 382 418 Q354 428 326 418 Z" fill="#c0504d" stroke="#b4574f" stroke-width="4" stroke-linejoin="round"/><path d="M340 440 Q354 430 368 440 Q354 454 340 440 Z" fill="#ff8f9b"/></g>
  <ellipse class="m-o" cx="354" cy="436" rx="11" ry="15" fill="#8d3a45"/>
  <path class="m-shy" d="M334 434 q5 -8 10 0 t10 0 t10 0 t10 0" fill="none" stroke="#b4574f" stroke-width="4.5" stroke-linecap="round"/>
  <path class="m-flat" d="M336 440 Q354 428 372 440" fill="none" stroke="#b4574f" stroke-width="5" stroke-linecap="round"/>
  <ellipse class="m-sleep" cx="354" cy="436" rx="7" ry="6" fill="#b4574f"/>
  <!-- front hair -->
  <g class="hair-front">
    <path d="M226 342 C206 214 278 138 356 138 C440 138 504 212 482 342 C470 290 452 254 422 234 C398 266 350 272 312 248 C292 270 268 300 262 342 C250 320 238 322 226 342 Z" fill="url(#hairG)"/>
    <path d="M226 342 C205 424 214 524 188 604 C230 562 264 470 262 342 Z" fill="url(#hairG)"/>
    <path d="M482 342 C503 424 494 524 520 604 C478 562 446 470 446 342 Z" fill="url(#hairG)"/>
    <path d="M300 160 C340 150 392 156 430 190" fill="none" stroke="#8a79e8" stroke-width="7" stroke-linecap="round" opacity=".5"/>
  </g>
  <!-- brows -->
  <g class="brow-n">${browPath('n')}</g><g class="brow-up">${browPath('up')}</g><g class="brow-ang">${browPath('ang')}</g><g class="brow-shy">${browPath('shy')}</g>
  <!-- wave hair clip + anger mark -->
  <path d="M424 208 q12 -24 24 0 t24 0" fill="none" stroke="#e5383b" stroke-width="9" stroke-linecap="round"/>
  <g class="vein" stroke="#e5383b" stroke-width="5" stroke-linecap="round" fill="none"><path d="M446 262 q10 0 10 -10 M470 262 q-10 0 -10 -10 M446 276 q10 0 10 10 M470 276 q-10 0 -10 10"/></g>
</g>
</svg>`;
