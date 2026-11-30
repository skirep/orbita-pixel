# Òrbita Pixel

Una sala 3D de Dejoco Arts amb un personatge 2D pixel art i una càmera orbital. Tria l’explorador o l’exploradora amb el selector superior. Tots dos poden caminar, córrer, saltar i fer un tall amb l’espasa. Només hi ha un personatge a la sala alhora.

## Controls

| Acció | Pantalla tàctil | Teclat i ratolí |
| --- | --- | --- |
| Moure’s | Joystick esquerre | WASD o fletxes |
| Córrer | Porta el joystick esquerre al límit o prem **Córrer** mentre et mous | Maj mentre et mous |
| Saltar | **Saltar** | Espai |
| Atacar | **Espasa** | F |
| Girar la càmera | Joystick dret en horitzontal o arrossega l’escena | Q/E o arrossega l’escena |
| Apropar o allunyar | Joystick dret en vertical | Roda del ratolí |

## Sprites

Cada fotograma es renderitza a 132 × 192 píxels. Els fotogrames d’atac tenen un llenç de 240 × 192 per encabir el recorregut de l’espasa i mantenen la mateixa escala que la resta. Cada fotograma té 360 vistes, amb 0° al davant i 180° al darrere.

| Animació | Fotogrames | Vistes per personatge |
| --- | ---: | ---: |
| Repòs | 6 | 2.160 |
| Caminar | 12 | 4.320 |
| Córrer | 14 | 5.040 |
| Saltar | 12 | 4.320 |
| Espasa | 14 | 5.040 |
| Total | 58 | 20.880 |

El botó **Sprites** exporta les imatges del personatge seleccionat. Tria un interval de 15 angles per descarregar un PNG transparent o els 360° per descarregar un ZIP amb 24 PNG. Cada fila és un fotograma i cada columna és un dels 15 graus consecutius de l’interval.

Per executar l’escena en local, obre `index.html`. No cal instal·lar dependències ni compilar.
