# GSC Quick Wins

Open a Search Console export and get the searches that can bring more clicks soonest.

**[Try it online](https://anaselha.github.io/gsc-quick-wins/)**

![Searches with what to do and the possible extra clicks](screenshot.png)

## What it does

- **Rewrite the title:** searches whose CTR is under half of what your other searches get at the same position
- **Push into the top 3:** searches at positions 4 to 10
- **Bring to page one:** searches at positions 11 to 20
- Leaves out your brand and small searches, sorts by possible clicks, exports a CSV
- Reads exports in English and French, with commas, semicolons or tabs

## Good to know

CTR is compared with your own export, not with a published curve, because a normal CTR depends on the market and the result page. With fewer than four comparable searches, the tool says nothing about CTR. The extra clicks are an estimate, not a forecast: they assume the search reaches the average of your better positions.

Search Console exports a ZIP file. Unzip it and use `Queries.csv` or `Pages.csv`.

## Run it

Download the repo and open `index.html`. There is nothing to install or build, and nothing you enter leaves your browser. Your work is saved there, so a reload does not lose it. The typefaces load from the web; offline, your system font takes over.

## Develop

- `core.js` holds the logic and does not touch the page
- `app.js` is the interface, `ui.js` its shared helpers
- `npm test` runs the tests (Node 20 or later, no dependencies)

## License

MIT
