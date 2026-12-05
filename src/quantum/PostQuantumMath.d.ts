export function hex(a:ArrayLike<number>):string;
export function bitDistance(a:ArrayLike<number>,b:ArrayLike<number>):number;
export function birthday(bits:number,n:number):number;
export function merkleLevels<T>(leaves:T[],combine:(a:T,b:T)=>T):T[][];