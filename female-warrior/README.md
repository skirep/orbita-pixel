# Iria · Sprites de la duelista

La [referència visual principal](reference/iria-master.webp) fixa l'aspecte d'Iria per a la nova sèrie de sprites. Mostra el davant, el perfil dret, l'esquena i detalls de la cara, l'armadura i l'espasa. El joc encara fa servir la seva animació existent.

L'[estudi de gir](reference/iria-turnaround-study.webp) conté 16 il·lustracions sobre fons transparent. Serveix per estudiar l'armadura, els cabells i l'espasa durant el gir. Algunes vistes són massa semblants entre elles i hi ha vores retallades, de manera que la làmina queda fora del conjunt de PNG de producció.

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
