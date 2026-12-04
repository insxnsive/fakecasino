# FakeCasino ChatGPT Image Prompt Book (Neon Mirage / Fortune Overdrive)

All art is original and fictional. Play money only (F$). Do not copy any real game's mascots, logos or names. Style for every asset: hyper-glossy 3D casino icon render, thick gold bevels, saturated jewel colors, hot rim light, soft inner glow, huge exaggerated proportions, clean readable silhouette, no text except where stated, no watermark.

Automated pipeline: the 4 sheet prompts below are run by `openbot.generate_image` (model `gpt-image-2.6`, aspect `1:1`, resolution `1K`), then `process_sprites.py` slices each grid cell and keys out the flat background to alpha. Manual use: paste a sheet prompt into ChatGPT image generation, save as the named raw sheet file in this folder, then run `python process_sprites.py`.

Chroma rules: Sheets 1, 3 and 4 use a flat `#00FF00` background. Sheet 2 uses flat `#FF00FF` because it contains a green emerald that would be eaten by a green key. No asset may use the key color on its body. Each cell must have wide empty margin around the subject, no cast shadows on the background, no floor, no gradient background.

## Shared prefix (prepend to every prompt)

Hyper-glossy exaggerated 3D casino game asset, thick gold bevel edges, saturated jewel colors, strong rim light, soft glow, chunky cartoon proportions, crisp clean edges, centered, no watermark, no extra text.

## Sheet 1: raw-sheet-mascots.png (2x2, background #00FF00)

Prompt:
A perfect 2x2 grid sprite sheet on a solid flat pure green (#00FF00) background, four equally sized square cells, each subject centered with generous empty green margin, no borders, no grid lines, no shadows on the background. Hyper-glossy exaggerated 3D casino mascot renders, thick gold bevels, strong rim light. Top-left: a chubby, jolly orange lucky tiger in a red and gold jacket and gold sunglasses, laughing, holding a fan of red lucky envelopes. Top-right: a glowing-eyed thunder god king with a white beard and a golden laurel crown, hurling a crackling golden lightning orb in one hand. Bottom-left: a cute chibi astronaut with a small flowing orange cape and a glossy white and blue helmet with glowing visor, flying diagonally upward with a golden jet trail. Bottom-right: a sleazy neon cyberpunk loan shark in a pinstripe suit with a shark-fin hat and gold teeth, holding a thick stack of play-money bills. Do not use green on any subject. No text.

Cells to files: mascot-tiger.png, mascot-zeus.png, mascot-spaceman.png, mascot-loanshark.png.

## Sheet 2: raw-sheet-slot-symbols.png (3x3, background #FF00FF)

Prompt:
A perfect 3x3 grid sprite sheet on a solid flat pure magenta (#FF00FF) background, nine equally sized square cells, each icon centered with generous empty magenta margin, no borders, no grid lines, no shadows on the background. Hyper-glossy exaggerated casino slot symbols, thick gold bevels, strong highlights. Row 1: a large faceted blue diamond gem; a large green emerald cut as a triangle; a large purple amethyst gem. Row 2: a golden hexagon coin with embossed star; an imperial golden crown with red velvet and jewels; a sacred golden hourglass with glowing sand. Row 3: a lucky red envelope pouch tied with a gold cord and a gold coin charm; a round gold emblem showing a roaring tiger face with the word WILD on a banner; a round gold emblem showing a lightning bolt and a spiral with the word SCATTER on a banner. Do not use magenta or hot pink background-like colors on the icons.

Cells to files, row by row: sym-diamond.png, sym-emerald.png, sym-amethyst.png, sym-goldhex.png, sym-crown.png, sym-hourglass.png, sym-envelope.png, sym-wild.png, sym-scatter.png.

## Sheet 3: raw-sheet-vfx-badges.png (2x2, background #00FF00)

Prompt:
A perfect 2x2 grid sprite sheet on a solid flat pure green (#00FF00) background, four equally sized square cells, each emblem centered with generous empty green margin, no borders, no grid lines. Over-the-top 3D bevel gold casino celebration emblems, hyper-glossy, glowing. Top-left: a flaming gold medal with the text BIG WIN. Top-right: a diamond-encrusted trophy emblem with the text MEGA WIN. Bottom-left: an exploding treasure chest overflowing with gold coins and sparks with the text GIGA JACKPOT. Bottom-right: a rainbow neon arcade crest with pachinko balls and the text PACHINKO FEVER. Text must be spelled exactly as given. Do not use green on any emblem.

Cells to files: badge-big-win.png, badge-mega-win.png, badge-giga-jackpot.png, badge-fever.png.

## Sheet 4: raw-sheet-crash-plinko.png (2x2, background #00FF00)

Prompt:
A perfect 2x2 grid sprite sheet on a solid flat pure green (#00FF00) background, four equally sized square cells, each object centered with generous empty green margin, no borders, no grid lines. Hyper-glossy exaggerated arcade game props. Top-left: a glowing pink cratered planet with golden rings orbiting it. Top-right: a cartoon arcade spaceship explosion, a bright orange and yellow fireball cloud with debris and sparks. Bottom-left: a hyper-glossy neon magenta energy sphere (plinko ball) with a white specular highlight and a soft glow. Bottom-right: an ornate golden pachinko gate ornament (a wide gold bumper arch with jewels and small lights). Do not use green on any object.

Cells to files: prop-planet.png, prop-explosion.png, prop-plinko-ball.png, prop-fever-gate.png.

## Individual prompts (for re-rolls of a single asset)

Use: "[Shared prefix] A single [subject] centered on a solid flat #00FF00 background (or #FF00FF for green subjects), 1:1, wide empty margin, no shadow on background."

| File | Subject |
|---|---|
| mascot-tiger.png | chubby jolly orange lucky tiger, red and gold jacket, gold sunglasses, holding red lucky envelopes |
| mascot-zeus.png | glowing-eyed thunder god king, white beard, golden laurel crown, hurling a golden lightning orb |
| mascot-spaceman.png | cute chibi caped astronaut flying upward with a golden jet trail |
| mascot-loanshark.png | neon cyberpunk loan shark in pinstripe suit holding a stack of play-money bills |
| sym-diamond.png | large faceted blue diamond gem |
| sym-emerald.png | large green emerald cut as a triangle |
| sym-amethyst.png | large purple amethyst gem |
| sym-goldhex.png | golden hexagon coin with embossed star |
| sym-crown.png | imperial golden crown with red velvet and jewels |
| sym-hourglass.png | sacred golden hourglass with glowing sand |
| sym-envelope.png | lucky red envelope pouch with gold cord and coin charm |
| sym-wild.png | round gold emblem with roaring tiger face and WILD banner |
| sym-scatter.png | round gold emblem with lightning bolt, spiral and SCATTER banner |
| badge-big-win.png | flaming gold medal with text BIG WIN |
| badge-mega-win.png | diamond-encrusted trophy emblem with text MEGA WIN |
| badge-giga-jackpot.png | exploding treasure chest with gold coins, text GIGA JACKPOT |
| badge-fever.png | rainbow neon arcade crest, text PACHINKO FEVER |
| prop-planet.png | glowing pink cratered planet with golden rings |
| prop-explosion.png | cartoon arcade spaceship explosion fireball cloud |
| prop-plinko-ball.png | hyper-glossy neon magenta energy sphere |
| prop-fever-gate.png | ornate golden pachinko gate ornament with jewels |

## Fallback

If any generation fails, `process_sprites.py --fallback` renders a glossy procedural PNG and an SVG for every asset ID, so the game never has a missing image.
