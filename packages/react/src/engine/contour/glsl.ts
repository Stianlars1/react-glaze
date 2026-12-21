export const shader = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D sceneTex;
uniform vec4 scope, rect, form, lamp, finish, strip, projection, windowUV, tint, tone, material, radiiA, radiiB;
// Mip level for every read of the backdrop. Clear glass stays on level 0.
float lod=0.;
vec3 sampleAt(vec2 p){
    vec2 st=p/scope.xy;
    return textureLod(sceneTex,windowUV.xy+st*windowUV.zw,lod).rgb;
 }
// Two rings of six over a prefiltered level. The mip hides the gaps between
// the taps and the rings hide the texel grid of the mip.
vec3 frost(vec2 p,float sigma){
    vec3 sum=sampleAt(p)*.16;
    for(int i=0;i<6;i++){
        float angle=float(i)*1.0471976;
        sum+=sampleAt(p+sigma*.9*vec2(cos(angle),sin(angle)))*.095;
        sum+=sampleAt(p+sigma*1.8*vec2(cos(angle+.5235988),sin(angle+.5235988)))*.045;
    }
    return sum;
 }
void main(){
 vec2 p=scope.xy*uv;
 vec2 h=rect.zw*.5;
 vec2 a=p-rect.xy-h;
 a.y+=scope.w*a.x/h.x;
 // Invert a soft drag field before evaluating the glass contour. The front
 // stays under the pointer while the rear narrows and flows back into place.
 vec2 flow=finish.zw;
 float trail=length(flow);
 if(trail>.00001){
   vec2 axisDir=flow/trail;
   vec2 tangentDir=vec2(-axisDir.y,axisDir.x);
   float along=dot(a/h,axisDir);
   float across=dot(a/h,tangentDir);
   float weight=1.-smoothstep(-1.35,.26,along);
   float neck=exp(-4.*(along+.78)*(along+.78));
   a+=h*trail*(axisDir*weight+tangentDir*across*neck*.75);
 }
 float v=a.y/h.y;
 a.x-=v*form.x;
 vec2 top=a.x>0.?radiiA.zw:radiiA.xy;
 vec2 bottom=a.x>0.?radiiB.xy:radiiB.zw;
 vec2 r=max(vec2(1.),a.y>0.?bottom:top);
 vec2 q=max(abs(a)-h+r,vec2(0.))/r;
 float n=form.z;
 float radial=pow(pow(q.x,n)+pow(q.y,n),1./n);
 float z=(radial-1.)*r.y;
 vec2 axis=pow(q,vec2(n-1.))*sign(a);
 // uv runs down while GL window rows run up, so dFdy has the opposite sign.
 vec2 warped=vec2(dFdx(z),-dFdy(z));
 vec2 direction=mix(axis,warped,smoothstep(0.,.13,trail));
 vec2 N=direction/max(.00001,length(direction));
 float s=max(0.,1.-radial);
 float tilt=form.w;
 float t=clamp(s/(.135+.075*tilt),0.,1.);
 float curve=pow(1.-t,2.10);
 vec2 shift=(N*r+vec2(-.5,1.2)*r.y*tilt)*curve*scope.z;
 vec2 pos=p-shift;
 // Attenuate high frequencies under the steepest, compressed part of the rim.
 vec2 derivX=dFdx(pos),derivY=dFdy(pos);
 if(z>1.5){color=vec4(0);return;}
 float width=clamp(max(length(derivX),length(derivY))*.32,.4,2.8);
 float soft=material.w;
 if(soft>0.){
   vec2 texels=windowUV.zw*vec2(textureSize(sceneTex,0))/scope.xy;
   lod=max(0.,log2(max(.0001,material.x*max(texels.x,texels.y))));
 }
 vec2 tap=N*width;
 vec3 col=sampleAt(pos)*.40;
 col+=.15*(sampleAt(pos+tap)+sampleAt(pos-tap)+sampleAt(pos+vec2(-tap.y,tap.x)*2.)+sampleAt(pos-vec2(-tap.y,tap.x)*2.));
 if(soft>0.)col=mix(col,frost(pos,material.x),soft);
 // Separate wavelengths along the refracted ray. The flat center stays registered.
 float prism=finish.x;
 float key=finish.y;
 if(curve>0.0001 && prism>0.){
   vec2 spreadUV=shift*(.012*prism);
   vec3 ray=vec3(sampleAt(pos+spreadUV).r,col.g,sampleAt(pos-spreadUV).b);
   col=mix(col,ray,.46*(1.-soft));
 }
 col=mix(col*tint.rgb,tone.rgb,tone.w)*material.y;
 vec3 transmitted=col;
 float edge=exp(-s*12.);
 float stripe=exp(-s*63.);
 float beam=dot(N,normalize(lamp.xy + projection.xy));
 float lobe=pow(abs(beam),3.);
 float spec=.12+.86*lobe;
 float rim=exp(-abs(z+1.35)*.55);
 float clearLight=(.29*edge*spec+rim*spec+.19*stripe)*material.z;
 float normalAlpha=1.-smoothstep(-.78,.78,z);

 float glint=clamp(clearLight*lamp.z,0.,1.);
 vec3 highlight=mix(vec3(1.),sampleAt(p-N*r*.55),.12);
 col=mix(col,highlight,glint);
 col*=1.-.125*(1.-lobe)*edge;
 col*=1.-.25*rim*(1.-spec);
 // A thin grazing highlight and a cool reflected edge remain visible in clear areas.
 col+=rim*spec*vec3(.115,.113,.12);
 col+=rim*max(-N.x,0.)*vec3(-.09,.025,.075);
 col+=exp(-abs(z+2.)*.38)*vec3(-.025,.016,.028)*max(0.,-N.y);
 col+=.017*col*(1.-edge);
 col+=vec3(.04,.08,.105)*stripe*max(0.,-N.y);

 // Light gathered through the side inherits its hue from the actual backdrop.
 float peak=max(max(transmitted.r,transmitted.g),transmitted.b);
 float chroma=peak-min(min(transmitted.r,transmitted.g),transmitted.b);
 vec3 tint=transmitted/max(peak,.06);
 float facing=max(dot(N,strip.xy),0.);
 float side=pow(facing,3.)*smoothstep(.05,.32,chroma);
 // Combine light from outside the glass with the actual transmitted color.
 // This also lets a neutral bevel pick up nearby colored highlights.
 vec3 ambient=sampleAt(p+N*r*.14);
 vec3 incident=mix(ambient,transmitted,.55);
 float response=projection.w*min(key,1.);
 vec3 reflection=mix(vec3(1.),vec3(.42)+incident*.85,response);
 float depth=max(-z,0.);
 float focus=exp(-depth/max(1.8,r.y*.021));
 vec3 boost=sqrt(tint)*vec3(.52,.79,.675);
 vec3 shine=transmitted*(1.-.15*edge)+focus*boost*strip.z;
 col=mix(col,shine,clamp(side*key*exp(-s*5.),0.,1.));
 col+=max(key-1.,0.)*side*focus*boost*strip.z;
 // Preserve saturation next to the bright edge. Shorter paths and grazing
 // highlights receive less absorption than the thicker shoulder behind them.
 float shoulder=side*min(key,1.)*smoothstep(.012,.14,s)*exp(-s*2.1);
 col*=vec3(1.)-shoulder*(vec3(.055)+.47*(vec3(1.)-tint));

 // Project a narrow secondary light along the lower bevel. Tilt moves its
 // center and the three spectral lobes separate along the surface tangent.
 col+=response*rim*pow(facing,12.)*reflection*.22;
 float tangent=a.x/h.x;
 float location=1.02*tilt-.235+projection.z;
 vec3 phase=(vec3(tangent-location)+vec3(.095,0.,-.095)*prism*strip.w)/.225;
 vec3 spectral=exp(-phase*phase);
 float lower=smoothstep(.65,1.,N.y);
 float lineWidth=clamp(r.y*.006,.9,1.65);
 float bow=min(.018,tangent*tangent*.085)*r.y*(1.-smoothstep(.05,.32,tilt));
 float band=(depth-bow-1.0)/lineWidth;
 float caustic=exp(-band*band*.72);
 float neutral=1.-smoothstep(.1,.42,chroma);
 vec3 fire=spectral*vec3(.31,.32,.285)*lower*neutral*reflection*strip.w;
 float inner=(depth-bow-3.8*lineWidth)/lineWidth;
 col+=key*fire*(caustic+.08*exp(-depth*.18));
 col*=1.-.13*lower*neutral*exp(-inner*inner*1.35)*min(1.,key);
 color=vec4(col*normalAlpha,normalAlpha);
}
`;
