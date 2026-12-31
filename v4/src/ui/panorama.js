// Vue de la vallée à l'aube, en six plans de gravure.
export function panorama(){
 const pins = (n,dec,step,y,couleur) => Array.from({length:n}, (_,i)=>{
   const x = dec+i*step, taille = (0.32 + (i*37%17)/12)*Math.min(1,step/26);
   return '<use href="#pin" fill="'+couleur+'" transform="translate('+x+' '+(y+18*Math.sin(i/4))+') scale('+taille+')"/>';
 }).join('');
 const maisons = Array.from({length:44},(_,i)=>{
   const x = 138+(i*47)%285, y = 486 + (i*71)%57 - 44*Math.sin((x-138)/285*Math.PI);
   return '<use href="#maison" transform="translate('+x+' '+y+') scale('+(0.5+(i%5)*0.11)+')"/>';
 }).join('');
 return `<svg id="panorama" viewBox="0 0 900 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
 <defs>
 <linearGradient id="ciel" x2="0%" y2="100%"><stop stop-color="#142d43"/><stop offset=".27" stop-color="#477489"/><stop offset=".49" stop-color="#eaa878"/><stop offset=".66" stop-color="#ffe4a0"/></linearGradient>
 <radialGradient id="halo"><stop stop-color="#fff5be"/><stop offset=".43" stop-color="#ffd395" stop-opacity=".58"/><stop offset="1" stop-color="#ffd795" stop-opacity="0"/></radialGradient>
 <linearGradient id="eau" x2=".22" y2="1"><stop stop-color="#ffeba4"/><stop offset="1" stop-color="#579aa4"/></linearGradient>
 <linearGradient id="terre" x2=".1" y2="1"><stop stop-color="#678a86"/><stop offset="1" stop-color="#142f40"/></linearGradient>
 <path id="pin" d="M0 0 -2 -15 -19 -12 -10 -23 -16 -22 -8 -34 -14 -31 -7 -42 -10 -41 -4 -53 -7 -51 0 -76 7 -51 4 -53 11 -39 7 -41 14 -31 8 -33 17 -21 10 -23 20 -12 2 -16 2 0Z"/>
 <g id="maison"><path fill="#cb9c74" d="M0 0v-12l7-7 7 7v12Z"/><path fill="#855c4d" d="M14 0v-12h14V0Z"/><path fill="#2c4858" d="m-2-10 9-11h14l9 11H13l-6-8Z"/><path fill="#ffe38b" d="M5-10h3v5H5Zm13 2h3v4h-3Z"/></g>

 </defs>
 <path fill="url(#ciel)" d="M0 0h900v800H0Z"/>
 <circle cx="551" cy="381" r="290" fill="url(#halo)"/><circle cx="551" cy="381" r="55" fill="#fff1bc"/>
 <g fill="#ffe3ad" opacity=".55"><path d="M0 266q94 6 115 21 51-5 72 9l96 10H0M635 311l126-14q34-30 65-19l74-16v48ZM226 346l102-6 77 6ZM460 390l59-6 83 6Z"/></g>
 <path fill="#a48574" d="M0 375 104 320 226 395 301 364 380 401 479 359 553 419 667 365 720 384 900 284V600H0Z"/>
 <path fill="#5a737c" d="M0 300 65 323 110 292 192 357 215 344 298 416 380 411 468 451 518 434 567 458 606 426 700 334 741 366 798 310 900 324V610H0Z"/>
 <path fill="#ffda9d" d="m110 292 82 65-48-21 2 13-27-33-2 14-16-17-25 7Zm590 42-58 59 34-19-4 14 26-31 16 6Zm98-24-58 59 32-19 8 6 13-26 20 3Z"/>
 <path fill="#375968" d="m0 320 46 21 48 46 43-22 115 79 74-20 177 59 42-5 38 6 91-50 67-22 54-45 105-16v210H0Z"/>
 <path fill="url(#terre)" d="M0 471Q239 403 423 491L577 498Q768 430 900 435V800H0Z"/>
 <path fill="url(#eau)" d="M501 493q-113 24-28 33t-32 35q-162 42-27 79t-15 160h361q-44-142-238-165T481 571q144-42 9-50-66-5 11-28Z"/>
 <path fill="#ffc77a" d="m316 598 179 3-99 4ZM451 534l68 1-50 3Zm105 139 126 12-84-2Z"/>
 <g fill="#203a49" stroke="#203a49" stroke-width="1"><path d="M0 492Q95 448 170 453L273 395l48 46 77 19 54 51-60 16-96 35L0 612Z"/></g>
 <g transform="translate(245 448)">
 <path fill="#18384a" d="M-78 16V-42h14v-20h17v18h22V-83h12v-12h14v16h19v33h10v-17h19v20h24v66Z"/>
 <path fill="#bb8163" d="M-95 34v-82h9v82zm15-47v-51h8v51zm17 23v-52h25V9zm99 4v-76h22v76z"/>
 <path fill="#f3d9a1" d="M-95-42h9v7h-9zm15-15h8v6h-8z"/>
 <path fill="#d0a47b" d="M-27 21v-91h6v-18h7v-14H7v14h9v18h9v91Z"/>
 <path fill="#50616b" d="M4-102h8v14h9v18h9v91H4ZM-32-66h59v6h-59ZM-21-84h38v5h-38Z"/>
 <path fill="#18384a" d="M-21-52h5V1h-5zm9 0h5V1h-5zm9 0h5V1h-5zm13 0h5V1h-5z"/>
 <path fill="#ffd38d" d="M-21-43h5v9h-5zm9 18h5v7h-5zm9-19h5v8h-5zm13-6h5v12h-5zM-59-35h4v11h-4zm10 0h4v11h-4zm91-19h4v9h-4zm8 16h4v8h-4z"/>
 <path fill="#f3cb7e" d="M-5-101h2v-42h-2Z"/><path fill="var(--emai)" d="M-3-143q15-9 40 1l-9 4 9 6q-18-8-40 1Z"/></g>
 ${maisons}
 <path d="M0 564q84-56 161-42t115 37l131-39-85 67L0 683Z" fill="#294b54"/>
 <path d="M900 388 780 409 720 454 650 476 589 534 900 621Z" fill="#203f4b"/>
 ${pins(17,626,19,499,'#203f4b')}
 <g transform="translate(658 473)" fill="#112d3b"><path d="M-22 0h6l6-70h-4v-18h-6L0-105l22 17h-7v18h-4l8 70h-5L0-26l-15 26Zm10-9L0-34l11 25-2-19L0-44l-9 16ZM-9-35l7-14-5-13ZM8-35 6-62 2-49Z" fill-rule="evenodd"/>
 <path fill="#ffd982" d="M-11-86h6v11h-6Zm8 0h6v11h-6Zm8 0h6v11H5Z"/></g>
 <path fill="#142e3a" d="M900 476Q733 479 633 589L570 619 900 690ZM0 484q85 51 130 74l115 22 107 69 98 72-450 5Z"/>
 ${pins(12,-5,24,590,'#142e3a')}${pins(14,640,26,577,'#142e3a')}
 <path fill="#0b202b" d="M0 587 190 631l161 51 66 66L740 606l160-36v230H0Z"/>
 ${pins(9,-20,32,656,'#0b202b')}${pins(9,664,35,644,'#0b202b')}
 <g stroke="#293b49" stroke-width="2" fill="none" stroke-linecap="round"><path d="M382 263q9-2 15 6 6-8 13-6m-57 14q7-1 10 5 5-6 11-5m33-29q5-1 8 4 4-5 9-4"/></g>
 </svg>`;
}
