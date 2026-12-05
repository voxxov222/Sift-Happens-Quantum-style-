export function binomial(n:number,k:number):number;
export function logicalError(d:number,p:number):number;
export function repetition(d:number,p:number,shots:number,seed:number):{d:number;p:number;shots:number;seed:number;exact:number;observed:number;errors:number;physicalRate:number;standardError:number;examples:{bits:number[];syndrome:number[];failed:boolean}[]};
export function bloch(theta:number,phi:number,gate:string):{x:number;y:number;z:number;p0:number;p1:number};