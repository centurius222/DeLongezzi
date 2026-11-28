/* eslint-disable */
// Latte Art 1 and 2 (2D BREW effects, coffee.js): one background thread; draws its rows of the cup pixel by pixel. From
// Images/effects/latte5.html and latte6.html.
 const fl=Math.floor,sin=Math.sin,cos=Math.cos,sqrt=Math.sqrt,exp=Math.exp;
 const h1=(x,y)=>{x=(x*123.34)%1;y=(y*456.21)%1;if(x<0)x+=1;if(y<0)y+=1;const d=x*(x+45.32)+y*(y+45.32);x+=d;y+=d;const v=x*y;return v-fl(v);};
 const ss=(a,b,x)=>{x=(x-a)/(b-a);x=x<0?0:x>1?1:x;return x*x*(3-2*x);};
 const NS=512,NM=511,F=new Float32Array(NS*NS);
 {let amp=.5;for(let o=0;o<5;o++){const n=16<<o,st=NS/n,g=new Float32Array(n*n);for(let i=0;i<n*n;i++)g[i]=h1(i%n+o*37.7+.31,fl(i/n)+o*11.3+.17);
  const ix=new Int32Array(NS),jx=new Int32Array(NS),fx=new Float32Array(NS);for(let x=0;x<NS;x++){const q=x/st,k=fl(q),f=q-k;ix[x]=k;jx[x]=(k+1)%n;fx[x]=f*f*(3-2*f);}
  for(let y=0;y<NS;y++){const a=ix[y]*n,b=jx[y]*n,fy=fx[y];for(let x=0;x<NS;x++){const k=ix[x],j=jx[x],f=fx[x],u=g[a+k]+(g[a+j]-g[a+k])*f,v=g[b+k]+(g[b+j]-g[b+k])*f;F[y*NS+x]+=amp*(u+(v-u)*fy);}}amp*=.5;}}
 const N=(x,y)=>{x*=32;y*=32;const X=fl(x),Y=fl(y),a=x-X,b=y-Y,r0=(Y&NM)*NS,r1=((Y+1)&NM)*NS,c0=X&NM,c1=(X+1)&NM,u=F[r0+c0]+(F[r0+c1]-F[r0+c0])*a,v=F[r1+c0]+(F[r1+c1]-F[r1+c0])*a;return u+(v-u)*b;};
 const S=256;let A=[],Z=0,y0=0,y1=0,PX,PY,RR,SH,GL,LG,BU;const CR=new Float32Array(1025),CG=new Float32Array(1025),CB=new Float32Array(1025);let lookKey='';
 // the colours in use, against the effect's own (1 = its own): the darkest crema, the crema, the milk
 const look=K=>{lookKey=K.key;const M=[[0,.50,.24,.035,1,0],[.10,.64,.345,.070,.6,0],[.24,.745,.440,.125,0,0],[.38,.825,.535,.190,0,0],[.52,.875,.655,.360,0,.25],[.68,.925,.790,.585,0,.6],[.84,.955,.890,.775,0,.9],[1,.972,.935,.865,0,1]].map(([t,r,g,b,d,m])=>{const q=(v,n)=>Math.min(1,v*(d*K.dark[n]+m*K.cream[n]+(1-d-m)*K.crema[n]));return[t,q(r,0),q(g,1),q(b,2)];});
  for(let i=0;i<=1024;i++){const t=i/1024;let j=0;while(j<6&&t>M[j+1][0])j++;const a=M[j],b=M[j+1],f=(t-a[0])/(b[0]-a[0]);CR[i]=a[1]+(b[1]-a[1])*f;CG[i]=a[2]+(b[2]-a[2])*f;CB[i]=a[3]+(b[3]-a[3])*f;}};
 const DEEP=(x,y)=>{let d=0;for(const f of[13,23]){const gx=x*f+50,gy=y*f+50,ix=fl(gx),iy=fl(gy),n=h1(ix+.2,iy+.8);if(n<.80)continue;const cx=ix+.3+.4*h1(ix+3.3,iy+1.1),cy=iy+.3+.4*h1(ix+7.7,iy+5.2),R=.05+.55*(n-.80),q=sqrt((gx-cx)**2+(gy-cy)**2)/R;if(q<1)d=Math.max(d,(1-q*q)*.9);}return d;};
 const sd=(T,x,y)=>{x=x*128+127.5;y=y*128+127.5;if(x<0)x=0;if(y<0)y=0;if(x>254.9)x=254.9;if(y>254.9)y=254.9;const X=x|0,Y=y|0,a=x-X,b=y-Y,k=Y*S+X,u=T[k]+(T[k+1]-T[k])*a,v=T[k+S]+(T[k+S+1]-T[k+S])*a;return u+(v-u)*b;},sM=(T,x,y)=>sd(T,x,y)/255,sD=(T,x,y)=>sd(T,x,y)/16384;
 self.onmessage=e=>{const d=e.data;
  if(d.art){A=d.art;return;}
  if(d.size){Z=d.size;y0=d.y0;y1=d.y1;const n=Z*(y1-y0);PX=new Float32Array(n);PY=new Float32Array(n);RR=new Float32Array(n);SH=new Float32Array(n);GL=new Float32Array(n);LG=new Float32Array(n);BU=new Float32Array(n);
   for(let y=y0;y<y1;y++)for(let x=0;x<Z;x++){const k=(y-y0)*Z+x,px=((x+.5)*2-Z)/Z,py=((y+.5)*2-Z)/Z,r=sqrt(px*px+py*py);PX[k]=px;PY[k]=py;RR[k]=r;LG[k]=-Math.log(Math.max(r,.04));if(r>1)continue;
    SH[k]=1-.24*ss(.82,.95,r)*ss(-.9,.9,.75*-px+.65*-py+.25)-.08*ss(.6,.93,r);
    const gx=px+.40,gy=py+.50,q=gx*.8+gy*.6,v=-gx*.6+gy*.8;GL[k]=.13*exp(-(q*q*11+v*v*2.4))+.05*exp(-((px-.46)**2*12+(py-.54)**2*12));
    // small foam bubbles along the cup's edge
    if(r>.80&&r<.95){let b=0;for(const f of[26,44]){const gx=px*f+60,gy=py*f+60,ix=fl(gx),iy=fl(gy);for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){const n1=h1(ix+i+.3,iy+j+.6);if(n1<.45)continue;const cx=ix+i+.25+.5*h1(ix+i+4.4,iy+j+1.7),cy=iy+j+.25+.5*h1(ix+i+8.2,iy+j+3.3),R=.12+.30*(n1-.45),dd=sqrt((gx-cx)**2+(gy-cy)**2)/R;if(dd<1.15){const ed=exp(-((dd-.92)**2)*70),hi=exp(-(((gx-cx)/R+.35)**2+((gy-cy)/R+.35)**2)*14);b+=(-.20*ed+.34*hi)*(f===26?1:.8);}}}BU[k]=b*ss(.82,.91,r+.05*(N(px*3+4,py*3)-.5));}}
   return;}
  const {a:ia,b:ib,A:TW,E,SP,D,K}=d.u;if(K.key!==lookKey)look(K);const gw=255*K.glow,TA=A[ia],TB=A[ib],DA=A[ia+5],DB=A[ib+5],mor=4*E*(1-E),out=new Uint8ClampedArray(Z*(y1-y0)*4),TAU=Math.PI*2;
  for(let i=0,n=Z*(y1-y0);i<n;i++){const r=RR[i],o=i*4;if(r>=1)continue;const px=PX[i],py=PY[i];
   if(r>.955){const la=.5+.5*(-.64*px-.77*py)/r,f=ss(.955,.967,r);let L=(.62+.36*la)*(.76+.24*f)+.08*(1-Math.abs((r-.978)/.022));L=L>1?1:L;out[o]=255*L*.975;out[o+1]=255*L*.96;out[o+2]=255*L*.935;out[o+3]=255*ss(1,1-3/Z,r);continue;}
   // the twist of the letters: the middle turns furthest, what lies on it is drawn out into threads
   const tw=-D*(TW*(2.05*LG[i]+.25)+SP),c=cos(tw),s=sin(tw),qx=(c*px-s*py)/.955,qy=(s*px+c*py)/.955;
   const w1=N(qx*1.3+2,qy*1.3+7)-.5,m1=N(qx*2.1+1.8*w1+3,qy*2.1+1.8*w1),fk=N(qx*13,qy*13+8),st=N(qx*3.2+3*w1,qy*9+2);
   let base=.185+.20*(m1-.48)+.11*(fk-.5)+.10*(st-.5)-.10*ss(.70,.95,r);base-=.16*DEEP(qx,qy)*ss(.15,.8,r);
   // one image's milk, or the next one's, or (fully twisted) its outline on the way from one to the other
   let f,det;const tex=T=>.66+.36*sM(T,qx,qy)-.05*ss(.45,.75,N(qx*4+1,qy*9+3));
   if(E<=0){f=sD(DA,qx,qy);det=tex(TA);}else if(E>=1){f=sD(DB,qx,qy);det=tex(TB);}
   else{const a=sD(DA,qx,qy),b=sD(DB,qx,qy);f=a+(b-a)*E+mor*.10*(N(qx*5+2,qy*5+2)-.5);const u=tex(TA),w=tex(TB);det=u+(w-u)*E;}
   if(TW>0)f+=TW*(.030*(N(qx*11+4,qy*11+9)-.5)+.016);
   const soft=.020+TW*(.010+.012*LG[i]),ml=ss(-soft,soft*1.15,f);let milk=ml*det;
   if(f<0)base-=.07*exp(f*22)*(1-.6*TW);base+=.05*exp(-Math.abs(f)*7)*(1-ml);
   if(TW>0){base+=TW*(.16*ss(.40,.62,N(qx*3.1+5,qy*3.1+2))*(1-ss(.65,.93,r))-.02);milk=Math.max(milk,TW*.55*(1-ss(.02,.10,r)));}// crema drawn out with it
   milk=milk<0?0:milk>1?1:milk;let v=base+(1-base)*milk;v=v<0?0:v>1?1:v;
   const ti=(v*1024)|0,s0=SH[i],gl=GL[i]*.8,lip=ss(.955,.935,r),bu=BU[i];
   let R=CR[ti],G=CG[ti],B=CB[ti];R=(R+bu*.45)*s0+gl;G=(G+bu*.38)*s0+gl*.96;B=(B+bu*.28)*s0+gl*.88;
   out[o]=R*gw*(.66+.34*lip);out[o+1]=G*gw*(.6+.4*lip);out[o+2]=B*gw*(.5+.5*lip);out[o+3]=255;}
  self.postMessage({y0,buf:out.buffer},[out.buffer]);};
 self.postMessage({ready:1});
