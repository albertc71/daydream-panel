# Daydream

Daydream puts a small animated scene in the side rail of Infinitary. It moves between
hand-drawn places while the weather changes and little creatures wander through. Tap one of
them and it will give you an idea. The pictures and the music are all made in code, so the
panel ships without any image or sound files.

<p align="center">
  <img src="docs/daydream-intro.webp" alt="Daydream on the side rail with its control row under the scene, moving through five places: a desert oasis at night, a sakura hill in a drizzle where a sky whale drifts over and a character shares an idea, a bamboo grove at dusk where glowing butterflies gather, a ginkgo avenue at golden hour where a wind spirit rushes through, and a snowy village in falling snow where a character shares another idea" width="360">
</p>

<p>
  <img src="docs/daydream-sunset.webp" alt="Daydream on the side rail: a ginkgo avenue at sunset with three creatures on the path, the caption on the sky and the control row under the scene" width="260">
  <img src="docs/daydream-storm.webp" alt="A clock tower square in the evening during a thunderstorm: lightning strikes from the clouds above the lit houses as rain pours and creatures shelter under umbrellas" width="260">
  <img src="docs/daydream-idea.webp" alt="An alpine lake at midday in falling snow, with a character's idea in a speech card under the scene" width="260">
</p>

<p align="center">
  <img src="docs/daydream-full-screen.webp" alt="Daydream full screen as a big card: a sakura hill at golden hour, the place name and a character's idea in the words box at the top left, and the scene's controls at the top right" width="800">
</p>

## Add it to Infinitary

Ask Infinitary to add the panel from this repository's git address, for example:

> Add the panel from https://github.com/albertc71/daydream-panel

Infinitary fetches the files, checks them and asks you once before it adds the panel. If you
want to stay on one release, put its tag at the end of the address, such as `#v1.2.0`.

Daydream doesn't read any of your data. It saves the layout you picked, whether music and
sound effects are on, and which scene is showing, so that full screen can open on the same one.

## Update it

Ask Infinitary to add the panel again from the same address, with the newer tag if you use
one. If the new version asks for the same permissions, it replaces the old one straight away.
If the permissions are different, Infinitary shows you what changed and waits for your yes.

## What it does

A new scene comes in about every ten minutes, and the weather changes on its own in between.
You can tap the sun or the moon to move the time on by an hour. The ground, the water and the
sky react to a tap too, and each place has a painted detail of its own to find.

Now and then a surprise turns up, such as a parade, fireworks or a magic circle. Six of the
places have a little story of their own, and tapping the object at the center of it gives you
a second ending. Fig and Crumb, a dormouse and a chick, also visit, and what they get up to
depends on the weather. If you don't feel like waiting, you can ask for a surprise.

Tap a character, Fig and Crumb included, to get an idea. The pencil button starts a message
with it. In most layouts the idea appears in a speech card under the scene, with its tail
pointing at whoever shared it, and the caption sits on the sky with a small icon to match the
weather or the place.

The music and sound effects are generated as you go, and you can switch each off separately.

### Controls

The buttons are in a row under the scene: new scene, next hour, weather and surprise, then
music and sound effects, then full screen and the menu. Rest the pointer on a scene, sound or
full-screen button to see its name and key. The music and sound effects icons are slashed when
they're off.

### Layouts

Pick a layout from the panel's menu. Tall is the default, and the others are Postcard,
Panorama, Window, Comic and Quiet. Comic puts ideas in speech balloons. Quiet shows only the
scene, with a few controls that appear on it when you hover.

### Full screen

Full screen opens Daydream as a big card in the middle of the app, with the same place, hour
and weather. You can get there with the full-screen button, the button in the panel's title
row, F on the scene or the Show Daydream full screen command. The controls fade while the
pointer rests. Press Esc or Hide to go back. The scene on the rail pauses in the meantime,
then picks up where the card left off.

## Keys and commands

These keys work while the scene has focus:

| Key | What it does |
| --- | --- |
| N | Show a new scene |
| T | Move an hour on |
| W | Change the weather |
| S | Show a surprise |
| D | Set off the place's painted detail |
| Enter or Space | Ask for an idea |
| M | Turn the music on or off |
| E | Turn the sound effects on or off |
| F | Open full screen |

They work in full screen too, apart from F. Esc closes it.

There are also commands to show a new scene, show a surprise, ask for an idea, move an hour
on, change the weather, switch the layout, show Daydream full screen, and toggle the music or
the sound effects.

## Files

The panel is written in plain TypeScript and CSS. Start with `panel.tsx`, the entry point.
`cards/stage.tsx` draws full screen, and `manifest.json` holds the panel's name, maker and
version, its full-screen card and its commands. The scene engine, places, creatures, surprises
and sound are in the other `.ts` files next to them.

## License

[MIT](LICENSE)
