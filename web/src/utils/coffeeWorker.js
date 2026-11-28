/* eslint-disable */
// De'Longezzi Coffee (2D BREW effect, coffee.js): one background thread; draws its rows of the round picture pixel by
// pixel (shape maps of the map and the letters, one noise table, lit from a height). From Images/effects/nebula.html.
 const TAU=Math.PI*2,fl=Math.floor;
 const h1=(x,y)=>{x=(x*123.34)%1;y=(y*456.21)%1;if(x<0)x+=1;if(y<0)y+=1;const d=x*(x+45.32)+y*(y+45.32);x+=d;y+=d;const v=x*y;return v-fl(v);};
 const ss=(a,b,x)=>{x=(x-a)/(b-a);x=x<0?0:x>1?1:x;return x*x*(3-2*x);};
 // one table of layered noise: 512 px = 16 cells, wraps round
 const NS=512,NM=511,F=new Float32Array(NS*NS);
 {let amp=.5;for(let o=0;o<5;o++){const n=16<<o,st=NS/n,g=new Float32Array(n*n);for(let i=0;i<n*n;i++)g[i]=h1(i%n+o*37.7+.31,fl(i/n)+o*11.3+.17);
  const ix=new Int32Array(NS),jx=new Int32Array(NS),fx=new Float32Array(NS);for(let x=0;x<NS;x++){const q=x/st,k=fl(q),f=q-k;ix[x]=k;jx[x]=(k+1)%n;fx[x]=f*f*(3-2*f);}
  for(let y=0;y<NS;y++){const a=ix[y]*n,b=jx[y]*n,fy=fx[y];for(let x=0;x<NS;x++){const k=ix[x],j=jx[x],f=fx[x],u=g[a+k]+(g[a+j]-g[a+k])*f,v=g[b+k]+(g[b+j]-g[b+k])*f;F[y*NS+x]+=amp*(u+(v-u)*fy);}}amp*=.5;}}
 const N=(x,y)=>{x*=32;y*=32;const X=fl(x),Y=fl(y),a=x-X,b=y-Y,r0=(Y&NM)*NS,r1=((Y+1)&NM)*NS,c0=X&NM,c1=(X+1)&NM,u=F[r0+c0]+(F[r0+c1]-F[r0+c0])*a,v=F[r1+c0]+(F[r1+c1]-F[r1+c0])*a;return u+(v-u)*b;};
 const bub=(px,py,k,wrap,arm)=>{const ix=fl(px),iy=fl(py),fx=px-ix,fy=py-iy;let d0=0,y0=0;for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++){let cx=ix+x,cy=iy+y;if(wrap)cy=((cy%wrap)+wrap)%wrap;const n=h1(cx+3.1,cy+3.7),m=h1(cx+n+7.1,cy+n+7.3),rr=(arm?.10+.36*n*n:.10+.32*n*n)*k,dx=x+.2+.6*n-fx,dy=y+.2+.6*m-fy,d=1-Math.sqrt(dx*dx+dy*dy)/rr;if(d>d0){d0=d;y0=m;}}bub.y=y0;return d0;};
 // foam and arm bubbles, drawn once
 const FS=512,foamT=new Float32Array(FS*FS);for(let j=0;j<FS;j++)for(let i=0;i<FS;i++){const x=i/FS*2.04-1.02,y=j/FS*2.04-1.02,r2=x*x+y*y;if(r2<.36||r2>1.05)continue;let v=.36+.34*N(x*22,y*22);let b=bub(x*13,y*13,1);if(bub.y>.35)v-=.75*ss(0,.55,b);b=bub(x*27+4,y*27+4,1.05);if(bub.y>.3)v-=.5*ss(0,.5,b);foamT[j*FS+i]=v<.03?.03:v;}
 const AW=256,AH=768,armT=new Float32Array(AW*AH);for(let j=0;j<AH;j++)for(let i=0;i<AW;i++){const b=bub(-12+i/AW*12.5,j/AH*30,1,30,1);armT[j*AW+i]=bub.y>.3?ss(.05,.4,b):0;}
 const bil=(T,W,H,x,y)=>{if(x<0)x=0;if(y<0)y=0;if(x>W-1.01)x=W-1.01;if(y>H-1.01)y=H-1.01;const X=x|0,Y=y|0,a=x-X,b=y-Y,k=Y*W+X,u=T[k]+(T[k+1]-T[k])*a,v=T[k+W]+(T[k+W+1]-T[k+W])*a;return u+(v-u)*b;};
 const G=new Uint8ClampedArray(4096);for(let i=0;i<4096;i++){let c=i/4095;c=c+(c*c*(3-2*c)-c)*.55;G[i]=255*Math.pow(c,.8);}
 const P22=new Float32Array(1025);for(let i=0;i<=1024;i++)P22[i]=Math.pow(i/1024,22);
 const NR=new Float32Array(256),NG=new Float32Array(256),NBu=new Float32Array(256); // the colours in use, against the effect's own (1 = its own): a dark coffee, b crema, c cream
 let lookKey='',a0=1,a1=1,a2=1,b0=1,b1=1,b2=1,c0=1,c1=1,c2=1;
 const look=K=>{lookKey=K.key;[a0,a1,a2]=K.dark;[b0,b1,b2]=K.crema;[c0,c1,c2]=K.cream;
  // the nebula: black coffee, mahogany, caramel, cream
  const S=[[0,.012,.006,.004,0,0],[.16,.06,.02,.01,.35,0],[.34,.24,.075,.028,1,0],[.52,.50,.21,.065,1,0],[.70,.80,.45,.155,1,0],[.86,.97,.76,.42,1,.5],[1,1,.95,.80,1,1]].map(([t,r,g,b,u,w])=>{
   const m=(v,q)=>Math.min(1,v*((1-u)*K.dark[q]+u*((1-w)*K.crema[q]+w*K.cream[q])));return[t,m(r,0),m(g,1),m(b,2)];});
  for(let i=0;i<256;i++){const t=i/255;let j=0;while(j<5&&t>S[j+1][0])j++;const a=S[j],b=S[j+1],f=ss(0,1,(t-a[0])/(b[0]-a[0]));NR[i]=a[1]+(b[1]-a[1])*f;NG[i]=a[2]+(b[2]-a[2])*f;NBu[i]=a[3]+(b[3]-a[3])*f;}};
 let Z=0,y0=0,y1=0,L,M,HB,CB,DK,RR,LG,ND,NF,NH,FO;
 self.onmessage=e=>{const d=e.data;
  if(d.sdf){L=d.sdf.l;M=d.sdf.m;return;}
  if(d.size){Z=d.size;y0=d.y0;y1=d.y1;const n=Z*(y1-y0+1);HB=new Float32Array(n);CB=new Float32Array(n);DK=new Float32Array(n);ND=new Float32Array(n);NF=new Float32Array(n);NH=new Float32Array(n);FO=new Float32Array(n);RR=new Float32Array(n);LG=new Float32Array(n);for(let y=y0;y<=y1;y++)for(let x=0;x<Z;x++){const k=(y-y0)*Z+x,px=((x+.5)*2-Z)/Z*1.01,py=-((y+.5)*2-Z)/Z*1.01,r=Math.sqrt(px*px+py*py);RR[k]=r;LG[k]=-Math.log(Math.max(r,.035));DK[k]=N(px*2+2,py*2+2);}return;}
  const {A,C,X,SP,D,T,K}=d.u;if(K.key!==lookKey)look(K);const ro=.022*(.45+.55*X),fr=-D*(.5*A+SP),cf=Math.cos(fr),sf=Math.sin(fr),eb=.80-.015*X,ek=.075+.04*X;
  const out=new Uint8ClampedArray(Z*(y1-y0)*4);
  for(let y=y0;y<=y1;y++)for(let x=0;x<Z;x++){const k=(y-y0)*Z+x,r=RR[k];if(r>1.02){HB[k]=0;continue;}
   const px=((x+.5)*2-Z)/Z*1.01,py=-((y+.5)*2-Z)/Z*1.01,tw=-D*(A*(1.7*LG[k]+.2)+SP),c=Math.cos(tw),s=Math.sin(tw),qx=c*px-s*py,qy=s*px+c*py;
   let dl=0,dm=0;if(C<1){if(X>.5)dl=(bil(L,256,256,qx*128+127.5,127.5-qy*128)/255-.502)*.2125+.011;else dm=(bil(M,256,256,qx*128+127.5,127.5-qy*128)/255-.502)*.2125+.004;}
   let dd=dm+(dl-dm)*X,v=0,l=0;
   if(C<1&&dd>-.07){dd+=(N(qx*24,qy*24)-.5)*ro;const w=ss(0,.022,dd);if(w>0){const n=N(qx*18.5+5,qy*18.5+5)-.5,a=.56+.05*ss(0,.05,dd)+.1*K.grain*n,b=.5+.3*ss(0,.07,dd)+.24*K.grain*n;l=w*(a+(b-a)*X);}}
   v=l;
   if(C>0){// the coffee nebula: soft clouds folded into each other, bright threads between them
    const ux=qx*1.05+3.1,uy=qy*1.05+5.7,w1=N(ux*1.6,uy*1.6)-.5,w2=N(ux*1.6+7.3,uy*1.6+2.9)-.5;
    const f=N(ux*2.1+1.5*w1,uy*2.1+1.5*w2),g=N(ux*4.6-2*w2+4,uy*4.6+2*w1+9);
    ND[k]=ss(.30,.70,f);let t=1-Math.abs(2*g-.97)*4.2;NF[k]=t>0?t*t:0;NH[k]=w1+w2;v*=1-C;}
   let fo=0;if(r>.62){const rx=cf*px-sf*py,ry=sf*px+cf*py,ca=Math.abs(rx)/r,ed=eb+ek*ca*ca*ca+.14*(N(rx*3.2+9,ry*3.2+9)-.5)+.03*(N(rx*14,ry*14)-.5);fo=ss(ed-.02,ed+.05,r)*(1-C);if(fo>0){const t=bil(foamT,FS,FS,(rx+1.02)/2.04*FS,(ry+1.02)/2.04*FS);v+=(t-v)*fo;}}
   let cr=(dd*9<0?0:dd*9>1?1:dd*9)*.45+.35;cr+=(.35+.5*ss(.85,1,r)-cr)*fo;
   FO[k]=fo;HB[k]=v<0?0:v>1?1:v;CB[k]=cr;}
  const cS=Math.cos(-D*SP),sS=Math.sin(-D*SP);const star=(x,y)=>{const gx=x*15+40,gy=y*15+40,ix=gx|0,iy=gy|0,hh=h1(ix+.7,iy+.3);if(hh<.62)return 0;const ox=.25+.5*h1(ix+5.1,iy+2.2),oy=.25+.5*h1(ix+9.4,iy+6.6),dx=gx-ix-ox,dy=gy-iy-oy,dd=dx*dx+dy*dy,sz=.0025+.014*(hh-.62)*(hh-.62)*7;if(dd>sz*9)return 0;const tw=.65+.35*Math.sin(T*3+hh*60);return Math.exp(-dd/sz)*tw*1.1;};
  const e3=2/Z*3.6*1.0,Lx=.5311,Ly=.5987,Lz=.5987;
  for(let y=y0;y<y1;y++)for(let x=0;x<Z;x++){const k=(y-y0)*Z+x,r=RR[k];if(r>=1)continue;const h=HB[k],hx=x<Z-1?HB[k+1]:h,hy=y>y0?HB[k-Z]:h+(h-HB[k+Z]);
   const px=((x+.5)*2-Z)/Z*1.01,py=-((y+.5)*2-Z)/Z*1.01;let dr=(.035+.05*DK[k])*a0,dg=(.016+.022*DK[k])*a1,db=(.009+.01*DK[k])*a2;
   const vg0=1-.28*ss(.55,1,-.6*px+.8*py);if(C<=0&&h<=.02&&r<.93){const o=((y-y0)*Z+x)*4;const vd=vg0*K.glow*4095;out[o]=G[Math.min(4095,dr*vd)|0];out[o+1]=G[Math.min(4095,dg*vd)|0];out[o+2]=G[Math.min(4095,db*vd)|0];out[o+3]=255;continue;}
   let nx=h-hx,ny=h-hy,nz=e3*(1+(1/K.grain-1)*(1-FO[k]));const il=1/Math.sqrt(nx*nx+ny*ny+nz*nz);nx*=il;ny*=il;nz*=il;let df=nx*Lx+ny*Ly+nz*Lz;const rz=2*df*nz-Lz;if(df<0)df=0;const sp=rz>0?P22[(rz*1024)|0]||0:0;
   const a=ss(.25,.75,h),b=ss(.62,1,h)*ss(.3,.8,CB[k])*.9,c=ss(.05,.45,h);let R=(.56+.37*a)*b0,Gc=(.27+.35*a)*b1,B=(.075+.195*a)*b2;R+=(c0-R)*b;Gc+=(.9*c1-Gc)*b;B+=(.68*c2-B)*b;R=.23*b0+(R-.23*b0)*c;Gc=.075*b1+(Gc-.075*b1)*c;B=.02*b2+(B-.02*b2)*c;
   R*=.6+.62*df;Gc*=.36+.84*df;B*=.22+.94*df;const m=ss(.02,.16,h),sq=sp*ss(.1,.4,h)*.38;R=dr+(R-dr)*m+sq*c0;Gc=dg+(Gc-dg)*m+.87*sq*c1;B=db+(B-db)*m+.66*sq*c2;
   const vg=1-.28*ss(.55,1,-.6*px+.8*py),rm=.5*ss(.935,.985,r)*ss(.1,1,.7557*px-.6549*py);R=R*vg+rm*(1-C)*b0;Gc=Gc*vg+.74*rm*(1-C)*b1;B=B*vg+.4*rm*(1-C)*b2;
   if(C>0){// nebula colours: black coffee, mahogany, caramel, cream; a glowing heart, the far edge dark
    const core=Math.exp(-r*r*26),halo=Math.exp(-r*3.1),n0=ND[k],th=NF[k];
    let t=n0*(.30+.62*halo+.16*(1-r))+th*(.10+.34*n0)*(.5+.8*halo)+core*.85;t=t>1?1:t;const ti=(t*255)|0,hu=NH[k]*2.2,red=hu<0?0:hu>1?1:hu;
    let nR=NR[ti],nG=NG[ti],nB=NBu[ti];nG*=1-.26*red*(1-t);nB*=1-.18*red*(1-t);
    nR+=.30*halo*halo*b0;nG+=.15*halo*halo*b1;nB+=.06*halo*halo*b2;
    const rim=1-.55*ss(.72,1,r);nR*=rim;nG*=rim;nB*=rim;
    // crema stars: they turn with the whole, not with the twist
    const sx=cS*px-sS*py,sy=sS*px+cS*py,st=star(sx,sy);if(st>0){const b=st*(.55+.45*(1-n0));nR+=b*c0;nG+=.88*b*c1;nB+=.66*b*c2;}
    const q=1-C;R=R*q+nR*C;Gc=Gc*q+nG*C*(.35+.65*C);B=B*q+nB*C*(.1+.9*C);}
   const o=((y-y0)*Z+x)*4,al=ss(0,3/Z,1-r);R*=K.glow;Gc*=K.glow;B*=K.glow;out[o]=G[R>1?4095:R*4095|0];out[o+1]=G[Gc>1?4095:Gc*4095|0];out[o+2]=G[B>1?4095:B*4095|0];out[o+3]=255*al;}
  self.postMessage({y0,buf:out.buffer},[out.buffer]);};
 self.postMessage({ready:1});
