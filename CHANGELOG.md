# Changelog

All important changes to this project are in this file. Every pull request is one release, and its weight from 1 to 5 says how much nearer it brings us to 1.0.0. Each place of the version holds one digit, as on a counter. After 0.2.1 the count starts again at 0.5.1, because 51 pull requests were merged. So the numbers from 0.0.14 to 0.1.4, and from 0.2.2 to 0.5.3, do not exist.

## [Unreleased]

## [0.9.5] - 2026-12-25

Weight: 1 of 5. 5 to go to 1.0.0.

### Added
- Call a car. You are a person first. The car comes along the street, stops at the kerb, and sounds its horn two times. You walk to it, the door opens, you sit down, and you drive. Get out in front of a building, and go in. G is the key for the car, and H is the horn.
- The bird is a real gull. It beats its wings, glides, leans into a bend, dives, lands on its feet, folds its wings, and walks. H makes it call.
- A lift inside each building. The lobby shows the question and its answers. Each answer has its own floor, with its name, its share, and a view from the windows. Page Up and Page Down go to the next floor.
- The loader has a button for low graphics. The settings can change it later.

### Changed
- The city draws 60 pictures each second on an Apple M1, in each way to look. Before, it drew 36 to 48.
- The city finds its quality once, behind the loader, and keeps it. The sharpness and the shadows do not change while you move, so nothing flashes. All models are ready before the city shows.
- Streets have clean asphalt, a gutter, and one kind of paving. The parks have paved paths with soft corners.
- The building that you point at gets light on its walls and edges, and a soft frame on the ground. The yellow box is gone.
- The buttons for City, Walk, Bird, and Car are larger.
- Your steps are soft, and there are fewer. Other people make no steps.

### Removed
- Bicycles and scooters, also in the traffic.

## [0.9.4] - 2026-12-24

Weight: 1 of 5. 6 to go to 1.0.0.

### Added
- The table view finds a question or an answer while you write. On a wide screen it has a list of the questions.
- The report starts with the main results: the top answer of each question.

### Changed
- The table view shows each question as a card. Each answer has a bar in the colour of its building.
- The flat map shows towers with windows, the share over each tower, and the name of each answer. One row of windows is one floor.
- The bars in the report have the colours of the city.
- Lists look the same in each browser.

## [0.9.3] - 2026-12-24

Weight: 1 of 5. 7 to go to 1.0.0.

### Fixed
- The sound button stopped the whole app on a computer whose sound runs at 48 kHz. Release 0.9.2 had this fault.
- A problem with the sound can never stop the city again.
- The loader cannot stay for ever. If the preparation fails or takes more than 15 seconds, the city shows without it.

## [0.9.2] - 2026-12-24

Weight: 5 of 5. 8 to go to 1.0.0.

### Added
- **A world without an end.** Walk, drive, or fly in any direction, up to 10 km from the city: forests, villages, towns, farms, lakes, mountains, wind, and sun, with country roads between them.
- The keys W, A, S, and D also move the view over the city. Shift is faster. Space goes up, and Command or Ctrl goes down. On foot, Space jumps. Enter goes into the building in front of you.
- A loader with a percent and the time that is left. The city shows when it is complete.
- Settings has a switch for each kind of sound: traffic, people, nature, machines, and steps.
- You cannot walk or drive through things any more. Cars, trams, and trains stop before they reach you.
- Your car has a real engine, brakes, grip, and a hand brake (Space). Its wheels turn and steer. You can leave the road.

### Changed
- The city is sharp from the first picture. It also stays sharp while you turn it, walk, or drive. Before, a computer with a large screen showed 30% of the pixels.
- One picture takes about half of the time. Things that are far away have fewer triangles, and one ready picture replaces much of the pattern code.
- The bottom bar shows City, Walk, Bird, and Car, in every view. The replay is at the top right. One click on the sun or the moon changes the theme. The note about the floors is less solid.
- The outer corners of the city are round bends. The paths of a park lead only to a street or to the next park.
- Trees have more leaves and full crowns. The river flows, the lake has waves, and the fountains run.

### Removed
- The drone and the bike.

### Fixed
- Sound clicked when things moved. The cause was the 3D sound filter of the browser.
- A busy square had the steps of each person. Now it has one murmur, and only a person beside you has steps.
- Your own car always had its simple model.
- Thin bright lines on clothes, dotted lines on roads, and grass that came through a bridge.

## [0.8.7] - 2026-12-24

Weight: 3 of 5. 13 to go to 1.0.0.

### Added
- On a phone, Share opens the share sheet, so you can send a city with WhatsApp, email, or another app.
- Settings has "Report a problem". You write what went wrong, and GitHub opens with your text. Nothing is sent before you send it there.
- Each translation says that a computer made it.
- "Group into themes" has the label "Beta".

### Changed
- A city file with every response opens at once. Before, it stopped at "Review columns".

### Fixed
- The link on the error page opens a form with the report in it. Before, you had to copy the report by hand.

## [0.8.4] - 2026-12-24

Weight: 3 of 5. 16 to go to 1.0.0.

### Added
- A shared file opens as you saw the city: the same open question, the same side, day or night.
- The Share window has a Cancel button. It also gives the address of the app and the steps for a computer or a phone.

### Fixed
- In Safari, a held arrow key could stop the app with an error.

### Security
- The view in a file is checked, as the data is. A wrong view is ignored. A file with only the results never names a question that it leaves out.

## [0.8.1] - 2026-12-24

Weight: 3 of 5. 19 to go to 1.0.0.

### Security
- A small file with a strange date, a huge rating, or a workbook that grows to gigabytes can no longer freeze the app.
- The picture of a question follows the same privacy rules as a shared city. Before, it could show the exact lowest and highest number.
- A file with only the results no longer shows the place, the number, or the reason of hidden answers.
- "Delete" in "My cities" also deletes the copy that opened on your next visit.
- Take the tick away from "Keep the key", and the key is deleted at once.
- Before you share results again, the app tells you what two files can show together.

### Added
- A page for errors, with a report that you can read and send. It has no text of your survey.

## [0.7.8] - 2026-12-24

Weight: 4 of 5. 22 to go to 1.0.0.

### Added
- A list of the keyboard keys: press "?", or open it from the menu.
- The left and right arrows turn your head when you walk or fly a drone, so you do not need a mouse.
- A screen reader hears which building you are beside when you walk.

### Fixed
- The keyboard stays where you were. After a report, a picture, a walk, or a replay, the focus goes back to the button that you used.
- With the table view open, the keyboard no longer reaches the buttons behind it.
- In the high contrast mode of Windows, switches, bars, and chosen buttons show their state again.
- Links in the privacy and terms pages have a line under them.

## [0.7.4] - 2026-12-24

Weight: 2 of 5. 26 to go to 1.0.0.

### Added
- A picture of one question for social media, with one click in its panel: the building, the answers, and their shares. A phone opens its share sheet.
- The picture leaves out answers of fewer than 3 people, and says so.

## [0.7.2] - 2026-12-24

Weight: 5 of 5. 28 to go to 1.0.0.

### Added
- Compare two surveys, such as last year and this year. Choose the older one from "My cities" in the menu.
- A list shows the answers that changed clearly, the biggest change first. Small differences that can be chance are left out.
- The panel of a question marks the older share of each answer. Thin lines in the city show the height that it had.

## [0.6.7] - 2026-12-24

Weight: 4 of 5. 33 to go to 1.0.0.

### Added
- A card for the first visit says what the city is, and leads to your own survey.
- A grid question, such as "How good was it? [Food]", becomes one district with its own title. Each row is a building.
- The import reads checkbox answers with ";" between them, and the points of a quiz ("3 / 5").

### Fixed
- A choice with a comma in it, such as "Yes, always", was cut into two answers.
- A column of links to files is no longer a question.

## [0.6.3] - 2026-12-24

Weight: 5 of 5. 37 to go to 1.0.0.

### Added
- A stick for the left thumb when you walk, fly, or drive on a touch screen. Push it far to run. The right thumb looks around.

### Changed
- An upright phone has a wider view in the streets and in the rooms.
- A tap on the small map goes to the nearest block, so you do not need a good aim.

### Fixed
- On a phone on its side, an open question covered the buttons at the bottom, and the last items of the menu were out of reach.
- The help on a touch screen talked about keys. Now it talks about thumbs.

## [0.5.8] - 2026-12-24

Weight: 4 of 5. 42 to go to 1.0.0.

### Changed
- Phones and computers with no graphics card draw less than half of the triangles. Far things have a simple shape there, and near things have every detail.
- A computer with no graphics card shows the city sooner. It draws one picture at the start and not many, and its sky light is simple. Glass and metal have no reflections there.
- Every computer makes the light of the sky once at the start, and not two times.

### Fixed
- The city could stand still for the first minute on a good computer, because a few pictures were slow while the page loaded.

## [0.5.4] - 2026-12-23

Weight: 3 of 5. 46 to go to 1.0.0.

### Changed
- Each release has a weight, and the weight says how much nearer it brings us to 1.0.0.
- On a slow computer, the replay takes longer and shows each step. Before, it could skip to the end.
- Safari on a computer with no graphics card now gets the light city too. Before, each picture there could take six seconds.
- In the studio, a held arrow key no longer causes an error in Safari.
- On a very slow computer, the sky changes at once when you choose day or night.

### Removed
- The hidden parts for a Pro plan. Form City sells nothing now.

## [0.2.1] - 2026-12-23

### Added
- A report to print or to save as a PDF: the city, and one block for each question with its numbers.
- Two more samples to try: a course and an event.
- The parts for a Pro plan are ready: a licence key, your own logo and colour, pictures in 4K, and longer videos. They show when the shop opens. Everything that was free stays free.

### Changed
- The samples are in the first step of the import.

## [0.2.0] - 2026-12-23

### Added
- The app opens with no internet after the first visit, and you can install it on a computer or a phone.
- Pages for privacy and for the terms, in plain words.
- A map of the site for search engines.

### Changed
- Form City has its own icon.

## [0.1.9] - 2026-12-23

### Added
- The city has a full sound system. You hear what is near the camera, from its own direction: cars, the tram, the train, fountains, people who talk and walk, birds, dogs, wind turbines, and the building site with its digger, hammers, crane, and mixer.
- The sound changes with the place and the movement. High up there is wind and a soft hum. A fast flight has more wind. A room is quiet, and the street stays outside. Nights have crickets, and rain sounds like rain.
- A button for the sound in the toolbar, and a volume in the settings. Sound is off until you turn it on. It uses no sound files.

## [0.1.8] - 2026-12-23

### Added
- A building site beside the country road. A digger digs, a truck takes the earth away, a mixer brings concrete, a bulldozer moves earth, and a crane lifts each floor. Workers with hammers finish the house. Then it comes down, and the next one starts.
- A new city now builds itself with cranes, scaffold, diggers, and trucks at every site.

## [0.1.7] - 2026-12-23

### Added
- The land outside the city is full of life: a village with houses of seven sizes, shops, a school, a hospital, a church, a mosque, a stadium, farms, a mill that turns, wind turbines, solar panels, a factory, and a data centre.
- A road to the south, a second street, and a way to the door of every building. Traffic drives on both country roads.

### Changed
- Far trees, cars, and lamps have a light form, so the bigger world stays quick.
- The legend says that everything outside the city is decoration.

## [0.1.6] - 2026-12-23

### Added
- Graphics like a game: soft shade in every corner, light rays in the air, reflections in wet streets, water, and glass, and a glow round lamps at night.
- Sharp shadows close to you. The shadows follow the place that you look at.
- A setting for the graphics: automatic, best, or simple. Automatic turns the extra work off on a slow computer.

### Changed
- The sun stands lower, so shadows are longer. Nights show more of the city.
- The site has 180 kB less code: two decoders that no page used are gone.

## [0.1.5] - 2026-12-23

### Added
- The app has 35 languages, from Arabic to Vietnamese. It starts in the language of the browser, and the settings change it. Every language has every text, the right plural forms, and its own numbers and dates.
- Arabic, Persian, Urdu, and Hebrew run from the right, and the camera leaves room for the panel on the left.
- Keys such as M and F work on a keyboard with other letters.

### Changed
- The import shows the types of a question as words, such as “Several answers each”.
- Signs in Japanese, Chinese, and Thai break between words.

## [0.0.13] - 2026-12-23

### Added
- The app reads surveys in 35 languages. It leaves out the small words of each language, so the common words of an answer are real subjects. Japanese, Chinese, and Thai have no spaces, and they work too.
- Titles such as “Marca temporal”, “Correo electrónico”, and “氏名” are known. Columns with an email, a phone number, or a name stay out of a shared file in each of these languages.
- Dates such as 28/02/2026 and 28.02.2026, with a time in many languages. When a column does not show which number is the day, the app says so and does not guess.
- Numbers with a decimal comma (4,5), and digits of every script.

### Fixed
- Words in Hindi and Bengali were cut at their vowel signs.
- A date question with 28/02/2026 had no bars.

## [0.0.12] - 2026-12-23

### Added
- Sort by hand: read every written answer and put it in a group, such as Approve, Neutral, or Reject. Make your own groups, use the number keys, and go back one step. It needs no key and no internet.
- A guide for the owner: what the project needs, why, and what it changes (`docs/OWNER-GUIDE.md`).

### Changed
- Every pull request is one release. The merge makes the tag and the GitHub release by itself.

## [0.0.11] - 2026-12-23

### Added
- Themes for written answers: Claude groups them into 3 to 8 themes, with your own key. The app shows the exact text first, takes out contact details, and sends nothing before you agree. You can rename, merge, and split themes.
- Share only the results: a file with counts and shares, and no response, name, or written answer. It is now the first choice.
- Save video: the camera flies round the city and the film goes into a file.
- Flat map: the same city as a drawing, for a browser with no 3D or a weak battery.
- Looks with one click: full, minimal, night city, and print.
- One table with both questions of a comparison.

### Changed
- Import opens every kind of file, also a `.formcity` file. "Open file" and "Save file" are gone from the menu, because Import and Share do the same.
- "Map", "Invert look", and "Always run" are gone from the screen. The key M shows the city from above.

### Fixed
- A long detail panel ends at the edge of the screen, and it no longer moves the page.
- A `.formcity` file keeps its count scale when someone opens it.

## [0.0.10] - 2026-12-23

### Added
- Roofs of real buildings: a helicopter landing place, a pool, a bar, a farm, solar panels, water tanks, a sport court, a running track, a cinema, a park, a phone mast, an observatory, a clock tower, and more. Neighbours never have the same one.
- New roof shapes: a Paris mansard, a Dutch stepped gable, and a New York spire.
- New walls: glass curtain walls, concrete with ribbon windows, painted render, and limestone. Fire escapes, planted balconies, and round stairs.
- Land around the city: a river with three bridges, a country road, a railway with a train, a tram, a lake with boats and a lighthouse, farm fields, and hills.
- Weather in the settings: clear, rain, snow, or autumn. It is only a look.
- You see your own steering wheel or handlebar when you look out of the car or the bike.

### Changed
- The city moves all the time: cars, people, the tram, and the train. A switch in the settings stops it, and reduced motion always does.

## [0.0.9] - 2026-12-23

### Added
- Walk, fly a drone, fly as a bird, drive a car, or ride a bike through the city. A small map shows where you are.
- Go inside a building: a lobby with the question, then one room for each answer with its number on the wall.
- People stand for answers. The legend says how many answers one person is. They walk from the street to the answer they chose.
- Present mode shows the questions one at a time for a talk. Save image makes a PNG with the title and the scale.
- My cities keeps every imported survey on the device, with rename, copy, and delete with undo. An import no longer replaces the last city.
- Settings: share or count, trees, people, sound, movement, and a plain look for reports.
- Compare two questions in one panel.
- Date questions show answers per day, week, month, or year. Text questions show their most common words as buildings.
- A 3D studio for the developer at `/studio`: one asset at a time, with day, night, colours, wireframe, and a person for scale.

### Changed
- A computer with no graphics card gets a light city: small shadows, fewer people and trees, and no opening animation.
- The screen shows four icons and one bar for the camera. Everything else is in one menu.
- Buildings, streets, trees, cars, and people are realistic, with sun shadows, reflections, and rooms behind the windows.
- Bars in the panel have the colors of the towers. Point at one, and the other lights up.
- On a phone, the panel follows the finger and stops at three heights.
- During a replay, scaffolds and cranes stand where answers still grow, and words are counted at each step.
- The app shows a real city. Each question is a block with streets, sidewalks, crossings, lamps, and trees around it.
- The height of an answer picks its model: a house, an apartment block, a tower, or a skyscraper.
- One row of windows is one floor. At night, the lit windows show the share of the answer.
- Districts stand in compact blocks with parks between them, so the city fills the first view.
- A building that is not in focus turns pale and keeps its shape.
- The app has the sky, the stars, and the moon of the home page. The ground has no square edge.

### Fixed
- During a replay, one person always stands for the same number of answers.
- Escape leaves present mode in full screen. The browser takes the key there, so the page now listens for the end of full screen.
- On a phone, an open building no longer hides the city behind panels. The camera keeps the building in the free part of the screen.
- The toolbar no longer runs under the detail sheet. A long question stays on one line in the breadcrumbs.
- The arrow keys work from the city and from a district. They enter the first or the last building.

## [0.0.8] - 2026-12-22

### Changed
- Buildings have three facade styles, shops and doors on the ground floor, parapets, set-back crowns, rooftop plant and antennas. Windows show blinds, curtains, plants, screens, people, air conditioners and flower boxes.
- The map follows Manhattan. The city is a long island between two rivers with a bridge on every fifth street. Midtown has dense towers, the Empire State Building and the Chrysler Building. One World Trade stands in the Financial District to the south. Central Park lies to the north, with a reservoir. Lower boroughs lie across each river. The island runs on forever to the north and south.
- Each park is one lawn of at least three by three blocks, with no roads inside. Parks have paths, lamp posts, benches and new tree models.
- The air is clear, so the horizon shows from above, and the camera zooms out far enough to see it. Only the last blocks fade into the sky.
- The rivers and the reservoir have moving swells, foam at the shore, and stone banks. The rivers flow.
- Cars have a body, glass, mirrors, door lines, wheels, lamps and bumpers, in three kinds: sedans, SUVs and buses. People have faces, hair, shoulders, arms with hands, trousers and shoes, and some carry a bag or wear a cap. Dogs walk on leads beside some of them. Birds fly in from off the screen when day comes, and each flock flies its own path.
- The moon follows the real near side: the seas and the bright crater Tycho with its rays are at their real places. By day the sun is a soft glare.
- A plane tows a banner that reads "Form City is opening soon". A click on the plane or the banner opens the demo.
- The "i" in "big" is a tower. The full stop of the headline is the GitHub mark, which links to the repository.
- The home page shows the headline. The top bar and the status tag are removed.
- A browser that draws 3D with the processor, with no graphics card, also gets the still picture.

## [0.0.7] - 2026-12-20

### Fixed
- The city stays still when the opening ends, and the far end of the ground fades into the sky.

## [0.0.6] - 2026-12-20

### Changed
- The home page is a 3D city at night. The camera flies in while the towers rise. Streets have asphalt, lane marks, crossings, tiled sidewalks and street lamps. Cars drive with head and tail lights, and people walk on the sidewalks.
- A tower crane lifts glass panels from a stack and sets them on a tower. After four panels, the tower grows by one floor.
- The city has no edge. Blocks are made around the camera from their coordinates, so travel in any direction shows new streets, buildings, parks, cars and people. The ground, lamps and traffic follow the camera.
- Building sites are fewer, one in about fifty blocks. Each has a crane, and most have a digger or a truck. The building going up has no glass and no lights.
- Camera: scroll zooms toward the pointer, double-click flies to a place, W A S D builds up speed and glides to a stop, Shift goes faster, Space and C go up and down. "Move around" flies down to walk the streets at eye height with a stepping bob, and the same button, "Fly up", flies back.
- The pointer lights windows after the city has moved. Before this fix, it stopped working once the camera had travelled.
- The headline sits closer to the top of the screen.
- Windows open and close by themselves, each on its own clock, with a short fade.
- The window under the pointer lights up: one or two windows at a time.
- By day there are birds in the sky and about seven times as many cars, thickest near the camera. The birds are gulls and dark birds with a body, head, beak, tail and long swept wings that beat and glide. Cars keep a gap, queue at red lights and move off on green. Traffic signals show at the crossings near the camera.
- People walk the sidewalks with swinging arms and legs.
- About one block in twenty is a building site, along the whole city. Each has a low building going up, a tower crane that turns and swings a load, an excavator that digs, a dump truck that tips its bed, a soil pile and traffic cones. Cranes show a blinking red light at night.
- Trees line the sidewalks of every road, with round and pine shapes, and a few turn orange. Parks have more trees.
- One button, "Move around", appears eight seconds after the city has loaded. No other buttons show on the home page.
- Click the moon, or press M, and it becomes the sun: the city turns to day. Click the sun to return to night.
- Visitors can travel the city: drag to turn, right-drag or arrow keys to move, scroll to zoom, W A S D to walk, Q and E to turn. The key hints at the bottom are gone.
- With reduced motion, the home page draws one still frame and redraws only when the pointer moves.
- The home page loads the 3D scene after the page is readable. A browser without WebGL shows the sky and the headline.
- Inter is the font for the whole site. It is self-hosted and loads only the subsets a page uses. Arabic text uses the system Arabic fonts.

### Removed
- The font lab (the Fonts button) and the 15 other fonts. Their `@fontsource` packages and `scripts/gen-font-css.mjs` are gone.
- The home page footer with its links and the version number, the long description, and the "Where it stands" list.

## [0.0.5] - 2026-12-18

Maintenance release. One dependency patch and tooling changes. The app behaves as in 0.0.4.

### Changed
- `@threlte/extras` is 9.23.2. The release fixes `TransformControls`, which the app does not use yet.
- typescript-eslint is 8.76.0.
- pnpm now refuses to run on a Node version below 24 (`engineStrict`). Run `nvm use 24` first.
- The browser tests wait up to 30 seconds for hydration and 15 seconds for the palette. This removes two flaky failures under load. `E2E_PORT` moves the test server to another port.
- The roadmap status block describes the state on 2026-12-18.

## [0.0.4] - 2026-12-18

Security hardening from the 2026-12-18 review (pull request 30). The app now sends a Content-Security-Policy and security headers, and every import path has size limits.

### Added
- Content-Security-Policy and security headers: the build writes `build/_headers` with hashes of the real inline scripts. It sets `frame-ancestors 'none'`, `form-action 'none'`, `nosniff`, a referrer policy, and a permissions policy. The `connect-src` list holds only the telemetry hosts given at build time.
- Dependency audit workflow (`.github/workflows/audit.yml`): weekly and on `main`. On a pull request it reports and does not block.
- Security documents: a threat model and a best-practices report in `docs/security/`.

### Changed
- Import limits are the same for every source: 10 MB of data, 100,000 rows, 500 columns, and 10,000 characters in one cell. A file that someone sends is refused with a clear message. A project that the app saved itself always reopens.
- XLSX import stops reading a sheet at the row limit. A workbook that claims a huge range reads only its real cells.
- GitHub Actions are pinned to commit SHAs. `@types/node` is pinned to 24.

### Fixed
- `pnpm lint` no longer reads old `.wrangler` build output.

## [0.0.3] - 2026-12-18

Since v0.0.1: the app now has the full import wizard, 3D explorer, table view, and timeline replay. It saves on the device and in `.formcity` files. It has day and night themes, archetypes, a command palette, and a landing page. You share a city by sending its file.

### Added
- Share by file: the Share button opens a dialog with three steps and a warning. Download the `.formcity` file, send it by email or chat, and the other person opens it with Open file. Tests cover the dialog, the file, and opening it in a fresh browser.
- Open file button and drag and drop: drop a `.formcity`, CSV, or XLSX file anywhere on `/app`. A text hint shows while you drag. A bad file shows the same error as the import wizard.
- Font lab: a Fonts button on the home page and the app. Pick an interface font and a heading font from 15 open-licence fonts and see the change live. Each font loads from this site only when you pick it, so the first page load downloads no font. The choice stays on your device. `FONT_LAB` in `apps/web/src/lib/fonts/config.ts` turns the lab off.
- What's new page (`/changelog`): it shows this file as release notes, with the app version. The home page footer links to it.
- License: PolyForm Noncommercial 1.0.0, the same terms as Classroom Quick Downloader.
- Security policy (`SECURITY.md`) with private vulnerability reporting, Dependabot, and issue templates.
- Accessibility test with axe on the home page, the app, the table view, and the import wizard. Visual snapshot tests of the city overview and one building (Chromium only).
- CI runs the browser tests on Chromium, Firefox, and WebKit.
- Under-construction home page (`/`): a skyline that rises floor by floor, a sun by day and a moon by night, and a short build log. A quiet footer link and the crane hook open the early demo at `/app`. No WebGL on the home page.
- The 3D view fails safe: with no WebGL, the landing page and app show a text note instead of an error page. Table view still works. The app carries `noindex`.
- Landing page at `/`: one sentence, a sample city, three steps, and the privacy promise. The button opens the app. The sample city is drawn once and draws no frames when idle. Page has title, description, Open Graph tags, and a canonical link. E2E tests cover render, button, tags, old-link redirect, and idle frames with reduced motion.
- Command palette (`Ctrl+K` or `Cmd+K`) on the app. It searches districts, questions, and answers, and runs actions: import, open file, save file, share, table view, theme. Enter selects through the explorer, so the URL fragment and camera follow. Ranking is a pure function with unit tests.
- Right-to-left support: all labels from user data use `dir="auto"`, counts stay left-to-right, and the font stack ends with Arabic system fonts. No font download. E2E test with the Arabic fixture.
- Monitoring (`apps/web/src/lib/telemetry/`, `docs/ops/monitoring.md`). Errors go to Sentry and four product events go to PostHog. It is fully off unless `PUBLIC_SENTRY_DSN` or `PUBLIC_POSTHOG_KEY` is set at build time, and it honors Do Not Track. A scrubber removes the URL fragment, the query, share ids, error messages, and all other text. It has no new dependency: two small `fetch` senders replace the vendor SDKs.
- Worker logs: moved to the `production` branch with the Cloudflare share engine.
- Top words for text questions (`apps/web`): the detail sheet and the table view list the most common words with count and share. They show only on the owner's device.
- M6 spec `docs/specs/ai-themes.md` and AI threat model `docs/security/threat-model-ai.md`. No code yet.
- Owner notes, prototype session notes, and a business overview in `docs/`.
- `AGENTS.md` that points all agents to `CLAUDE.md`.
- Agent tooling: beads task list (seeded from `docs/PLAN.md` section 12), Floorplan map, graphify code index. See `docs/WORKFLOW.md` and ADR-0004.
- `docs/ROADMAP.md`: order of work to v0.8.0. Beads holds 138 issues: milestone epics, tickets, the validation gate, and the Q1–Q10 decisions.
- Monorepo scaffold: `apps/web` (SvelteKit, Tailwind, Threlte empty canvas), `packages/core`, `packages/city` (seeded `mulberry32` RNG). Lint rules enforce the pure-package and no-`Math.random()` rules.
- CI workflow (lint, typecheck, test, build, E2E), Playwright smoke test, synthetic fixtures with a generator, ADR-0001 to ADR-0003.
- Data core (`packages/core`): `parseTable` (CSV, TSV, pasted cells, BOM, quotes), `buildDataset` (meta columns, type detection, sections, user overrides), `aggregate` (counts, shares, stats, long tail). 44 unit tests, 99 percent statement coverage, gate at 90. Fixture pipeline tests with snapshots.
- City engine (`packages/city`): `generateCity` turns aggregates into a plain-JSON `CitySpec` (districts, buildings, floors, legend). It is deterministic, and appending a question or a section moves no other building. Includes `childSeed`.
- 3D scene (`apps/web`): the home page renders the sample cafe city with one instanced mesh, per-district colors, an orbit camera, and a text summary for screen readers.
- Explorer (`apps/web`): hover tooltip with exact counts, click a tower to enter its building, breadcrumbs, a detail sheet and legend, Esc to go up, arrow keys between buildings, and a URL fragment per level (`#district-2/question-5`). The camera flies to the selection, and everything else fades. Draw calls are counted and checked against the 150 budget.
- Import wizard (`apps/web`): choose a CSV or paste cells, review the detected type of each question and fix it, set questions per district, then build the city. Errors show as text. Files stay on the device.
- The import wizard parses and analyzes in a Web Worker. Measured with the browser long-task API on the 10,000-row file: before, long tasks of 96 ms and 217 ms on the main thread; after, none.
- Persistence: the last project is kept in IndexedDB on the device and restored on reload. "Save file" writes a versioned `.formcity` JSON file, and the wizard opens one. Both are validated as untrusted input.
- Table view: every question as a real table (caption, column and row headers, exact counts and shares), a way back to the city, and Esc to close. It is the equal non-3D view that PLAN 8.4 asks for.
- Archetypes (phase A): each question gets a family (from its kind) and a tier (from its size), such as `residential.tower`. Towers get roofs, bases, and stepped or tapered bodies built from simple parts, in 4 instanced meshes. Text and date questions show as a ground slab. Tests prove that a shape never changes a floor count. `CitySpec` is version 2. See ADR-0005.
- Day and night: one Theme button (system, day, night) sets the page theme and the sky together. Night has dark panels, a gradient sky with stars, moonlight, and a faint warm glow in the towers. The change is a dusk animation that jumps with reduced motion. The choice is saved on the device, applied before first paint, and a bad stored value is ignored. Overlay text meets WCAG AA contrast (4.5:1) in both themes, checked in the browser.
- `pnpm lint` fails if pnpm adds a release-age gate exclusion.
- Timeline replay (fc-5z6.1): when the data has a timestamp column, a slider and a Play button replay the responses in time order. Core reads Google Forms text (`2026/03/01 10:00:00 AM GMT+2`), ISO 8601, and Excel serial numbers. A bare date has no zone, and a zone must be within 14:00. A time with no zone counts as UTC, and times show as UTC. Rows with no readable time are counted, shown in the panel with the readable formats, and left out. If no row is readable, the panel shows only that notice. No lot, shape, or seed moves, and only floors change. Share-mode floors use the whole answered count, so a building never loses a floor. The count scale keeps one value for the whole replay. Each step adds only the new responses: on 10,000 rows a step takes well under 4 ms. Play runs only while playing, so a paused page draws no frames. With reduced motion there is no Play button and the slider jumps. Published snapshots never hold timestamps, and a test checks it. Sun and moon that follow the dates are not built yet.
- `scripts/tools.sh`, pull request template, and `.editorconfig`.

### Changed

- The app moved from `/` to `/app`. Old links such as `/#district-2/question-5` redirect to `/app#district-2/question-5`.
- `docs/PLAN.md`: `Q3` is decided. The repository is public from the start.
- The 2D interface uses one set of design tokens. Buttons are 44 px on touch screens, all controls show one focus ring, dialogs open with a short fade, and errors show an icon and text, not colour alone.
- The home page copy is plain and true, and the status list says what works today.
- Privacy rules (kept in `packages/core` for later sharing): hidden answer counts can no longer be worked out from visible counts, statistics are left out when an answer is hidden, and a median needs 10 answers. Number questions get bins that fit the range of the data, so years and ages show distinct labels.
- IndexedDB saves report success only after the browser commits them.
- `docs/PLAN.md`: `Q5` is decided (lit windows show the share of answers at night). `Q8` is decided (Arabic UI comes in a later release).

### Fixed

- After a bad `.formcity` file, the Next button in the import wizard stayed disabled. It now works again.

### Removed

- Publish by link, the Worker, D1, the shared page at `/c/{id}`, the live end-to-end test, and the `e2e-live` CI job. They live on the `production` branch.

## [0.0.1] — 2026-12-11

### Added

- Single-file prototype (`prototype/v0.0.1/index.html`), built with Three.js.
- Sample café survey with 248 made-up responses, 12 questions, and 4 sections.
- Import from CSV, TSV, XLSX, and pasted spreadsheet cells. Drag and drop is supported.
- Question type detection: choice, checkboxes, scale, number, and written answers (top words).
- City layout: sections are districts, questions are buildings, and answers are towers of stacked floors. Height equals the share of answers.
- Orbit, pan, and zoom camera. Click a building to fly in and open a detail panel with exact counts.
- Table view as an accessible alternative to the 3D view.
- Light and dark themes from the system setting. Reduced-motion support.

### Known limits

- No saving, no sharing, and no live link to Google Sheets. (Saving and sharing came later, in the app.)
- Mobile touch input was not tested.
- XLSX import was not tested with a real file. (The app now covers it with an end-to-end test on a real workbook.)
