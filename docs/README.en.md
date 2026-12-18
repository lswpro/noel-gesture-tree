# NOËL · Gesture Christmas Tree

[简体中文](../README.md) · [Wishes and fireworks](media/Noel_Fireworks.mp4) · [Fingertip drawing](media/Noel_Starpen.mp4)

![A glowing particle tree surrounded by fireworks](media/preview.png)

Open `interactive_christmas_tree.html` in a desktop browser. The interface is in Chinese. You can use a mouse and keyboard without a camera or an internet connection.

## Make a wish

Select **许愿** and click the bottle. Type a wish, add more if you like, and hang the bottles on the tree. Press Space to scatter the particles and press it again to bring them back. Click a gift to open it. Each bottle transforms only once. Reloading the page clears the wishes.

## Controls

Select **开启手势** to load the hand tracker and grant camera access. Move your palm horizontally to turn the tree or vertically to lift the particles. Open your palm to scatter the tree and close your fist to bring it back. Point to draw, pinch to send a pulse through the tree, or make a V sign to launch fireworks.

| Key or action | Result |
| --- | --- |
| Drag / scroll | Rotate / zoom |
| T | Change trail length, lifetime and fingertip sensitivity |
| V / G | Fireworks / catch five stars in 30 seconds |
| C / S | Change colors / snowfall |
| M / F / R | Toggle sound / fullscreen / reset the view |

## Development

Edit `index.html`, `src/style.css` and `src/app.js`. With Node.js 20 or later, run `npm start` and open [the local preview](http://127.0.0.1:8080/). Run `npm run build` to generate the standalone page, then `npm test` to check the build and simulated interactions. No package installation is required.

Camera frames are processed in the browser. The optional [hand tracking assets](../THIRD_PARTY.md) are loaded over the network. Only drawing preferences are stored locally. The application has no backend for camera footage or wishes.

[MIT License](../LICENSE)
