// Sample car list: brand:model/body type. s saloon, u SUV, h hatchback, p pickup, v van. Add models here.
export const CARS=('Toyota:Corolla/s,Camry/s,RAV4/u,Highlander/u,Yaris/h,Hilux/p,Hiace/v,Sienna/v,Land Cruiser/u;'
  +'Honda:Accord/s,Civic/s,CR-V/u,Pilot/u,Fit/h,Odyssey/v;'
  +'Lexus:ES 350/s,RX 350/u,GX 460/u;'
  +'Mercedes-Benz:C-Class/s,E-Class/s,GLK/u,ML/u,Sprinter/v;'
  +'Hyundai:Elantra/s,Sonata/s,Tucson/u,Santa Fe/u,i10/h;'
  +'Kia:Rio/h,Cerato/s,Sportage/u,Sorento/u,Picanto/h;'
  +'Nissan:Almera/s,Altima/s,X-Trail/u,Pathfinder/u,Navara/p,Note/h;'
  +'Ford:Focus/h,Fusion/s,Escape/u,Edge/u,Explorer/u,Ranger/p,Transit/v;'
  +'Volkswagen:Golf/h,Passat/s,Jetta/s,Tiguan/u,Polo/h;'
  +'BMW:3 Series/s,5 Series/s,X3/u,X5/u;'
  +'Peugeot:206/h,307/h,406/s,508/s,3008/u;'
  +'Mazda:Mazda3/s,Mazda6/s,CX-5/u,Demio/h;'
  +'Mitsubishi:Lancer/s,Outlander/u,Pajero/u,L200/p;'
  +'Suzuki:Swift/h,Alto/h,Vitara/u;'
  +'Subaru:Impreza/h,Forester/u,Outback/u;'
  +'Audi:A4/s,A6/s,Q5/u;'
  +'Chevrolet:Cruze/s,Malibu/s,Equinox/u;'
  +'Isuzu:D-Max/p,MU-X/u;'
  +'Land Rover:Discovery/u,Range Rover/u;'
  +'Volvo:S60/s,XC90/u;'
  +'Renault:Logan/s,Duster/u,Clio/h;'
  +'Innoson:Fox/s,G5/u,Caris/s').split(';').flatMap(x=>{const[b,l]=x.split(':');return l.split(',').map(y=>{const[m,t]=y.split('/');return{b,m,t}})});
export const BRANDS=[...new Set(CARS.map(c=>c.b))];
export const COL={Silver:'#b4bcc8',Black:'#2b303a',White:'#f7f8fa',Red:'#c4262b',Blue:'#2d62c4',Gold:'#c5a262',Grey:'#717a88',Green:'#2f6b4f'};
export const BT={s:'Saloon',u:'SUV',h:'Hatchback',p:'Pickup',v:'Van or bus'};
const SH={s:['M13 74V62Q14 54 30 52L66 46Q88 24 112 23H146Q168 25 186 45L214 50Q228 53 228 74Z','M78 45Q94 30 112 29H124V45ZM130 29H146Q162 31 174 45H130Z'],
u:['M12 74V52Q14 46 28 44L62 40Q76 17 96 16H190Q208 18 214 40L226 46 228 74Z','M75 40Q86 23 98 22H122V40ZM128 22H160V40H128ZM166 22H188Q199 24 204 40H166Z'],
h:['M16 74Q14 54 32 50L70 44Q90 22 114 21H178Q200 24 208 46L214 74Z','M82 43Q98 28 114 27H132V43ZM138 27H176Q190 29 197 43H138Z'],
p:['M12 74V52Q14 46 30 45L60 42Q74 20 94 19H138Q145 20 147 41H226L228 74Z','M73 41Q83 26 96 25H108V41ZM114 25H136L139 41H114Z'],
v:['M12 74L14 50Q22 44 36 40 50 14 72 12H216Q226 13 227 24L228 74Z','M49 39Q58 20 74 19H88V39ZM95 19H138V38H95ZM145 19H214V38H145Z']};
export const pic=(t,c)=>{const[a,w]=SH[t]||SH.s,h=x=>`<circle cx="${x}" cy="75" r="16" fill="#1a1e27"/><circle cx="${x}" cy="75" r="8.5" fill="#c3cad6"/><circle cx="${x}" cy="75" r="3" fill="#5c6575"/>`;return`<svg viewBox="0 0 240 98" role="img" aria-label="${BT[t]||'Car'} shape"><ellipse cx="120" cy="91" rx="106" ry="5" fill="#0003"/><path d="${a}" fill="${COL[c]||'#b4bcc8'}" stroke="#0005"/><path d="M13 63H228V74H13Z" fill="#0002"/><path d="${w}" fill="#26405f"/><path d="M127 48V70M112 53h8M150 53h8" stroke="#0005" stroke-width="2"/><rect x="14" y="54" width="9" height="6" rx="3" fill="#ffe9a3"/><rect x="219" y="54" width="8" height="8" rx="2" fill="#d8322c"/>${h(58)}${h(186)}</svg>`};
