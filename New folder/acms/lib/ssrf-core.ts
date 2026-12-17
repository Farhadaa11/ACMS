import net from 'net';
const ipv4Number=(ip:string)=>ip.split('.').reduce((n,p)=>(n<<8)+Number(p),0)>>>0;
const inV4=(ip:string,network:string,bits:number)=>{const mask=bits===0?0:(0xffffffff<<(32-bits))>>>0;return(ipv4Number(ip)&mask)===(ipv4Number(network)&mask)};
function ipv6Number(raw:string):bigint{
 let ip=raw.toLowerCase().split('%')[0];
 if(ip.includes('.')){const i=ip.lastIndexOf(':');const v4=ip.slice(i+1).split('.').map(Number);if(v4.length!==4)throw new Error('Invalid IPv6 address');ip=ip.slice(0,i+1)+(((v4[0]<<8)|v4[1]).toString(16))+':'+(((v4[2]<<8)|v4[3]).toString(16))}
 const halves=ip.split('::');if(halves.length>2)throw new Error('Invalid IPv6 address');
 const left=halves[0]?halves[0].split(':'):[],right=halves.length===2&&halves[1]?halves[1].split(':'):[];
 const fill=halves.length===2?8-left.length-right.length:0;if(halves.length===1&&left.length!==8)throw new Error('Invalid IPv6 address');
 const words=[...left,...Array(Math.max(0,fill)).fill('0'),...right];if(words.length!==8)throw new Error('Invalid IPv6 address');
 return words.reduce((n,w)=>(n<<16n)|BigInt(parseInt(w||'0',16)),0n);
}
export function isPublicIp(ip:string):boolean{
 const family=net.isIP(ip);if(family===4){
  const blocked:[string,number][]=[['0.0.0.0',8],['10.0.0.0',8],['100.64.0.0',10],['127.0.0.0',8],['169.254.0.0',16],['172.16.0.0',12],['192.0.0.0',24],['192.0.2.0',24],['192.88.99.0',24],['192.168.0.0',16],['198.18.0.0',15],['198.51.100.0',24],['203.0.113.0',24],['224.0.0.0',4],['240.0.0.0',4]];
  return !blocked.some(([network,bits])=>inV4(ip,network,bits));
 }
 if(family===6){
  try{const n=ipv6Number(ip),prefix=(v:string,bits:number)=>{const x=ipv6Number(v);return(n>>BigInt(128-bits))===(x>>BigInt(128-bits))};
   // Only globally-routable 2000::/3; reject documentation, protocol assignments and 6to4.
   return prefix('2000::',3)&&!prefix('2001:db8::',32)&&!prefix('2001::',23)&&!prefix('2002::',16);
  }catch{return false}
 }
 return false;
}

export function parsePublicHttpsUrl(raw:string):URL{
 const x=new URL(raw);if(x.protocol!=='https:'||x.username||x.password||x.hash||(x.port&&x.port!=='443'))throw new Error('نشانی باید HTTPS عمومی روی پورت استاندارد باشد.');
 return x;
}

export function assertPublicAddresses(rows: Array<{ address: string; family: number }>): void {
 if(!Array.isArray(rows)||rows.length===0||rows.some(row=>!row||!isPublicIp(row.address)))throw new Error('نشانی خصوصی، رزروشده یا غیرعمومی مجاز نیست.');
}

export function createPinnedLookup(pin: { address: string; family: number }) {
 return (_hostname: string, options: any, callback: any) => {
  if(options?.all) callback(null,[{address:pin.address,family:pin.family}]);
  else callback(null,pin.address,pin.family);
 };
}
