import modal
app=modal.App("imker-avatar")
img=modal.Image.debian_slim(python_version="3.12").pip_install("cupy-cuda12x[ctk]","pillow")
@app.function(image=img,gpu="L4",timeout=120,scaledown_window=2,max_containers=1)
def render():
 import cupy as c
 from PIL import Image
 import io
 print(c.cuda.runtime.getDeviceProperties(0)['name'])
 r=c.RawKernel(r'''
 __device__ float sat(float x){return fminf(1,fmaxf(0,x));}
 __device__ float3 color(int x){return make_float3(x>>16,(x>>8)&255,x&255);}
 __device__ float3 mix(float3 a,float3 b,float t){t=sat(t);return make_float3(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t,a.z+(b.z-a.z)*t);}
 __device__ float3 shade(float x,float y,float z,float3 base,float gloss){
 float f=-.47*x-.72*y+.51*z;float a=powf(sat(-.33*x-.42*y+.844*z),30);
 return mix(mix(base,color(0x491e09),.38*sat(.28-f)+.14*(1-z)),color(0xfffceb),.13*sat(f)+gloss*a);
 }
 __device__ void egg(float3 &C,float x,float y,float X,float Y,float w,float h,float r,int col,float gloss,float rim){
 float u=(cosf(r)*(x-X)+sinf(r)*(y-Y))/w,v=(-sinf(r)*(x-X)+cosf(r)*(y-Y))/h;
 float d=u*u+v*v;
 if(d<1)C=(1-d<rim?color(0x381e16):shade(u*cosf(r)-v*sinf(r),u*sinf(r)+v*cosf(r),sqrtf(1-d),color(col),gloss));
 }
 extern "C" __global__ void draw(unsigned char *out){
 int i=blockDim.x*blockIdx.x+threadIdx.x;
 float u=(i%3072-1536)/1536.f,v=(i/3072-1536)/1536.f;
 float3 C=mix(color(0xffe189),color(0xff9f0e),.42+.47*v+.12*u);
 float x=(.985*u-.174*v),y=.174*u+.985*v-.126;
 C=mix(C,color(0xba5004),.45*expf(-4*x*x-10*(y-.31)*(y-.31)));
 egg(C,x,y,-.066,-.39,.186,.397,.36,0xffedc8,.35,.17);
 egg(C,x,y,-.316,-.375,.211,.427,-.67,0xfff9ea,.36,.15);
 for(int j=0;j<2;j++){
 float t=sat((-y-.14)/.36),xx=.38+.2*j+(j?1:-1)*.12*t*t;
 if(y<-.13&&y>-.5&&fabsf(x-xx)<.022) C=color(0x321d17);
 egg(C,x,y,.26+.44*j,-.5,.05,.05,0,0x36211c,.2,0);
 }
 if(x<-.52&&x>-.88&&fabsf(y)<.36*(x+.88))C=color(0x37201a);
 float a=(x+.144)/.567,b=y/.362,d=a*a+b*b;
 if(d<1){float z=sqrtf(1-d);float f=a+.17*z;
 int col=(f<-.77||(f>-.49&&f<-.24)||(f>.07&&f<.33))?0x372019:0xffb20a;
 C=shade(a,b,z,color(col),.17);if(d>.82)C=color(0x371f14);}
 egg(C,x,y,.416,-.045,.344,.337,0,0x321c18,.09,.13);
 egg(C,x,y,.547,-.129,.085,.098,.2,0x140e11,.1,0);
 egg(C,x,y,.568,-.167,.044,.044,0,0xfffce9,.1,0);
 egg(C,x,y,.357,-.121,.052,.074,.1,0x130c10,.1,0);
 egg(C,x,y,.367,-.151,.029,.03,0,0xfffce9,.1,0);
 if(fabsf(x-.47)<.091 && fabsf(y-.067+6*(x-.47)*(x-.47))<.013) C=color(0xffe6af);
 egg(C,x,y,.621,.009,.054,.028,0,0xe68c47,0,0);
 egg(C,x,y,.302,.015,.045,.024,0,0xe68c47,0,0);
 out[i*3]=C.x;out[i*3+1]=C.y;out[i*3+2]=C.z;
 }
 ''','draw')
 a=c.empty((3072,3072,3),dtype=c.uint8);r((3072*3072//256,),(256,),(a,))
 b=io.BytesIO();Image.fromarray(a.get()).resize((1024,1024),Image.Resampling.LANCZOS).save(b,'PNG');return b.getvalue()
@app.local_entrypoint()
def main():
 open('Imker.png','wb').write(render.remote())
