# Release notes

## 0.2.2: steady drag

**Fixed**

- **Dragging the map right after a scroll zoom no longer flings it away.** If you grabbed the map while a wheel or trackpad zoom was still easing to a stop, a small drag moved the map much further than the pointer and it shot out of view. Now a press stops the zoom where it is, and the map follows the pointer.

## 0.2.1: steady zoom

**Fixed**

- **Swipe and pinch zoom no longer shake at the end.** As a trackpad zoom slowed down, pins, labels and shapes jumped back and forth by about a pixel against the map image. Now they move in single screen-pixel steps in one direction, and the zoom does not jump on its last frame. The zoom buttons were not affected.

## 0.2.0: pin presets

**New**

- **Pin presets.** Give pins the same look without typing the icon and colour for each one. A preset is a name with an icon, colour, shape and size. Choose one in the toolbar before you place pins, or set it in a pin's properties. Change the preset and every pin that uses it changes.
- **Save as preset.** Turn a pin you have styled into a preset for this map, for the library, or both.
- **Preset library.** Keep your presets in the plugin settings. When you use one in a map, the plugin copies it into the map, so the map still looks right on a machine that has no library.
- **Update from library.** If you change a library preset, the map shows which presets differ. See both styles side by side, then update one preset or all of them. You can also push a map preset back to the library.
- **Preset manager.** Rename, edit and delete the map's presets, and see how many pins use each one.
- **Add the library to new maps.** A new setting. When it is on, **New map from image** starts the map with your library.

**Important: the file format changes**

Maps now use file format version 2. The first time this version saves an older map, it writes version 2. **Older versions of the plugin refuse to open a version 2 map.** They show an "upgrade the plugin" message and do not change the file, so no data is lost. Update the plugin on every device that uses the vault before you save maps there. A map you have not saved stays as it was, and version 1 maps still open.

**Behaviour to know**

- A pin that names a preset the map does not have shows **Missing preset** in its properties and draws with the default look. The plugin keeps the reference, so the look returns if the preset comes back.
- A style that a pin stores itself still wins over its preset.
- Deleting a preset that pins use asks if the pins keep its look or take the default look.
