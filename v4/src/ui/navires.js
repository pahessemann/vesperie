import { forme, disque } from './soldats.js';

export function navire(c,type,ton,temps=0){
  const encre='#102934',creme='#fff5cd',acier='#819ba7',ombre='#40586a',roux='#b94e36',or='#f8b546';
  const f=(d,a,b=encre,w=1.6)=>forme(c,d,a,b,w);
  const hublots=(x,y,n,p,r=1.25)=>{for(let i=0;i<n;i++)disque(c,x+i*p,y,r,encre);};
  const pavillon=(x,y)=>{c.save();c.translate(x,y);c.scale(1,.92+Math.cos(temps*4)*.1);
    f('M0 0Q-5 -3 -10 0L-17 -1L-14 3L-17 6Q-10 8 -6 5L0 6Z',ton,encre,1);
    f('M0 1L-6 2L-10 4L-6 3L0 4Z',creme,null);c.restore();};
  c.save();c.lineJoin='round';c.lineCap='round';
  c.scale(type==='corsaire'?.76:1,1);
  f('M-80 0L-122 -6L-111 0L-146 1L-96 4L-122 7L-42 5L-28 9L62 6L94 -4L74 -4Z','#d4fff9a8',null);
  f('M-85 -4L-104 -7L-95 -3L-120 -2L-88 1L-102 3L-55 2L-8 5L56 4L87 -6L80 -8Z','#fffdf0',null);
  c.translate(0,Math.sin(temps*1.6)*.8);c.rotate(.008*Math.cos(temps*1.6));
  if(type==='cargo'){
    f('M-71 -18L-73 -48H-62L-60 -18Z',roux);
    f('M-73 -48H-62V-44H-73Z',encre);
    f('M-71 -41H-63L-63 -38H-71Z',creme,null);
    f('M-54 -38V-63M-60 -51H-43M-45 -38L-54 -58L-67 -36',null,encre,1.3);
    pavillon(-54,-62);
    f('M-64 -18V-33H-56V-42H-32V-33H-36V-24H-27V-14Z',creme);
    f('M-65 -32H-55V-41H-47V-16H-64Z',acier,null);
    f('M-57 -39H-32V-34H-57Z',ombre);
    f('M-58 -42H-30M-64 -32H-32M-67 -23H-29',null,encre,1.5);
    f('M-48 -39V-35M-43 -39V-35M-37 -39V-35',null,'#bdebe2',1.8);
    hublots(-59,-28,5,5);
    for(const [x,y,a] of [[-25,-31,or],[-2,-31,'#449690'],[27,-31,roux],[-25,-21,roux],[-2,-21,'#c78542'],[27,-21,or],[50,-21,'#468884']]){
      c.save();c.translate(x,y);f('M0 0H22V10H0Z',a);
      f('M0 1H21M2 3V7M6 3V7M10 3V7M14 3V7M18 3V7',null,'#fff0c078',1);
      f('M0 8H22V10H0Z','#0a26394d',null);c.restore();
    }
    f('M20 -17V-49H24V-19M23 -48L45 -39V-36L24 -42',or);
    f('M44 -38V-33M22 -48L-7 -32M23 -48L62 -22M70 -20V-34M64 -31H74',null,encre,1);
    f('M-88 -21H-66L-61 -17H57L63 -23H92L79 -2L63 1H-72L-84 -6Z',ombre,encre,2.4);
    f('M-86 -19H-66L-61 -15H58L64 -21H89L79 -8H-82Z',ton,null);
    f('M-85 -17L-65 -14H59L65 -19L87 -20L84 -17L62 -11H-83Z','#ffffff55',null);
    f('M-80 -6H65L81 -8L77 -3L60 0H-70Z',roux,null);
    f('M-87 -20H-66L-61 -16H59L64 -22H91',null,creme,1.5);
    hublots(-73,-12,6,6);hublots(46,-12,4,5);
    disque(c,76,-16,2.5,encre);
    f('M71 -17L68 -12L63 -12L67 -17Z',creme,null);
  }
  if(type==='croiseur'){
    f('M-80 -14V-34M-80 -33L-40 -16M-29 -17L1 -64L42 -19M-66 -20L2 -54',null,encre,1);
    pavillon(-80,-34);
    for(const x of [-46,-27]){
      c.save();c.translate(x,0);
      f('M-5 -20L-12 -43H1L8 -22Z',ombre);
      f('M-10 -40H1L2 -35H-8Z',roux,null);
      f('M-7 -32H3L5 -25H-4Z',acier,null);c.restore();
    }
    f('M-16 -23L-6 -42L-1 -65H3L9 -39L16 -23Z',acier);
    f('M-10 -46H12M-12 -51H14M2 -51V-72M-3 -63H7M-2 -67H6',null,encre,1.5);
    f('M-51 -17V-25H-21V-31H-9V-41H17L14 -32H18V-22H30V-15Z',acier);
    f('M-50 -24H-18V-30H-8V-22H-50ZM-6 -40H0V-18H-11Z',ombre,null);
    f('M-11 -41H18L16 -36H-9Z',encre);
    f('M-4 -39H-1M2 -39H5M8 -39H11M14 -39H16M-18 -31H17',null,creme,1.25);
    hublots(-12,-27,6,5);
    for (const [x,y,s] of [[-60,-16,-1],[27,-22,1],[49,-17,1]]){
      c.save();c.translate(x,y);c.scale(s,1);
      f('M5 -7L30 -11L30 -8L7 -4Z',acier);
      f('M-11 0V-6L-7 -10H6L11 -6V0Z',ombre);
      f('M-9 -6L-6 -9H6L9 -6H4L2 -2H-9Z',acier,null);
      f('M-6 -9H6',null,creme,1.4);c.restore();
    }
    f('M-94 -17H-18L-12 -20H41V-17H62L97 -23L83 -4L62 1H-74L-90 -7Z',ombre,encre,2.4);
    f('M-92 -16H62L93 -21L87 -14L58 -10H-87Z',acier,null);
    f('M-90 -16H-64L-49 -4H-75L-87 -9ZM-49 -16H-43L-28 -4H-34Z',ton,null);
    f('M-85 -7L-64 -4H59L86 -9L80 -4L60 0H-72Z',roux,null);
    f('M-93 -17H63L95 -23',null,creme,1.4);
    hublots(-32,-12,16,5,1);
    f('M73 -16L68 -10H71L76 -16ZM79 -17L74 -11H77L82 -17Z',creme,null);
  }
  if(type==='corsaire'){
    f('M-25 -26L-38 -59H-34L-18 -26M-42 -47H-16M-27 -30L-11 -50V-20M-32 -54L17 -26M-36 -53L-74 -13',null,encre,1.8);
    pavillon(-36,-58);
    f('M-56 -17L-62 -31H-41L-35 -13',ombre);
    f('M-61 -31H-42L-40 -26H-59Z',roux);
    f('M-39 -14L-34 -27H-19L-15 -39H14L23 -28H29L37 -16Z',ombre);
    f('M-18 -38H15L20 -31H-20Z','#214353');
    f('M-19 -38H15M8 -37L11 -31M0 -37V-31M-9 -37L-11 -31',null,creme,1.3);
    f('M-18 -29H23L31 -20L11 -19Z',acier,null);
    f('M-38 -21H14L27 -16H-40Z',ton,null);
    f('M38 -21L44 -31H57L62 -25V-19ZM54 -30L82 -36L83 -33L57 -26Z',ombre);
    f('M-87 -20L-35 -17L28 -20L97 -31L74 -6L49 0H-64L-81 -6Z','#243d4a',encre,2.5);
    f('M-82 -18L-29 -14L27 -18L94 -29L83 -21L22 -13L-40 -10Z',acier,null);
    f('M-81 -13L-38 -10L-6 -15L-20 -6L21 -10L-22 -1H-64Z',ton,null);
    f('M-71 -4L56 -6L80 -12L73 -5L50 1H-60Z',roux,null);
    f('M-87 -20L-35 -17L28 -20L97 -31',null,creme,1.5);
    f('M48 -18L78 -22L59 -10L65 -17L45 -13Z',or,null);
    hublots(-25,-25,5,6);
  }
  f('M38 2L64 -2L77 -7L86 -6L96 -10L89 -4L94 -3L82 -2L70 2L80 3L48 4L52 2L27 3Z','#f4fff5',null);
  f('M-108 1L-91 -4L-85 -2L-78 -4L-61 1L-75 0L-66 3Z','#f4fff5',null);
  c.restore();
}
