# Adding a review

**Film, short:** post it on Letterboxd. The site checks your feed about twice an hour and makes the page.

**Film, full length:** post the rating on Letterboxd, then add a file here with the longer text. `film` is the last part of the Letterboxd address (`letterboxd.com/film/the-holdovers/` is `the-holdovers`).

```
---
type: film
film: the-holdovers
published: 2027-01-05
quote: The one line you want people to see first
---
Your review.
```

If the film isn't on your Letterboxd, leave out `film` and add `title`, `year` and `rating`.

**Theater:** Letterboxd doesn't cover live shows, so these always start here.

```
---
type: theater
title: Show title
rating: 4.5
venue: Theater name
city: New York
seen: 2026-12-27
published: 2027-01-05
quote: The one line you want people to see first
---
Your review.
```

You can also add `director`, `company`, `spoilers: true`, or `draft: true` to keep it off the site. This repository is public, so a draft is still readable on GitHub.

On GitHub: **Add file → Create new file**, name it something like `show-title.md`, and commit. On a computer, `npm run review:new -- "Show title" --theater` makes the file for you.

A file with a mistake is skipped and the reason shows up in the Actions log. The rest of the site still publishes.
