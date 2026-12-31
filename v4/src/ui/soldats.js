const formes=new Map(), nuit='#122634', or='#ffce6b', ivoire='#fff0c8';
export function forme(c,d,f,b,w=1){
  if (!formes.has(d)) formes.set(d,new Path2D(d));
  const p=formes.get(d);
  if(f){c.fillStyle=f;c.fill(p);}
  if(b){c.strokeStyle=b;c.lineWidth=w;c.stroke(p);}
}
export function disque(c,x,y,r,f,b,w=1){
  c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=f;c.fill();
  if(b){c.strokeStyle=b;c.lineWidth=w;c.stroke();}
}
export function soldat(c,k,ton,type='infanterie'){
  const officier=type==='general', genie=type==='ingenieurs', para=type==='paras';
  const tissu=officier?'#334756':para?'#596655':'#637057', clair=officier?'#728792':'#99a17a';
  const sombre=officier?'#20303d':'#3e4c40', cuir='#604431',peau='#d5996e',peauClair='#f1c79a';
  const f=(d,a,b=nuit,w=1.35)=>forme(c,d,a,b,w);
  c.save();
  c.scale(.44,.44);c.lineJoin='round';c.lineCap='round';
  c.fillStyle='#19282e57';c.beginPath();c.ellipse(1,0,13,2.4,0,0,7);c.fill();
  for(const cote of [-1,1]){
    c.save();c.translate(cote*2,-24);
    const pas=cote*k, genou=(1-pas*pas)*Math.max(0,cote)*.32;
    c.rotate(-pas*.48-genou);
    const pantalon=cote<0?sombre:tissu;
    f('M-3-1L3-2L3.7 8L2 13L-2 14L-3.5 9Z',pantalon);
    f('M0 0L3 1L3 9L0 6L1 10L-1 10Z',cote<0?tissu:clair,null);
    c.translate(0,11);c.rotate(Math.max(0,-pas)*.28+genou*1.6);
    f('M-3-1L2-2L3 4L2 8H-2L-3 5Z',pantalon);
    f('M-3 5L2 4L2 9L6 10L7 12L-3 12Z','#322d29',nuit,1.3);
    f('M-2 6L1 6L1 9L-1 10Z','#866949',null);
    f('M-2 12H6',null,nuit,1.6);c.restore();
  }
  c.translate(0,-Math.abs(k)*1.3);
  if(!officier){
    f(genie?'M-12-36L-11-40L-5-41L-4-24L-12-24Z':'M-10-37L-7-40L-3-38L-5-26H-11Z',cuir);
    f('M-10-35L-6-36V-29L-10-28Z','#9a8558',null);
    f('M-10-33L-7-34M-9-28L-7-28',null,nuit,1);
    if(genie){
      f('M-12-24L-17-47',null,nuit,3);
      f('M-12-25L-17-47',null,'#b88352',1.45);
      f('M-20-45L-14-46L-15-52L-19-54L-22-51Z','#a0adb1');
      f('M-17-47L-19-52',null,'#536875',1);
    }
  }
  f('M-5-38L1-41L6-37L10-28L5-26L-1-32Z',sombre);
  f('M-2-45L3-44L4-38L-2-36Z','#ae664a');
  f(officier?'M-7-39L0-41L6-39L5-29L10-15L1-16L-2-20L-5-16L-13-16L-7-29Z':'M-7-38L-2-41L5-39L6-31L7-23L-6-22L-7-30Z',tissu);
  f('M-6-37L0-39L3-36L0-27L-5-28Z',sombre,null);
  f('M0-39L5-38L5-32L2-28Z',clair,null);
  f('M-4-39L0-41L4-39L1-36Z',officier?'#ece7d5':'#373e34',nuit,.8);
  f('M-6-38L-4-40L4-28L1-27Z',officier?'#c89853':'#a78954',nuit,.8);
  f('M-6-29L6-30V-27L-6-26Z',cuir,nuit,.9);
  f('M-6-29H-1V-24H-6Z','#86704c',nuit,.9);
  f('M2-29H5V-27H2Z','#e7c583',null);
  if(officier){
    f('M-3-40L2-32L1-36L4-39L2-30Z','#132835',null);
    f('M-7-38L-3-40L-1-38L-7-36Z',or,nuit,.6);
    f('M2-35L3-34L5-35V-32H2Z',or,null);
    f('M-5-26L0-26L-3-17L-8-17Z',sombre,null);
    f('M-5-36L-4-17',null,ton,1.5);
  }
  f('M-4-49L4-49L5-46L6.5-44.8L5.1-44L4-41.3L1-41L-3-43Z',peau,nuit,1.15);
  f('M-4-47L0-48L-1-44L2-42L-2-42L-4-45Z',officier?'#8f8c79':'#5f4839',null);
  f('M1-47L4-47L4-45L6-45L4-44L1-44Z',peauClair,null);
  f('M2.4-46.1L4-46.2',null,nuit,1);
  f('M3-43L4.6-43',null,'#613c31',.65);
  if(officier){
    f('M-5-48L-7-53L5-55L7-52L5-49L8-48L4-47Z',tissu);
    f('M-5-49L5-50',null,or,1.25);
    f('M-5-52L5-54L2-52Z',clair,null);
    disque(c,2,-52,1,or);
  }else if(para){
    f('M-5-47L-7-50Q-6-55 1-54L6-52L5-48Z','#943743');
    f('M-5-51Q-2-54 2-53L4-52L-1-52Z','#e77360',null);
    disque(c,2.5,-50.5,1.1,ivoire);
    f('M-3-40L0-32L3-39',null,'#d7c8a9',1.6);
  }else{
    f('M-6-46L-6-50Q-5-55 1-54Q6-53 6-49L8-48L1-47L-3-45Z',genie?'#c79032':'#4d6353');
    f('M-5-50Q-3-54 1-53L4-51H0L-3-49Z',genie?'#ffe188':'#a0b491',null);
    f('M-5-47L5-49',null,genie?'#795333':'#223736',1.25);
    f('M-1-46L1-42L4-42',null,'#554835',.85);
  }
  if(!officier && !genie){
    f('M-6-32L-4-35L10-30L22-27L22-25L8-28L3-30L2-27L0-28L0-31Z','#2e3534',nuit,1.2);
    f('M4-31L8-30L8-25L5-25Z','#4a4b41',nuit,1);
    f('M5-31L13-29',null,'#aa7951',1.6);
    f('M4-32L7-34L9-33L9-31Z','#282e31',nuit,.8);
    f('M10-29L12-28L11-26L8-27Z',peau,nuit,.8);
  }
  c.save();c.translate(-5,-36);
  if(officier||genie)c.rotate(k*.47);
  f(officier||genie?'M-3-1Q1-5 3 0L2 7L4 13L0 15L-3 8Z':'M-3-1Q1-5 3 0L3 5L8 4L9 8L1 10L-2 7Z',tissu);
  f('M-2-1L1-2L2 2L-1 4Z',clair,null);
  f('M-3 1L2 0L2 4L-3 5Z',ton,nuit,.7);
  f('M-2 2L1 1',null,ivoire,.85);
  if(officier||genie)f('M0 14L4 12L5 16L2 18L0 17Z',cuir);
  else f('M7 5L10 4L11 7L8 8Z',peauClair,nuit,.9);
  c.restore();c.restore();
}
export function voilePara(c,k,ton){
  c.save();c.rotate(.06*Math.sin(k));c.lineJoin='round';
  forme(c,'M-16-29L-3-12M16-29L3-12M-6-29L-2-14M6-29L2-14',null,nuit,1);
  forme(c,'M-17-28Q-16-43 0-43Q16-43 17-28Q10-32 6-28Q0-31-6-28Q-11-32-17-28Z','#ffedc5',nuit,1.4);
  forme(c,'M-6-28Q-6-41 0-43Q6-41 6-28Q0-31-6-28Z',ton,nuit,1);
  forme(c,'M-16-29Q-14-36-10-37L-11-31Z M11-31L10-37Q14-36 16-29Z','#ce935a');
  c.scale(.84,.84);soldat(c,Math.sin(k)*.3,ton,'paras');c.restore();
}
