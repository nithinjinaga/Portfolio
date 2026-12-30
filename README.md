# Nithin Jinaga, portfolio

One page that a crowd of agent cursors builds live as you scroll. Vite, plain HTML, CSS and JavaScript, GSAP ScrollTrigger, Lenis.

## Run it
```
npm install
npm run dev
```

## Add your picture
1. Make a square portrait: head and shoulders, turned three-quarters, black t-shirt, red light on one edge, one flat charcoal background a little lighter than the shirt.
2. Save it as `photo/me.jpg`.
3. Run `npm run cutout`, then update the image `alt` text in `index.html`. The command removes the background and writes `public/me.webp`.

If background is left over, use a higher number: `npm run cutout -- 24`. If it eats into the shirt or hair, use a lower one: `npm run cutout -- 10`.

## Film mode
Open `/?film`, or press F. The page scrolls itself while the agents build. Esc, the wheel or a touch stops it.

## Change things
- Words and projects: `index.html`. Anything with `data-b` is a layer an agent builds: `text` is typed, `num` counts up, `fade` fades in. `data-crew="3"` sends extra agents.
- Colours: the first lines of `src/style.css`.
- Number of agents: `START` and `MAX` in `src/agents.js`.

## Put it online
`npm run build` writes the site to `dist`. On Vercel, import the repo; `vercel.json` sets it up as a Vite project.
