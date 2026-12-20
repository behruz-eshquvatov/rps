## Styles

Styles use Tailwind CSS utilities in `index.html` and `main.js`. Theme colors and the font are defined in `tailwind.css`.
The compiled `styles.css` is included so the game can be served without a build step.

After editing utility classes:

```sh
npm install
npm run build
```

For automatic CSS rebuilds while editing:

```sh
npm run dev
```
