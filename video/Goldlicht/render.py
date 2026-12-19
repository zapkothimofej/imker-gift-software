from pathlib import Path
import modal
app=modal.App("imker-goldlicht")
image=modal.Image.debian_slim(python_version="3.12").pip_install("cupy-cuda12x[ctk]","pillow","imageio-ffmpeg")
@app.function(image=image,gpu=["L4","T4"],cpu=2,timeout=180,max_containers=1,scaledown_window=2,retries=0)
def film(code, assets, draft):
 import cupy as c, numpy as np, io, subprocess, imageio_ffmpeg
 from PIL import Image
 print(c.cuda.runtime.getDeviceProperties(0)['name'],flush=True)
 def load(key):return c.asarray(np.asarray(Image.open(io.BytesIO(assets[key])).convert('RGBA')))
 field=load('bienenwiese.webp')
 labels=c.stack([load(f'label{i}.png') for i in range(8)])
 journal,voice,hives=[load(k+'.png') for k in ['journal','durchsicht','voelker']]
 assert field.shape==(793,1983,4) and journal.shape==voice.shape==hives.shape==(2622,1206,4)
 render=c.RawKernel(code,'frame',options=('--use_fast_math',))
 w,h=(540,960) if draft else (1080,1920)
 pixels=c.empty((h,w,3),dtype=c.uint8)
 proc=subprocess.Popen([imageio_ffmpeg.get_ffmpeg_exe(),'-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{w}x{h}','-r','30','-i','-','-pix_fmt','yuv420p','-preset','veryfast','-threads','4','-crf','15','-c:v','libx264','/tmp/film.mp4'],stdin=subprocess.PIPE)
 for i in range(540):
  render(((w*h+255)//256,),(256,),(pixels,field,labels,journal,voice,hives,np.int32(i),np.int32(w),np.int32(h)))
  proc.stdin.write(pixels.get().tobytes())
 proc.stdin.close()
 assert proc.wait()==0
 return Path('/tmp/film.mp4').read_bytes()
@app.local_entrypoint()
def main(draft:bool=False):
 print("Submitting film",flush=True)
 assets={p.name:p.read_bytes() for p in Path('src').iterdir() if p.suffix in ['.webp','.png']}
 Path('draft.mp4' if draft else 'picture.mp4').write_bytes(film.remote(Path('gold.cu').read_text(),assets,draft))
