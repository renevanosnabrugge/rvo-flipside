# FlipSide

A retro-cassette music quiz that runs locally on your laptop, with **Original vs Cover** rounds (two decks) and **Luister goed** rounds (one deck: guess the artist, title, film and so on). The interface is in Dutch.

## Start

Requirements: [Node.js](https://nodejs.org) 20 or newer and Microsoft Edge or Chrome.

On Windows, double-click **`start.bat`**. It installs dependencies on the first run, starts the server and opens the browser.

Or from a terminal:

```powershell
npm install
npm start          # opens http://localhost:3000
```

Keep the server window open while playing; close it (or press `Ctrl+C`) to stop.

Options: `npm start -- --no-open` does not open a browser, and the `PORT` environment variable changes the port. The server only listens on `127.0.0.1`.

## Before the party (once)

1. **Bring over your earlier timings.** The old `FlipSide.html` stored changes in the browser's localStorage, not in `FlipSide.json`. If you configured fragments there, open that old file again, choose *Instellen → Exporteer JSON*, then use *Importeer JSON* in this app. The old file is still in the Git history.
2. **Set up the TV.** Use it as an *extended* display, not a mirrored one.
3. **Install the browser extension** if you use TIDAL (see below).

## Playing

1. Click **▣ Publiek**, drag that window to the TV and click its fullscreen button (or press `F`, or double-click).
2. Choose the source at the top: **TIDAL · automatisch** (default), **TIDAL · handmatig** or **Lokale audio · automatisch**.
3. Select a cassette and play it. Press **◉ Uncover** to reveal all answers. Changing questions hides them again.

A round with a title or explanation opens with an intro screen, also on the TV. Press **▶ Start ronde** (or `Space` / `→`) to begin, and **ℹ Uitleg** to show it again.

| Key | Action |
| --- | --- |
| `A` / `B` | Select original / cover |
| `Space` | Play or pause the selected fragment |
| `U` | Uncover / hide |
| `←` / `→` | Previous / next question |

The audience window shows the round intro, the question number, the cassettes, the active one, progress, and the answers after Uncover. It contains no controls, and it never receives the answers before you uncover them.

## TIDAL (automatic)

**▶ Play** plays the fragment with your own TIDAL subscription: the FlipSide-Tab extension operates the TIDAL web player in your browser, seeks to the start and pauses at the end. FlipSide does not extract or circumvent protected streams. TIDAL's official SDK only offers previews to third-party apps, which is why an extension is needed.

1. Install the extension:
   1. Open `edge://extensions` (or `chrome://extensions`).
   2. Turn on **Developer mode**.
   3. Choose **Load unpacked** and select the `extension` folder. If it was already installed, press **Reload** on it.
2. Log in at [tidal.com](https://tidal.com) in the same browser.
3. Reload the FlipSide tab and press **▶ Play**. If there is no TIDAL tab yet, one opens in a separate window.

If TIDAL does not start, click once in the TIDAL window and press Play again (browsers block autoplay on a page you have not used). Keep the TIDAL window off the TV: it shows the song title.

This relies on the layout of the TIDAL web player, so a TIDAL update can break it. Use the manual mode as a fallback.

## TIDAL (manual)

The timer is separate from TIDAL:

1. **Open in TIDAL ↗** on the deck.
2. In TIDAL, move to the start position shown on the deck.
3. Start TIDAL and the FlipSide timer (`▶ Timer`) together.
4. When FlipSide says so, pause TIDAL yourself.

Pausing or stopping the timer does not pause TIDAL. A `☆` marks an example time that you have not set yet.

Windows and Edge media controls can show the track title on the laptop screen, so keep the laptop screen out of sight.

With the extension installed, *Open in TIDAL* reuses a single TIDAL tab and renames it to **Muziek**, so the tab does not give away the song. Without it, every *Open in TIDAL* opens a new tab showing the song title.

## Local audio (automatic)

For audio files that you are allowed to play, FlipSide starts and stops fragments by itself.

- In *Instellen*, use **Koppel audio…** for one track, or **Hele selectie…** to copy many files at once. You can also put files in the `audio` folder yourself.
- A track is matched by its *Bestandsnaam* (the existing questions expect `01-a.mp3`, `01-b.mp3`, and so on).
- Supported: `mp3`, `m4a`, `aac`, `flac`, `wav`, `ogg`.

The `audio` folder is not committed to Git.

## Creating rounds

In **⚙ Instellen**, open the **Rondes** tab:

1. Press **+ Ronde**, then enter a title and an explanation. Rounds can be reordered, copied and removed here.
2. Choose the type: **Luister goed** (one deck) or **Origineel vs Cover**. The type can only be changed while the round is empty.
3. For a one-deck round, choose what players have to guess: artist, title, film, year or your own field.
4. Choose the **Layout**: **Cassettes** or **Vinylplaten** (spinning records), used on both the quizmaster and the audience screen.
5. Under **Nummers toevoegen**, paste a TIDAL playlist link or track links (one per line), press **Inladen**, select the songs and add them. In an Original vs Cover round the songs are paired in order: original, cover, original, cover.
6. Switch to the **Vragen** tab to check the answers and set the fragments.

### What TIDAL fills in

Pasting a TIDAL track link, here or in the **Vragen** tab, fills empty fields only: artist, title, year and, for titles such as `(From "…")`, the film. It uses TIDAL's public pages, so it needs an internet connection but no login.

- Check the year: it is the release date of that TIDAL edition, which can be a reissue.
- The film is usually not available, and the language never is.
- A playlist must be public. Only the tracks on TIDAL's public embed page are found, which may be limited to the first 50.
- This relies on the layout of those pages, so a TIDAL update can break it.

## Editing fragments

**⚙ Instellen** opens the studio. It shows the answers, so make sure only the audience window is visible to players. Playback in the studio is not sent to the audience.

1. In the **Vragen** tab, pick a question and, in a two-deck round, **A** or **B**.
2. **TIDAL automatic** and **local audio:** press **▶ Luister**, then drag the slider or use the step buttons.
   **TIDAL manual:** open the track, then start the FlipSide clock together with the music. After skipping in TIDAL, type the position and press **Zet klok gelijk**.
3. Press `[` to mark the start and `]` to mark the end. The duration is calculated.
4. Fine-tune with the ±1 and ±5 second buttons, or type values as seconds or `mm:ss`.
5. Press **▶ Test fragment**.

In the studio, `A`/`B`, `Space`, `[`, `]`, `←` and `→` work when no input field has focus.

You can also add, duplicate, delete and reorder questions, and import or export the quiz.

## Data and backups

`FlipSide.json` is the only source of truth. Every change is saved immediately:

- the previous version is copied to `backups\` (the latest 100 are kept);
- the new file is written to a temporary file and then renamed, so a crash cannot leave a half-written quiz;
- if the quiz was changed elsewhere (another tab), the save is refused. Reload the page.

To restore a backup, stop the server and copy the file from `backups\` over `FlipSide.json`, or import it in the studio.

### Format

The original format is kept: an array of questions, each with two tracks.

```json
[
  [
    { "artist": "", "song": "", "link": "", "filename": "01-a.mp3", "start": 45, "duration": 15, "marked": true },
    { "artist": "", "song": "", "link": "", "filename": "01-b.mp3", "start": 30, "duration": 15, "marked": true }
  ]
]
```

Add `"swap": true` to a track to exchange the cassette labels of that question (A becomes Cover, B becomes Origineel), for "guess the original" questions. The tracks themselves stay in place.

An optional `"language"` on a track (for example `"Frans"` on the original) is shown as "Originele taal" after Uncover. It can also be edited in the Studio.

Multiple rounds use this form, and a round selector appears when there is more than one:

```json
{ "version": 2, "rounds": [{ "type": "original-cover", "title": "Ronde 1", "questions": [] }] }
```

Each round needs at least one question. A round can have an `"explanation"`. A `"single"` round has one track per question and lists what to guess in `"fields"`; `movie`, `year` and your own fields (in `extra`) are stored on the track:

```json
{
  "type": "single", "title": "Filmmuziek", "explanation": "Welke film is dit?",
  "fields": ["artist", "song", "movie", "Acteur"],
  "questions": [[{ "artist": "", "song": "", "movie": "", "extra": { "Acteur": "" }, "link": "", "filename": "", "start": 0, "duration": 15 }]]
}
```

A round with `"layout": "vinyl"` shows vinyl records instead of cassettes.

## Development

```powershell
npm test
```

| Path | Contents |
| --- | --- |
| `server.js`, `src\` | Local Express server, JSON storage and TIDAL lookup |
| `public\` | Quizmaster and audience pages (plain HTML, CSS, JavaScript) |
| `public\shared\` | Quiz format and time helpers, used by server and browser |
| `public\js\providers\` | Playback providers |
| `extension\` | FlipSide-Tab browser extension |
| `test\` | Node test runner tests |

- **Add a music source:** add a provider in `public\js\providers\`, register it in `index.js` and add an option to the source selector in `public\index.html`.
- **Add a round type** (for example Who Sampled Who or Music Rebus): register it in `ROUND_TYPES` in `public\shared\quiz-format.js`. Rounds that need more than audio, such as Music Rebus, also need their own rendering.

The quizmaster and audience windows synchronize with `BroadcastChannel`, so both must run in the same browser on the same laptop.
