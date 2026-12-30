# Driver Schedule — agent rules

This is a mobile-first web app used on an Android phone. Read this file before changing `index.html`, `sw.js`, or tests.

## No-jump rule (always)

The spot the user touched must stay stationary on screen.

In-place actions must not move the page: Done, Save, add, remove, toggle, expand/collapse, inline edit, opening or closing an editor, keyboard open/close, delayed re-renders, weather fill, route estimates, and sync refreshes.

Only deliberate navigation may move the view: Find, Next job, flashCard / jump to a job, Complete day glide, tab switches, and opening Create job from the nav.

### How to comply

1. Stability is the default. Existing keepers (`tapAnchor`, `formstill`) hold list and form controls still after rebuilds. `dsStay` keeps the last touched control still when the phone keyboard opens or closes (`visualViewport`). Do not invent a second scroll keeper.
2. Do not call `scrollTo`, `scrollBy`, or `scrollIntoView` from an in-place handler. If a jump is required for navigation, wrap it in `dsOwnScroll` and set `_dsNav`.
3. Never `scrollTo(0,0)` after Edit, Save, Done, or Cancel on a job card.
4. Card-level Edit opens the existing Create/Edit form inside that same card. Do not send the user to the Create job page for a card edit.
5. Measure stillness as the touched element's viewport top, not `scrollY`. Content above the finger may grow; the finger spot must not.
6. After a rebuild, re-find the touched control by a stable key (`data-stay`, field key, id). Do not re-find an input by its text.
7. Keyboard close changes `visualViewport`. Keep the edited field still after the viewport settles.
8. Bump `<meta name="ds-ver">` and `sw.js` `VER` together on every release.

### Tests

Run the jump suite with one command:

```
node tests/browser/still72.js
```

It discovers in-place controls, taps them at 390×844, and fails if the touched element moves. Also run `node tests/browser/inline72.js` after card-edit changes, and `node tests/browser/jumpdone71.js` after Done-button changes.

Known pre-existing failures on main: `v46ui`, `tabs50`, `proj57`, and older tests pinned to `2026-12-03.69`. Do not introduce new ones.

## Safety

Public repo. Do not commit customer personal info, secrets, or the owner PIN. Do not edit `rate.json`, `checkin.json`, `gas.json`, or protected `SECRET` lines in `sheet-sync.gs`. Tests must mock Google / weather / geocoder traffic and must never write to the live sheet.

## Source of truth

`ds-card-edit.js` is inlined into `index.html` as `text/x-ds`. If you edit one, update the other. `node tests/sync72.js` checks that they match.
