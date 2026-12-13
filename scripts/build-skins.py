# Aggiunge in coda a www/css/app.css (dopo il tema chiaro) gli stili degli Aspetti C/D/E e i caratteri dei mockup
# (Space Grotesk 700 per D, IBM Plex Sans 400/700 per E) incorporati come data URI: così arrivano anche con
# l'aggiornamento dall'app, che scarica solo app.js e app.css. Rilancia dopo aver cambiato scripts/skins.css.
import base64, os
P = 'www/css/app.css'; S = '/* ==== ASPETTI C (Cinema)'
css = open(P).read()
if S in css: css = css[:css.index(S)]
# vecchi @font-face incorporati da una passata precedente
M = '/* ==== CARATTERI ASPETTI ==== */'
if M in css: css = css[:css.index(M)]
css = css.rstrip() + '\n'
F = [('Space Grotesk', 700, 'scripts/fonts/space-grotesk-latin-700-normal.woff2'), ('IBM Plex Sans', 400, 'scripts/fonts/ibm-plex-sans-latin-400-normal.woff2'), ('IBM Plex Sans', 700, 'scripts/fonts/ibm-plex-sans-latin-700-normal.woff2')]
faces = [M] + ['@font-face{font-family:"%s";font-weight:%d;font-style:normal;font-display:swap;src:url(data:font/woff2;base64,%s) format("woff2")}' % (n, w, base64.b64encode(open(f, 'rb').read()).decode()) for n, w, f in F]
css += '\n'.join(faces) + '\n' + open('scripts/skins.css').read()
open(P, 'w').write(css)
print('ok', len(css), 'byte')
