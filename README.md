# XpektGames website

Static site for XpektGames (solo indie developer), served by GitHub Pages at https://xpektgames.com (custom domain set in `CNAME`).

- `index.html` home, `game.html` game page, `about.html`, `contact.html`
- `assets/style.css` styles, `assets/site.js` mobile menu
- Put screenshots and images in `assets/img/`

Everything marked **Placeholder** or written in `[brackets]` still needs real content.

## Dev logs

Each dev log is its own page with the full notes and before/after pictures. The game page only shows squares that link to them; the text never goes on the game page, and there is no menu entry.

1. Copy `devlog/1-1/` to `devlog/<version, with dashes>/` and change the text, date, title, description, canonical link and `og:image`.
2. Put its pictures in `assets/img/devlog/<version, with dashes>/`.
3. Add its square as the FIRST `<li>` in the "Dev log" section of `xianxia-survivor.html`. The first one is shown bigger; arrows appear by themselves from the fourth on.
