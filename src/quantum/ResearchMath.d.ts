export function factor(n:number):number[]|null;
export function sequence(s:string):{length:number;first:string;last:string;distinct:number;frequency:[string,number][];entropy:number;period:number|null;repeats:{pattern:string;count:number}[];runs:{digits:string;offset:number;digitSum:number;factors:number[]|null}[];unclosed:{char:string;index:number}[];mismatches:{char:string;index:number}[];reverse:string;palindrome:boolean};
export function compile(s:string):(x:number)=>number;
export function scan(s:string,min:number,max:number):{points:{x:number;y:number|null}[];roots:number[];identity:boolean};
export function geometry(n:number,m:number,k:number):{n:number;m:number;k:number;factors:number[]|null;rectangles:number[][];cycles:number[][];edges:number[][];area:number;angle:number};