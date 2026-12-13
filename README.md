# Daydream

A small living scene for the side rail of Infinitary. Hand-drawn places come and go, the
weather changes by itself, little creatures wander through and a character will hand you
an idea when you tap them. Everything is drawn and scored in code, so the panel brings no
pictures or sound files of its own.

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

Infinitary fetches the files, checks them and asks you once before it adds the panel.
To pin a release, add its tag to the address, such as `#v1.1.0`.

Daydream reads nothing of yours. The only things it keeps are its own choices: the layout
you picked and whether music and sound effects are on.

## Update it

Ask Infinitary to add the panel again from the same address, with the newer tag if you pin
one. A version that asks for the same permissions as the one you have replaces it straight
away; one whose permissions differ shows you what changed and waits for your yes.

## What it does

- **A scene that changes.** Every ten minutes or so a new scene comes in, and the weather
  turns on its own. Tap the sun or the moon to move the hour on yourself; tap each place's
  painted detail, the ground, the water or the sky and the scene answers.
- **Surprises.** Parades, fireworks, magic circles, six tappable home-place stories (tap the
  story prop for a second ending), and Fig and Crumb's weather visits drop in now and then,
  or on request.
- **Ideas.** Tap a character—including visiting Fig or Crumb—and they share a prompt. The
  pencil button starts a message with it.
- **Music and sound.** A procedural soundtrack and sound effects, each with its own switch.
- **Controls under the scene.** One row holds new scene, next hour, weather and surprise,
  then music and sound effects, then full screen and the menu. Resting on a button shows its
  name and its key. Music or sound effects that are off show a slashed icon.
- **Words on the scene.** The caption sits on the sky with a matching weather or scene motif,
  and an idea appears in a speech card under the scene, its tail pointing at whoever shared it.
- **Full screen.** The full-screen button, the button in the panel's title row, F on the scene
  or the Show Daydream full screen command opens Daydream as a big card in the middle of the
  app, on the same place, hour and weather. Its controls fade while the pointer rests. Esc or
  Hide brings you back. The scene on the rail pauses meanwhile and picks up where the card
  left off.
- **Layouts.** Tall (the default), Postcard, Panorama, Window, Comic and Quiet, from the
  panel's menu.

## Keys and commands

With the scene focused, **M** turns the music on or off and **E** turns the sound effects
on or off. N shows a new scene, T moves an hour on, W changes the weather, S shows a
surprise, D activates the scene's local detail, Enter or Space asks for an idea and F opens full screen. In full screen the same
keys work, and Esc closes it.

The panel also answers these commands: show a new scene, show a surprise, ask for an idea,
move an hour on, change the weather, switch the layout, show Daydream full screen, and
toggle music or sound effects.

## Files

The panel is plain TypeScript and CSS. `panel.tsx` is the entry point, `cards/stage.tsx`
draws full screen, and `manifest.json` names the panel, its maker and version, its
full-screen card and its commands. The scene engine, places,
creatures, surprises and sound live in the other `.ts` files beside them.

## License

[MIT](LICENSE)
