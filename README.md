# Òrbita Pixel

Un castell medieval de quatre sales de Dejoco Arts amb sprites 2D pixel art i una càmera orbital. Tria Dàmar, Iria, Selena o Bruna amb el selector superior. Tots quatre poden caminar, córrer, saltar i atacar amb l’espasa.

Prem **Duel** per enfrontar-te al Cavaller de Cendra a la sala dels penons. El cavaller s’acosta, avisa abans de l’estocada i queda exposat mentre recupera la guàrdia. Pots esquivar-lo saltant o sortint de l’abast. El duel es pot reiniciar amb el mateix botó.

A l’armeria i a la biblioteca t’esperen un orc destraler i un orc saquejador. Els destralers són més resistents i cada cop de destral et treu 24 punts de vida. Els saquejadors es mouen més de pressa i cada tall et treu 15 punts. El senyal damunt del cap indica que preparen un atac. Si et quedes sense vida, pots tornar a començar a la sala dels penons.

La Selena és una guerrera adulta amb els cabells argentats, roba turquesa i una espasa corba. Els sprites d’estil manga parteixen de dibuixos 2D de cos sencer, amb fotogrames intermedis interpolats. Té 32 fotogrames per vista per al repòs, la caminada i la cursa, i 40 per al salt i l’espasada. Els atles de partida cobreixen vuit vistes, incloses les diagonals. El salt incorpora nou fotogrames d’aterratge.

La Bruna té set animacions de cos sencer en vuit direccions. Les poses clau 2D es combinen amb respiració, compressió, transferència de pes i moviment secundari amortit. Pots exportar 2.752 fotogrames en cel·les transparents de 512 × 512 px des del botó **Sprites**.

En aquesta branca de prova, la cursa i el primer combo de la Bruna reprodueixen 48 fotogrames desats per cadascuna de les vuit vistes, sense animar les extremitats ni deformar el dibuix durant la partida. La resta de clips i personatges no canvien. Els atles WebP sense pèrdua preserven l’ancoratge de les cel·les transparents de 512 × 512. Es generen amb `scripts/bake-bruna.py`.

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

El Cavaller de Cendra té 24 sprites propis, amb guàrdia, passa i estocada des de vuit direccions. El joc combina aquestes poses amb moviment, anticipació i efectes d’impacte.

Cada fotograma es renderitza a 264 × 384 píxels. Els fotogrames d’atac tenen un llenç de 480 × 384 per encabir el recorregut de l’espasa i mantenen la mateixa escala que la resta. Cada fotograma té 360 vistes, amb 0° al davant i 180° al darrere.

| Animació | Fotogrames | Vistes per personatge |
| --- | ---: | ---: |
| Repòs | 6 | 2.160 |
| Caminar | 12 | 4.320 |
| Córrer | 14 | 5.040 |
| Saltar | 12 | 4.320 |
| Espasa | 14 | 5.040 |
| Total | 58 | 20.880 |

El botó **Sprites** exporta les imatges del personatge seleccionat. Amb la Selena i la Bruna pots triar una vista dibuixada o totes. Amb en Dàmar i la Iria pots exportar un interval de 8 angles o els 360°. Cada PNG transparent té un fotograma per fila i una vista per columna. L’exportació empaqueta els PNG en un ZIP quan cal més d’un full. El nom de cada PNG n’indica els angles i els fotogrames.

Per executar l’escena en local, obre `index.html`. No cal instal·lar dependències ni compilar.

La sala dels penons, l’armeria, la capella i la biblioteca formen un circuit tancat amb quatre passadissos. El nom de l’estança apareix a la pantalla.
