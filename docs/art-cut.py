# Cut objects out of their white background (rembg, CPU) and make web sizes.
import glob, os
from PIL import Image
from rembg import remove, new_session
OUT = '/opt/dlami/nvme/hbart/out'; WEB = '/opt/dlami/nvme/hbart/web'; os.makedirs(WEB, exist_ok=True)
sess = new_session('isnet-general-use')
for p in sorted(glob.glob(f'{OUT}/*.png')):
    n = os.path.basename(p)[:-4]
    im = Image.open(p).convert('RGB')
    if n.startswith(('street', 'map')):
        im.save(f'{WEB}/{n}.webp', quality=82); continue
    cut = remove(im, session=sess)
    bbox = cut.getbbox(); cut = cut.crop(bbox) if bbox else cut
    cut.thumbnail((512, 512)); cut.save(f'{WEB}/{n}.webp', quality=88, method=6)
print('CUT DONE')
