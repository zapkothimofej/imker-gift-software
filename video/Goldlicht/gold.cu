__device__ float clamp1(float x){return fminf(1,fmaxf(0,x));}
__device__ float ease(float x){x=clamp1(x);return x*x*(3-2*x);}
__device__ float ramp(float a,float b,float x){return ease((x-a)/(b-a));}
__device__ float3 rgb(int c){return make_float3(c>>16,c>>8&255,c&255);}
__device__ float3 blend(float3 a,float3 b,float t){t=clamp1(t);return make_float3(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t,a.z+(b.z-a.z)*t);}
__device__ float3 read(const uchar4* im,int n,float3 base){
 uchar4 a=im[n];return blend(base,make_float3(a.x,a.y,a.z),a.w/255.f);
}
__device__ float3 tex(const uchar4* im,int w,int h,float x,float y,float3 base){
 if(x<0||x>w-1.01f||y<0||y>h-1.01f)return base;
 int u=x,v=y,i=v*w+u;float dx=x-u,dy=y-v;
 return blend(blend(read(im,i,base),read(im,i+1,base),dx),blend(read(im,i+w,base),read(im,i+w+1,base),dx),dy);
}
__device__ void label(float3 &C,const uchar4* labels,float x,float y,int id,float cy,float width,float start,float end,float t){
 float show=ramp(start,start+.52f,t),out=ramp(end-.36f,end,t);
 if(show<=0||out>=1)return;
 float scale=1440/(width*(.96f+.04f*show));
 float xx=(x-540)*scale+720,yy=(y-cy-61*(1-show)+45*out)*scale+240;
 C=blend(C,tex(labels+id*1440*480,1440,480,xx,yy,C),show*(1-out));
}
__device__ float rnd(unsigned int x){x^=x>>16;x*=0x7feb352d;x^=x>>15;x*=0x846ca68b;x^=x>>16;return (x&65535)/65535.f;}
__device__ float rect(float x,float y,float w,float h,float r){
 float a=fabsf(x)-w+r,b=fabsf(y)-h+r;
 return fminf(fmaxf(a,b),0)+hypotf(fmaxf(a,0),fmaxf(b,0))-r;
}
__device__ void panel(float3 &C,const uchar4* a,int k,float x,float y,float t,float begin,float end,float center,float W,float ya,float yb){
 if(t<=begin||t>=end)return;
 float in=ramp(begin,begin+.62f,t),out=ramp(end-.5f,end,t),op=in*(1-out);
 float z=1+.044f*(t-begin)/(end-begin);
 float w=W*z,h=w*(yb-ya)/301.5f;
 float dx=x-540-1150*(1-in)*(1-in)+1150*out*out,dy=y-center-74*(1-in)+44*out+11*sinf(t*1.7f);
 float d=rect(dx,dy,w*.5,h*.5,58);
 float shadow=rect(dx,dy-31,w*.5,h*.5,58);
 if(shadow<200)C=blend(C,rgb(0x482808),op*(.115f*expf(-.00016f*powf(fmaxf(0,shadow),2))+.1f*expf(-.0021f*powf(fmaxf(0,d),2))));
 if(d>1)return;
 float u=(dx/w+.5f)*301.5f,v=ya+(dy/h+.5f)*(yb-ya);
 float3 P=tex(a,1206,2622,u*4,v*4,rgb(0xfaf7ef));
 if(k==1){
   float glow=ramp(4.0,4.65,t)*(1-ramp(5.85,6.45,t));
   float r=rect(u-150.6f,v-331,120,36.8f,10);
   P=blend(P,rgb(0xe79a18),glow*.92f*ramp(1.0,.1,fabsf(r)));
 }
 if(k==2){
   // Reveal the recorded text along its actual two baselines.
   float line=v<264?0:1,edge=28+(line?201:241)*clamp1((t-(line?8.53f:7.42f))/(line?1.06f:1.11f));
   if(v>243&&v<285&&u>26&&u<272){
     float3 paper=tex(a,1206,2622,100,v*4,P);
     P=blend(P,paper,ramp(edge-.65f,edge+.65f,u));
   }
   float mic=hypotf(u-251,v-475);
   float active=ramp(7.05,7.36,t)*(1-ramp(9.59,9.95,t));
   for(int j=0;j<2;j++){float f=fmodf(t*1.66f+j*.5f,1.f);
     P=blend(P,rgb(0xf7a30c),active*(1-f)*.87f*ramp(1.1,.12,fabsf(mic-21-19*f)));}
   float tap=ramp(10.02,10.13,t)*(1-ramp(10.14,10.38,t));
   if(rect(u-151,v-538,132,20,11)<0)P=blend(P,rgb(0xbf7014),.37f*tap);
 }
 C=blend(C,P,op*ramp(1,-1,d));
}
 __device__ float3 shade(float x,float y,float z,float3 base,float gloss){
 float f=-.47*x-.72*y+.51*z;float a=powf(clamp1(-.33*x-.42*y+.844*z),30);
 return blend(blend(base,rgb(0x491e09),.38*clamp1(.28-f)+.14*(1-z)),rgb(0xfffceb),.13*clamp1(f)+gloss*a);
 }
 __device__ void egg(float3 &C,float x,float y,float X,float Y,float w,float h,float r,int col,float gloss,float rim){
 float u=(cosf(r)*(x-X)+sinf(r)*(y-Y))/w,v=(-sinf(r)*(x-X)+cosf(r)*(y-Y))/h;
 float d=u*u+v*v;
 if(d<1)C=(1-d<rim?rgb(0x381e16):shade(u*cosf(r)-v*sinf(r),u*sinf(r)+v*cosf(r),sqrtf(1-d),rgb(col),gloss));
 }
__device__ void bee(float3 &C,float x,float y,float flap){
 egg(C,x,y,-.066,-.34,.17,.35+.08*flap,.35+.43*flap,0xffedc8,.35,.17);
 egg(C,x,y,-.316,-.32,.205,.38+.065*flap,-.76+.4*flap,0xfff9ea,.36,.15);
 for(int j=0;j<2;j++){
 float t=clamp1((-y-.14)/.36),xx=.38+.2*j+(j?1:-1)*.12*t*t;
 if(y<-.13&&y>-.5&&fabsf(x-xx)<.022) C=rgb(0x321d17);
 egg(C,x,y,.26+.44*j,-.5,.05,.05,0,0x36211c,.2,0);
 }
 if(x<-.52&&x>-.88&&fabsf(y)<.36*(x+.88))C=rgb(0x37201a);
 float a=(x+.144)/.567,b=y/.362,d=a*a+b*b;
 if(d<1){float z=sqrtf(1-d);float f=a+.17*z;
 int col=(f<-.77||(f>-.49&&f<-.24)||(f>.07&&f<.33))?0x372019:0xffb20a;
 C=shade(a,b,z,rgb(col),.17);if(d>.82)C=rgb(0x371f14);}
 egg(C,x,y,.416,-.045,.344,.337,0,0x321c18,.09,.13);
 egg(C,x,y,.547,-.129,.085,.098,.2,0x140e11,.1,0);
 egg(C,x,y,.568,-.167,.044,.044,0,0xfffce9,.1,0);
 egg(C,x,y,.357,-.121,.052,.074,.1,0x130c10,.1,0);
 egg(C,x,y,.367,-.151,.029,.03,0,0xfffce9,.1,0);
 if(fabsf(x-.47)<.091 && fabsf(y-.067+6*(x-.47)*(x-.47))<.013) C=rgb(0xffe6af);
 egg(C,x,y,.621,.009,.054,.028,0,0xe68c47,0,0);
 egg(C,x,y,.302,.015,.045,.024,0,0xe68c47,0,0);
}
extern "C" __global__ void frame(uchar3 *output,const uchar4* field,const uchar4* labels,const uchar4* journal,const uchar4* voice,const uchar4* hives,int idx,int width,int height){
 int p=blockIdx.x*blockDim.x+threadIdx.x;
 if(p>=width*height)return;
 float t=idx/30.f,x=((p%width)+.5f)*1080/width,y=((p/width)+.5f)*1920/height;
 float n=rnd(p*71+idx*149);
 float journey=.023f+.11f*ramp(0,3.8,t)+.33f*ramp(2.85,6.95,t)+.516f*ramp(6.45,11.3,t)-.198f*ramp(11,14.4,t)-.759f*ramp(14.55,16.3,t);
 float zoom=1+.13f*ramp(0,3.1,t)-.28f*ramp(2.95,4.05,t)+.1f*ramp(10.4,12.7,t)+.1f*ramp(14.7,18,t);
 float fh=1380*zoom-245*ramp(14.55,16.3,t),fw=fh*(1983.f/793.f),sky=1940-fh;
 float u=(x+(fw-1080)*journey)/fw,v=(y-sky)/fh;
 float3 C=blend(rgb(0xffefd0),rgb(0xfff6e5),y/950);
 float wind=ramp(.72,1,v)*sinf(u*36+t*2.15f)*.00085f;
 float3 land=tex(field,1983,793,(u+wind)*1982,v*792,C);
 C=blend(C,land,ramp(0,.19,v)*ramp(563+160*ramp(14.6,15.9,t),778+153*ramp(14.6,15.9,t),y));
 float sunX=820+155*sinf(.6f*t),sunY=700+75*cosf(.54f*t);
 float light=expf(-.0000028f*((x-sunX)*(x-sunX)+(y-sunY)*(y-sunY)));
 C=blend(C,rgb(0xffcb70),.26f*light*(.8f+.2f*sinf(t*2)));
 // Depth-separated sunlit pollen, drifting across the orchard.
 for(int i=0;i<38;i++){
   float z=rnd(i*61+77),xx=fmodf(1380*rnd(i+12)+t*(15+39*z)+22*sinf(i+t),1380.f)-150;
   float yy=1950-fmodf(1330*rnd(i*83+11)+t*(22+55*z)+18*sinf(i+1.6f*t),1300.f);
   float r=1.6f+z*z*z*10.0f;
   if(fabsf(xx-x)<2*r&&fabsf(yy-y)<2*r)C=blend(C,rgb(0xfff3bd),ramp(r*1.6f,.2f*r,hypotf(xx-x,yy-y))*(.77f-.48f*z));
 }
 label(C,labels,x,y,0,313,946,-.46,3.09,t);
 label(C,labels,x,y,1,491,956,-.01,3.19,t);
 label(C,labels,x,y,2,362,909,3.08,6.69,t);
 label(C,labels,x,y,3,246,902,6.65,10.98,t);
 label(C,labels,x,y,4,329,955,10.94,14.93,t);
 panel(C,journal,1,x,y,t,3.03,6.76,896,912,185,385);
 panel(C,voice,2,x,y,t,6.66,11.04,963,881,187,566);
 panel(C,hives,3,x,y,t,10.98,15,937,908,54,350);
 label(C,labels,x,y,7,303,734,14.85,19,t);
 label(C,labels,x,y,5,518,934,15.08,19,t);
 label(C,labels,x,y,6,648,930,15.35,19,t);
 // A shallow banking arc with a separate wing cycle.
 float bx,by,scale,bank;
 if(t<3.6f){
   bx=-155+1430*ramp(0,3.48,t)+90*sinf(t*2.1f);
   by=1320-579*ramp(0,1.87,t)+62*sinf(t*4.2f)-430*ramp(2.35,3.55,t);
   scale=58+87*sinf(t*.87f);bank=-.42f+.28f*sinf(t*4.1f);
 }else if(t<14.95f){
   bx=-250+1580*ramp(10.2,12.8,t);by=1585+64*cosf(4*t);scale=79;bank=.16f*sinf(t*5);
 }else{
   bx=-135+998*ramp(14.95,16.85,t)+25*sinf(t*4);by=1110-790*ramp(14.95,16.9,t)+23*sinf(t*6);
   scale=93-21*ramp(15,17,t);bank=-.56f+.43f*ramp(16,17,t)+.15f*sinf(6*t);
 }
 if(fabsf(x-bx)<scale*1.5f&&fabsf(y-by)<scale*1.5f){
   float ax=(x-bx)/scale,ay=(y-by)/scale;
   bee(C,cosf(bank)*ax+sinf(bank)*ay,-sinf(bank)*ax+cosf(bank)*ay,sinf(52*t));
 }
 float grain=(n-.5f)*1.8f;
 output[p]=make_uchar3(fminf(255,fmaxf(0,C.x+grain)),fminf(255,fmaxf(0,C.y+grain)),fminf(255,fmaxf(0,C.z+grain)));
}
