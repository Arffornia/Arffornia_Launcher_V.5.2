# Launch splash

Covers the start of Java until the game's own loading window paints. It is that window's first picture, so the player
sees one loading screen. Which place, language and line of the day it shows: `src/main/gameLoadingLook.js`.

`media/` comes from Arffornia_Mods. After a change of the places or of `EarlyScene`, there:

```bash
xvfb-run -a -s "-screen 0 1920x1080x24" ./gradlew :earlywindow:launcherPictures
```

then here, for each of `line`, `beehive`, `mill` and `cave`, and for their `-still` pictures (panorama speed 0):

```bash
magick <mods>/earlywindow/build/launcher/line.png -alpha off -quality 88 src/renderer/splash/media/line.webp
```

`brand.png` is a copy of `earlywindow/src/main/resources/arffornia_earlywindow/brand.png`.
