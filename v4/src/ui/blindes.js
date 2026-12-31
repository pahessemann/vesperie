// Dessin au sol, de trois quarts. Même silhouette à la caserne et sur la carte.
const paths=new Map();
export function blinde(c,k,ton,lourd,feu=false){
  const noir='#132530',flanc='#384d5a',coque='#637f87';
  const face='#98b1ad',bord='#d9e3ca',or='#ffd071';
  const p=(d,f,b=noir,w=1.65)=>{
    if(!paths.has(d))paths.set(d,new Path2D(d));
    const a=paths.get(d);
    if(f){c.fillStyle=f;c.fill(a);}
    if(b){c.strokeStyle=b;c.lineWidth=w;c.stroke(a);}
  };
  c.save();
  c.lineJoin='round';c.lineCap='round';
  c.fillStyle='#19282e57';c.beginPath();c.ellipse(1,0,29,5,0,0,7);c.fill();
  if(!lourd){semi(c,k,ton,feu,p);c.restore();return;}
  p('M-16-10L20-10L25-6L21-1H-13Z','#1d343b');
  p('M-24-10L-12-17H12L25-10L22-4L-21-3Z',flanc);
  p('M-25-10L-22-12H12L16-9L14-4L9 0H-19L-24-4Z','#34444b',noir,2.4);
  const t=k*1.35;
  for(let i=0;i<5;i++){
    c.save();c.translate(i*7-18,-5.7);c.rotate(t);
    c.beginPath();c.arc(0,0,3.55,0,7);c.fillStyle=coque;c.fill();c.strokeStyle=noir;c.lineWidth=1.5;c.stroke();
    c.fillStyle='#21313c';c.fillRect(-1.3,-1.3,2.6,2.6);c.fillStyle=face;c.fillRect(-.9,-2.8,1.8,1);
    c.restore();
  }
  c.fillStyle='#a5a998';
  for(let j=0;j<7;j++)c.fillRect(-19+j*4.4-((t*3)%4.4),-1,2.5,1.1);
  p('M-27-10L-23-15L-15-19H10L25-12L15-9H-24Z',coque);
  p('M-23-15L-15-19H10L25-12L14-10L5-15Z',face,null);
  p('M-24-14H5L14-10H-26Z',ton,noir,1);
  p('M-23-14H5M16-11L23-12',null,bord,1.3);
  p('M-21-13L-18-10M-16-13L-13-10',null,'#fdf1d1',1.8);
  p('M16-9L25-12L24-7L16-5Z',flanc,noir,1.15);
  p('M18-8L21-8',null,or,1.9);
  c.translate(0,Math.sin(k*2)*.38);
  p('M-14-23L-18-39M-12-22L-13-36',null,noir,1.2);
    p('M-21-19L-18-28L-9-32H5L15-26L12-18L5-15H-13Z',flanc,noir,2.1);
    p('M-17-27L-8-31H4L13-26L3-24Z',face,null);
    p('M-18-26L3-24L7-17H-14L-19-20Z',coque,noir,1.2);
    p('M-17-26L3-24',null,bord,1.5);
    p('M-20-24H-13V-18H-20Z',ton);
    p('M-12-29L-10-34H0L3-31L-3-29Z',coque);
    p('M-9-33H-1',null,bord,1);
    p('M-10-23H-2L-6-18Z',or,null);
    p('M-18-9H9L7-5H-16Z',flanc,noir,1.2);
    p('M-10-9V-5M-1-9V-5',null,noir,1.1);
  c.translate(feu?-3:0,-24);c.rotate(-.16);
  p('M6-3H32V3H6Z',flanc,noir,1.8);
  p('M9-1H32',null,bord,1.2);
  p('M29-4H37V4H29Z',coque,noir,1.8);
  p('M5-3L11-4L13 3L7 5L4 2Z',coque);
  if(feu){c.translate(37,0);p('M0 0L6-7L6-3L17-5L11 0L16 5L6 3L5 7Z','#ffb03f',null);p('M0 0L10-2L6 2Z','#fff7cb',null);}
  c.restore();
}
function semi(c,k,ton,feu,p){
  const encre='#162635', olive='#6c904e',soleil='#bcd879',flanc='#436047';
  const roue=(x,y,r,pneu)=>{
    c.save();c.translate(x,y);c.rotate(k);
    const rond=(d,f)=>{c.beginPath();c.arc(0,0,d,0,Math.PI*2);c.fillStyle=f;c.fill()};
    rond(r,encre);
    if(pneu){
      for(let i=0;i<12;i++){
        c.rotate(Math.PI/6);c.fillStyle='#32404a';c.fillRect(-1.25,-r-.12,2.5,1.7);
      }
    }
    rond(r*.66,olive);rond(r*.42,encre);rond(r*.24,'#c7c193');
    c.fillStyle=soleil;c.fillRect(-r*.1,-r*.63,r*.2,r*.24);c.restore();
  };
  c.save();
  roue(24,-7,7,true);
  p('M-28-13H3L7-9L2-1H-22L-28-6Z','#26363c',encre,2.5);
  for(let i=0;i<4;i++)roue(-21+i*7,-6,4.6,false);
  c.fillStyle='#879486';
  for(let i=0;i<7;i++)c.fillRect(-21+i*3.65-(k*4%3.65),-1.6,2.4,1.25);
  p('M-27-15L6-16L28-13L26-8H6L4-12H-28Z',flanc);
  c.translate(0,Math.sin(k*2)*.46);
  p('M-28-13L-29-24L-7-26L2-28L10-21L26-19L31-15L29-10H23L13-12H3Z',olive,encre,1.9);
  p('M-28-23L-20-26L-8-26L-13-22Z',soleil,null);
  p('M-28-21H-9L-6-15H-27Z',ton,encre,1.2);
  p('M-23-20L-20-18L-23-16M-17-20L-14-18L-17-16',null,'#f9e1a3',1.45);
  p('M-7-25L2-28L10-21L6-19L-5-20Z',encre);
  p('M-4-24L2-26L7-21L0-21Z','#9ed2ce',null);
  p('M6-20L11-22L27-19L22-16L12-16Z',soleil,encre,1);
  p('M23-16L30-16L29-10H23Z',flanc);
  p('M25-14H28',null,'#ffec93',2);
  p('M-30-13L-27-15H2L6-11H-29Z',olive,encre,1.25);
  p('M8-11L12-16H21L26-11',null,encre,3.8);
  p('M8-12L12-16H21L26-12',null,soleil,1.6);
  p('M-22-25L-26-39',null,encre,1.35);
  p('M-20-24L-17-30L-10-33L-3-31L1-27L-4-24Z',flanc);
  p('M-17-30L-10-33L-4-31L-8-29Z',soleil,null);
  p('M-19-28H-5V-24H-20Z',olive,encre,1);
  c.save();c.translate(feu?-2:0,0);
  p('M-5-30L14-34L15-31L-4-27Z',flanc,encre,1.5);
  p('M-5-30L13-33',null,soleil,.9);
  if(feu)p('M15-33L18-38L19-35L28-37L22-33L25-30L18-31Z','#ffbf4a',null);
  c.restore();c.restore();
  roue(17,-7,7.85,true);
}
