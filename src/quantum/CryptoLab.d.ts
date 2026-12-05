export function gcd(a:number,b:number):number;
export function powMod(a:number,e:number,n:number):number;
export function convergents(y:number,Q:number,N:number):{p:number;q:number}[];
export type ShorResult={n:number;a:number;g:number;order:number;Q:number;offset:number;sequence:number[];distribution:number[];peaks:{y:number;p:number;fractions:{p:number;q:number}[]}[];factors:number[];status:string};
export function shor(n:number,a:number,offset?:number):ShorResult;
export function toyCipher(message:number[],key:number[]):number[];