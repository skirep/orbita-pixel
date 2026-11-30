# Òrbita Pixel

Escena de Dejoco Arts amb una sala de 34 × 28 unitats i un únic explorador 2D pixel art. La càmera gira els 360° al seu voltant.

## Controls

| Acció | Pantalla tàctil | Teclat i ratolí |
| --- | --- | --- |
| Moure’s | Joystick esquerre | WASD o fletxes |
| Córrer | Porta el joystick esquerre al límit o prem **Córrer** mentre et mous | Maj mentre et mous |
| Saltar | **Saltar** | Espai |
| Girar la càmera | Joystick dret en horitzontal o arrossega l’escena | Q/E o arrossega l’escena |
| Apropar o allunyar | Joystick dret en vertical | Roda del ratolí |

## Sprites

El personatge es dibuixa com una imatge 2D de 44 × 64 píxels. Les imatges es generen a partir de les poses de l’explorador i es visualitzen sense suavitzat. Cada fotograma té 360 vistes azimutals, una per grau, amb 0° al davant i 180° al darrere.

| Animació | Fotogrames | Imatges |
| --- | ---: | ---: |
| Repòs | 6 | 2.160 |
| Caminar | 12 | 4.320 |
| Córrer | 14 | 5.040 |
| Saltar | 12 | 4.320 |
| Total | 44 | 15.840 |

El botó **Sprites** exporta un full PNG transparent per animació. El full té 90 columnes i quatre files per fotograma. Per trobar una vista amb angle `a` i fotograma `f` (començant per zero), la columna és `a % 90` i la fila és `4 * f + floor(a / 90)`.

Per executar l’escena en local, obre `index.html`. No cal instal·lar dependències ni compilar.
