<div align="center">
  <img src="./docs/stickers/slap228-logo.png" alt="Slap228 official sticker logo" width="320" />
  &nbsp;&nbsp;&nbsp;
  <img src="./docs/stickers/slap228-beanie-kid.png" alt="Slap228 official Beanie Kid character" width="142" />
  <p>A browser sticker press for tags, throw-ups, chrome type, and 228 slaps. Zero AI, zero login wall.</p>
  <p><a href="https://slap228.sleepdeprived.workers.dev"><strong>Try it live at slap228.sleepdeprived.workers.dev</strong></a></p>
</div>

## Why I built this

Honestly? I was bored, and most sticker and graffiti generators online are kind of embarrassing.

Half of them give you three stiff "urban" fonts from 2006 that look like a gas station energy drink, slap a giant watermark over your word, and then beg you to make an account just to download one PNG. Meanwhile, anyone who has ever racked a stack of free USPS Label 228s, dug through 90s rap bootlegs, or messed with psychedelic orb stickers knows what real slaps are supposed to look like.

I kept running into those gaps, so I threw Slap228 together. Type your tag, pick a cut, drag pieces around an open canvas, mess with the chrome, foil, or grit until it sits right, and walk away with a print-ready file. No account, no watermark, and nothing gets shipped off to somebody else's server.

## Sample slaps

Every sticker below was pressed straight out of Slap228 in the browser:

<table>
  <tr>
    <td align="center" width="33%">
      <img src="./docs/stickers/crate-stack.png" alt="Crate Stack vinyl square pressed in Slap228" width="185" /><br />
      <sub>Crate Stack</sub>
    </td>
    <td align="center" width="33%">
      <img src="./docs/stickers/kush-throwup.png" alt="Purple bubble throw-up sticker with Purple Cap Kid pressed in Slap228" width="240" /><br />
      <sub>Bubble Throw-Up + Cap Kid</sub>
    </td>
    <td align="center" width="33%">
      <img src="./docs/stickers/street-tag-halo.png" alt="Orange handstyle street tag sticker with halo pressed in Slap228" width="210" /><br />
      <sub>Street Handstyle Tag</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="33%">
      <img src="./docs/stickers/lilac-periwinkle-orb.png" alt="Lilac Periwinkle Orb vinyl tile pressed in Slap228" width="185" /><br />
      <sub>Lilac Periwinkle Orb</sub>
    </td>
    <td align="center" width="33%">
      <img src="./docs/stickers/daisy-smile-ring.png" alt="Daisy Ring Patch sticker pressed in Slap228" width="185" /><br />
      <sub>Daisy Ring Patch</sub>
    </td>
    <td align="center" width="33%">
      <img src="./docs/stickers/crimson-globe-warp.png" alt="Crimson Globe Warp sticker pressed in Slap228" width="200" /><br />
      <sub>Crimson Globe Warp</sub>
    </td>
  </tr>
</table>

## What it does

Open the wall, type your tag once, and watch it press live across 36 street-culture styles: bubble throw-ups, wet wildstyle drips, mop handstyles on 4x6 Label 228s, eggshell "Hello My Name Is" slaps, circular globe warps, 3D orb tunnels, crate stacks, hot-pink strips, corporate ovals, daisy ring patches, blackletter dark cuts, Y2K chrome, and matte cloud puffs.

Jump into the studio (or open a blank canvas) and move everything independently. The base template, main text, and every dropped sticker or loose text block live on separate GPU layers, so dragging or resizing one piece never re-renders the rest. Double-click text to rewrite it inline, right-click any layer for quick controls, dig through 297 curated fonts across 17 typography styles (or drop in your own `.ttf` / `.otf` / `.woff2` file), and throw in any of the 73 built-in stickers or your own transparent PNGs.

Live WebGL2 shaders drive chrome, metallic gold, holo foil, xerox toner, halftone dots, and VHS glitch right on your rig. If you already have artwork, hit Upload in the top bar to drop any PNG, WebP, JPG, or SVG straight onto Canvas where you can 1-click strip the background, crop into a sticker shape, add ink FX or a live die-cut border, and stack text, stickers, and marker tags. When you want to run a whole batch, stash slaps in your local tray and pack them onto printable A4, Letter, or 4x6 thermal 228 PDF sheets (`/tools/sheet`) with optional cut guides.

Export straight to your clipboard as a transparent PNG for Stories or Discord, pull a 300 DPI PNG, pack a 512px chat WebP, wrap a cut-ready SVG for Cricut or Silhouette, or copy a remix URL that holds your whole setup inside the link.

## Setup and instructions

If you want to run it locally, check the scripts, or poke around how the codebase is wired up, all the setup instructions live in [SETUP.md](./SETUP.md).

## Credits

- UI icons: [Streamline Guidance](https://www.streamlinehq.com/icons/guidance) (CC BY 4.0)
- UI display font: Dirtyline 36daysoftype 2022 (`public/fonts/DIRTYLINE_LICENSE.txt`)
- Sticker typefaces: self-hosted SIL OFL fonts from [Velvetyne](https://velvetyne.fr) and [Collletttivo](https://www.collletttivo.it) (`public/fonts/stickers/LICENSES.md`), plus on-demand cuts from [Fontshare](https://www.fontshare.com) and Google Fonts, plus local `.ttf` / `.otf` / `.woff2` font loading right in the browser

Stay up.
