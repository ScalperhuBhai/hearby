# Hearby art on the T4: SDXL 1.0 base (CreativeML Open RAIL++-M). Objects on white for cut-out; two scenes.
import torch, json, os, sys, time
from diffusers import StableDiffusionXLPipeline, DPMSolverMultistepScheduler
OUT = '/opt/dlami/nvme/hbart/out'; os.makedirs(OUT, exist_ok=True)
pipe = StableDiffusionXLPipeline.from_pretrained('stabilityai/stable-diffusion-xl-base-1.0', torch_dtype=torch.float16, variant='fp16', use_safetensors=True)
pipe.scheduler = DPMSolverMultistepScheduler.from_config(pipe.scheduler.config, use_karras_sigmas=True)
pipe.to('cuda')
try:
    pipe.vae.enable_slicing()
except Exception:
    pass
STYLE = 'cute glossy 3D icon, single object, soft studio lighting, smooth plastic and metal materials, vibrant colors, centered, isolated on a plain pure white background, high detail, octane render'
NEG = 'text, letters, words, watermark, logo, signature, people, person, face, hands, multiple objects, cluttered, frame, border, shadow on background, blurry, lowres, jpeg artifacts, deformed'
OBJ = {
  'tap': 'a shiny chrome kitchen water tap with a big blue water droplet falling',
  'bulb': 'a glowing warm yellow light bulb',
  'hammer': 'a claw hammer with a polished wooden handle',
  'radio': 'a vintage black handheld CB radio microphone with a coiled cable and one bright lime green button',
  'antenna': 'a small white radio antenna mast sending round signal waves',
  'scooter': 'a small cute orange scooter',
  'toolbox': 'a red metal toolbox with a handle',
  'house': 'a small cute house with a warm lit window and a blue door',
  'pin': 'a glossy electric blue map location pin',
  'star': 'a glossy golden star',
  'wrench': 'a shiny steel wrench',
}
SCENES = {
  'street': ('aerial view of a dense Indian city neighbourhood, colourful apartment rooftops, water tanks on roofs, narrow lanes, trees, the ground curves like a small planet horizon, deep electric blue sky, 3D isometric illustration, playful, vibrant', 1024, 1024),
  'map': ('minimal top-down city street map, light grey roads on white, pale blue river, a few small green parks, clean flat vector illustration, no text, no labels, no icons', 832, 1216),
}
jobs = [(k, STYLE_P := f'{v}, {STYLE}', 1024, 1024, s) for k, v in OBJ.items() for s in (11, 29)] + [(k, p, w, h, s) for k, (p, w, h) in SCENES.items() for s in (7, 19, 41)]
for name, prompt, w, h, seed in jobs:
    t = time.time()
    img = pipe(prompt=prompt, negative_prompt=NEG, width=w, height=h, num_inference_steps=26, guidance_scale=6.0, generator=torch.Generator('cuda').manual_seed(seed)).images[0]
    img.save(f'{OUT}/{name}-{seed}.png'); print(name, seed, f'{time.time()-t:.1f}s', flush=True)
print('RENDER DONE')
