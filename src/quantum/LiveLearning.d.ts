export type Model={w:number[][];b:number[];v:number[];c:number};
export type Example={x:number[];y:number};
export function rng(seed:number):()=>number;
export function initModel(seed:number,width?:number):Model;
export function infer(m:Model,x:number[]):{h:number[];p:number};
export function trainOne(m:Model,x:number[],y:number,lr:number):{p:number;h:number[];loss:number};
export function metrics(m:Model,rows:Example[]):{loss:number;accuracy:number};
export function shuffle(n:number,random:()=>number):number[];