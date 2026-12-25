from playwright.sync_api import sync_playwright
S='M0 0C-6.5-8.1-17.2-15.7-17.2-26.5a17.2 17.2 0 0 1 34.4 0C17.2-15.7 6.5-8.1 0 0z'
WC=lambda k:f'<g transform="translate(-11.5 -38.1) scale(.96)" fill="{k}"><path d="M4 0h6.5v10.5H4zM4 12h17c0 4.3-2.7 7-6 8v4H7v-4.5C5 18 4 15.500 4 12z"/></g>'
FI=lambda k:f'<g transform="translate(-12 -38.5)" fill="none" stroke="{k}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="5.5" cy="16" r="3.7"/><circle cx="18.5" cy="16" r="3.7"/><path d="M5.5 16 9 8.5h6.5l3 7.5M9 8.5l3.5 7.5H5.500M12.5 16l3-7.5M7.5 6.5h3M15.5 8.5 14.8 6H17"/></g>'
VR=lambda k:f'<g transform="translate(-11.6 -37.6) scale(.97)" fill="none" stroke="{k}" stroke-width="2.3" stroke-linecap="round"><circle cx="8.5" cy="8" r="3.5"/><path d="M2 19.500a6.5 6.5 0 0 1 13 0M15.5 4.800a3.500 3.500 0 0 1 0 6.400M17.500 14a6.5 6.5 0 0 1 4.500 5.500"/></g>'
LO='<g transform="translate(0 0) scale(.1194)"><rect x="-50" y="-340" width="100" height="42" rx="17" fill="#fff"/><path transform="translate(-256 -452)" fill-rule="evenodd" fill="#fff" d="M256 160c45 0 72 32 72 74 0 47-32 87-72 87s-72-40-72-87c0-42 27-74 72-74zm0 36c-23 0-38 17-38 41 0 27 17 50 38 50s38-23 38-50c0-24-15-41-38-41z"/></g>'
P={'wc':('#fff',WC('#4033c7')),'fiets':('#fff',FI('#c2410c')),'vriend':('#fff',VR('#d6336c')),'logo':('#ff7a3d',LO)}
with sync_playwright() as pw:
    b=pw.chromium.launch(); p=b.new_page(viewport={'width':760,'height':960})
    for n,(k,g) in P.items():
        p.set_content(f'<body style="margin:0"><svg width="760" height="960" viewBox="-19 -46 38 48">'+f'<path d="{S}" fill="{k}"/>{g}</svg>'); p.screenshot(path=n+'.png',omit_background=True)
