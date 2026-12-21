export const shader = `struct VertexOutput { @builtin(position) position:vec4f, @location(0) uv:vec2f };
@vertex fn vs_main(@builtin(vertex_index) i:u32) -> VertexOutput {
 let p=vec2f(f32((i<<1u)&2u),f32(i&2u));
 return VertexOutput(vec4f(2.*p-1.,0.,1.),vec2f(p.x,1.-p.y));
}
struct Params {scope:vec4f,rect:vec4f,form:vec4f,lamp:vec4f,finish:vec4f,strip:vec4f,projection:vec4f,windowUV:vec4f,tint:vec4f,tone:vec4f,material:vec4f,radiiA:vec4f,radiiB:vec4f};
@group(0) @binding(0) var<uniform> u:Params;
@group(0) @binding(1) var sceneTex: texture_2d<f32>;
@group(0) @binding(2) var linearSampler: sampler;
// Mip level for every read of the backdrop. Clear glass stays on level 0.
var<private> lod:f32=0.;
fn sampleAt(p:vec2f)->vec3f {
    let st=p/u.scope.xy;
    return textureSampleLevel(sceneTex,linearSampler,u.windowUV.xy+st*u.windowUV.zw,lod).rgb;
 }
// Two rings of six over a prefiltered level. The mip hides the gaps between
// the taps and the rings hide the texel grid of the mip.
fn frost(p:vec2f,sigma:f32)->vec3f {
    var sum=sampleAt(p)*.16;
    for(var i=0;i<6;i++){
        let angle=f32(i)*1.0471976;
        sum+=sampleAt(p+sigma*.9*vec2f(cos(angle),sin(angle)))*.095;
        sum+=sampleAt(p+sigma*1.8*vec2f(cos(angle+.5235988),sin(angle+.5235988)))*.045;
    }
    return sum;
 }
@fragment fn fs_main(@location(0) uv:vec2f)->@location(0) vec4f {
 let p=u.scope.xy*uv;
 let h=u.rect.zw*.5;
 var a=p-u.rect.xy-h;
 a.y+=u.scope.w*a.x/h.x;
 // Invert a soft drag field before evaluating the glass contour. The front
 // stays under the pointer while the rear narrows and flows back into place.
 let flow=u.finish.zw;
 let trail=length(flow);
 if(trail>.00001){
   let axisDir=flow/trail;
   let tangentDir=vec2f(-axisDir.y,axisDir.x);
   let along=dot(a/h,axisDir);
   let across=dot(a/h,tangentDir);
   let weight=1.-smoothstep(-1.35,.26,along);
   let neck=exp(-4.*(along+.78)*(along+.78));
   a+=h*trail*(axisDir*weight+tangentDir*across*neck*.75);
 }
 let v=a.y/h.y;
 a.x-=v*u.form.x;
 let top=select(u.radiiA.xy,u.radiiA.zw,a.x>0.);
 let bottom=select(u.radiiB.zw,u.radiiB.xy,a.x>0.);
 let r=max(vec2f(1.),select(top,bottom,a.y>0.));
 let q=max(abs(a)-h+r,vec2f(0.))/r;
 let n=u.form.z;
 let radial=pow(pow(q.x,n)+pow(q.y,n),1./n);
 let z=(radial-1.)*r.y;
 let axis=pow(q,vec2f(n-1.))*sign(a);
 let warped=vec2f(dpdx(z),dpdy(z));
 let direction=mix(axis,warped,smoothstep(0.,.13,trail));
 let N=direction/max(.00001,length(direction));
 let s=max(0.,1.-radial);
 let tilt=u.form.w;
 let t=clamp(s/(.135+.075*tilt),0.,1.);
 let curve=pow(1.-t,2.10);
 let shift=(N*r+vec2f(-.5,1.2)*r.y*tilt)*curve*u.scope.z;
 let pos=p-shift;
 let derivX=dpdx(pos);
 let derivY=dpdy(pos);
 if(z>1.5){return vec4f(0.);}
 let width=clamp(max(length(derivX),length(derivY))*.32,.4,2.8);
 let soft=u.material.w;
 if(soft>0.){
   let texels=u.windowUV.zw*vec2f(textureDimensions(sceneTex))/u.scope.xy;
   lod=max(0.,log2(max(.0001,u.material.x*max(texels.x,texels.y))));
 }
 let tap=N*width;
 var col=sampleAt(pos)*.40;
 col+=.15*(sampleAt(pos+tap)+sampleAt(pos-tap)+sampleAt(pos+vec2f(-tap.y,tap.x)*2.)+sampleAt(pos-vec2f(-tap.y,tap.x)*2.));
 if(soft>0.){col=mix(col,frost(pos,u.material.x),soft);}
 // Separate wavelengths along the refracted ray. The flat center stays registered.
 let prism=u.finish.x;
 let key=u.finish.y;
 if(curve>0.0001 && prism>0.){
   let spreadUV=shift*(.012*prism);
   let ray=vec3f(sampleAt(pos+spreadUV).r,col.g,sampleAt(pos-spreadUV).b);
   col=mix(col,ray,.46*(1.-soft));
 }
 col=mix(col*u.tint.rgb,u.tone.rgb,u.tone.w)*u.material.y;
 let transmitted=col;
 let edge=exp(-s*12.);
 let stripe=exp(-s*63.);
 let beam=dot(N,normalize(u.lamp.xy + u.projection.xy));
 let lobe=pow(abs(beam),3.);
 let spec=.12+.86*lobe;
 let rim=exp(-abs(z+1.35)*.55);
 let clearLight=(.29*edge*spec+rim*spec+.19*stripe)*u.material.z;
 let normalAlpha=1.-smoothstep(-.78,.78,z);
 let glint=clamp(clearLight*u.lamp.z,0.,1.);
 let highlight=mix(vec3f(1.),sampleAt(p-N*r*.55),.12);
 col=mix(col,highlight,glint);
 col*=1.-.125*(1.-lobe)*edge;
 col*=1.-.25*rim*(1.-spec);
 // A thin grazing highlight and a cool reflected edge remain visible in clear areas.
 col+=rim*spec*vec3f(.115,.113,.12);
 col+=rim*max(-N.x,0.)*vec3f(-.09,.025,.075);
 col+=exp(-abs(z+2.)*.38)*vec3f(-.025,.016,.028)*max(0.,-N.y);
 col+=.017*col*(1.-edge);
 col+=vec3f(.04,.08,.105)*stripe*max(0.,-N.y);

 // Light gathered through the side inherits its hue from the actual backdrop.
 let peak=max(max(transmitted.r,transmitted.g),transmitted.b);
 let chroma=peak-min(min(transmitted.r,transmitted.g),transmitted.b);
 let tint=transmitted/max(peak,.06);
 let facing=max(dot(N,u.strip.xy),0.);
 let side=pow(facing,3.)*smoothstep(.05,.32,chroma);
 // Combine light from outside the glass with the actual transmitted color.
 // This also lets a neutral bevel pick up nearby colored highlights.
 let ambient=sampleAt(p+N*r*.14);
 let incident=mix(ambient,transmitted,.55);
 let response=u.projection.w*min(key,1.);
 let reflection=mix(vec3f(1.),vec3f(.42)+incident*.85,response);
 let depth=max(-z,0.);
 let focus=exp(-depth/max(1.8,r.y*.021));
 let boost=sqrt(tint)*vec3f(.52,.79,.675);
 let shine=transmitted*(1.-.15*edge)+focus*boost*u.strip.z;
 col=mix(col,shine,clamp(side*key*exp(-s*5.),0.,1.));
 col+=max(key-1.,0.)*side*focus*boost*u.strip.z;
 // Preserve saturation next to the bright edge. Shorter paths and grazing
 // highlights receive less absorption than the thicker shoulder behind them.
 let shoulder=side*min(key,1.)*smoothstep(.012,.14,s)*exp(-s*2.1);
 col*=vec3f(1.)-shoulder*(vec3f(.055)+.47*(vec3f(1.)-tint));

 // Project a narrow secondary light along the lower bevel. Tilt moves its
 // center and the three spectral lobes separate along the surface tangent.
 col+=response*rim*pow(facing,12.)*reflection*.22;
 let tangent=a.x/h.x;
 let location=1.02*tilt-.235+u.projection.z;
 let phase=(vec3f(tangent-location)+vec3f(.095,0.,-.095)*prism*u.strip.w)/.225;
 let spectral=exp(-phase*phase);
 let lower=smoothstep(.65,1.,N.y);
 let lineWidth=clamp(r.y*.006,.9,1.65);
 let bow=min(.018,tangent*tangent*.085)*r.y*(1.-smoothstep(.05,.32,tilt));
 let band=(depth-bow-1.0)/lineWidth;
 let caustic=exp(-band*band*.72);
 let neutral=1.-smoothstep(.1,.42,chroma);
 let fire=spectral*vec3f(.31,.32,.285)*lower*neutral*reflection*u.strip.w;
 let inner=(depth-bow-3.8*lineWidth)/lineWidth;
 col+=key*fire*(caustic+.08*exp(-depth*.18));
 col*=1.-.13*lower*neutral*exp(-inner*inner*1.35)*min(1.,key);
 return vec4f(col*normalAlpha,normalAlpha);
}
`;
