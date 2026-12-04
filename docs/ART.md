# Art

Every image in `apps/app/public/art/` was rendered for Hearby on our own GPU (NVIDIA T4) with
**Stable Diffusion XL 1.0 base** (Stability AI, CreativeML Open RAIL++-M licence, commercial use allowed), then cut out
with `rembg` (isnet-general-use) and saved as WebP. No stock images, no photos of people.

| File | Prompt (short) | Seed |
|---|---|---|
| tap.webp | chrome kitchen tap with a blue water droplet | 11 |
| bulb.webp | glowing warm yellow light bulb | 29 |
| hammer.webp | claw hammer, wooden handle | 29 |
| radio.webp | vintage handheld CB radio microphone, lime button | 29 |
| antenna.webp | radio antenna mast sending signal waves | 29 |
| scooter.webp | small orange scooter | 29 |
| toolbox.webp | red metal toolbox | 29 |
| house.webp | small house with a lit window and a blue door | 29 |
| pin.webp | glossy blue map pin | 29 |
| star.webp | glossy golden star | 11 |
| wrench.webp | steel wrench | 29 |
| street.webp | aerial Indian neighbourhood, rooftops, curved horizon | 41 |
| map.webp | minimal top-down street map, no labels | 41 |

Full prompts, settings (26 steps, DPM++ Karras, guidance 6, 1024 px) and the cut-out step: [art-render.py](./art-render.py),
[art-cut.py](./art-cut.py). Buttons, cards and motion are code, not images, so they stay sharp and accessible.
