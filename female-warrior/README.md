# Iria · Sprites de la duelista

La [referència visual principal](reference/iria-master.webp) fixa l'aspecte d'Iria per a la nova sèrie de sprites. Mostra el davant, el perfil dret, l'esquena i detalls de la cara, l'armadura i l'espasa. La partida amb Iria mostra 32 fotogrames de repòs en vuit direccions. Les animacions noves de caminar, córrer, saltar i fer una espasada tenen 16 fotogrames cadascuna, quatre en cada direcció principal.

L'[estudi de gir](reference/iria-turnaround-study.webp) conté 16 il·lustracions sobre fons transparent. Serveix per estudiar l'armadura, els cabells i l'espasa durant el gir. Algunes vistes són massa semblants entre elles i hi ha vores retallades, de manera que la làmina queda fora del conjunt de PNG de producció. Els estudis del [flanc dret](reference/iria-right-turnaround.webp) i del [flanc esquerre](reference/iria-left-turnaround.webp) desenvolupen els dos perfils i les seves vistes obliqües. Són referències de disseny amb angles aproximats. La mida i el gravat de les muscleres encara varien entre vistes.

Els fitxers de repòs es poden descarregar en dos lots amb els PNG originals de 512 × 512 i les seves variants: [vistes principals](preview/Iria-repos-prova.zip) i [vistes diagonals](preview/Iria-repos-diagonals.zip). L’atles del joc retalla només l’espai transparent. El visor compensa les diferències d’alçada de l’art i alinea els peus mantenint el punt de suport al terra.

Els fitxers d’acció es publiquen en quatre ZIP: [caminar](preview/Iria-walk.zip), [córrer](preview/Iria-run.zip), [saltar](preview/Iria-jump.zip) i [espasada](preview/Iria-attack.zip). Cada paquet inclou els PNG RGBA de 512, 256 i 128 píxels, un atles WebP sense pèrdua i les metadades de cada fotograma. Els dos atles que carrega la partida parteixen d’aquests originals i tenen 16 fotogrames complets de cursa i 20 de salt per vista. El ritme de la cursa segueix les passes, i el salt reparteix 15 posicions durant el vol i 5 durant l’aterratge.

## Fitxers mestres

El paquet complet requereix 4.736 PNG RGBA de 512 × 512 distribuïts en 14 animacions i 16 angles. Desa els fotogrames a `sprites/ultra/<animació>/` sense fons ni ombres de terra. Per als angles amb mig grau, el nom usa el sufix `p5`. Per exemple, `warrior_idle_d022p5_f001.png` representa 22,5°. Per als angles enters, usa el format `warrior_walk_d090_f001.png`. El número de fotograma comença a 1 i identifica la mateixa fase en tots els angles.

## Validació i exportació

Des del directori del repositori, amb Python i Pillow instal·lats:

```sh
python3 female-warrior/pack_sprites.py female-warrior/sprites/ultra
python3 female-warrior/pack_sprites.py female-warrior/sprites/ultra --output iria-export
```

La primera ordre comprova el recompte, noms, dimensions, format, transparència, marges i duplicats de píxel. La segona exporta els PNG individuals en les tres qualitats, els atles de fins a 4096 × 4096 amb marges transparents de 2 píxels i les coordenades a `metadata/atlas-layout.json`. Cada registre inclou el rectangle retallat i el desplaçament cap al llenç original. Les variants de 256 i 128 píxels es redimensionen per veí més proper.

La revisió visual ha de confirmar que cada PNG s'ha creat a escala nativa, les 16 vistes són coherents i la fase, l'espasa i els peus mantenen el registre correcte. Les durades, pivots, punts d'unió, col·lisions i finestres de combat requereixen els fotogrames finals.

## Connexió amb el joc

Mantén els PNG individuals al paquet d'art. Per al joc, copia els directoris exportats `atlases/` i `metadata/` a `female-warrior/runtime/` i completa les metadades següents:

| Fitxer | Camps que utilitza el joc |
| --- | --- |
| `metadata/character.json` | `pivot` amb `[x, y]` des del cantó superior esquerre d'un llenç de 512 px i `pixelsPerUnit` a la mateixa escala. |
| `metadata/animations.json` | Un objecte per animació, amb `durationsMs` i un valor per fotograma. Els tres combos inclouen `chainWindowMs` amb l'inici i final de la finestra d'encadenament. `jump` inclou `airborne` amb el primer i últim índex aeri, a partir de zero. |
| `metadata/atlas-layout.json` | Fulls, rectangles i desplaçaments per qualitat, animació i angle. El genera l'exportador. |

Serveix el projecte per HTTP i selecciona **Iria**. Quan les metadades passen la validació, apareixen els selectors de qualitat i combo. F o **Espasa** executa el combo seleccionat. Prem el mateix control durant la finestra d'encadenament per posar el següent combo a la cua. El visor carrega els atles al vol i manté el fotograma quan gira la càmera. El castell usa el renderitzador Canvas/WebGL existent.
